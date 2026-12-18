import assert from 'node:assert/strict';
import { createDiagnostics, createSearchTrace, safeEvent, DIAGNOSTICS_KEY } from '../diagnostics.js';
import { diagnosticFetch } from '../request-diagnostics.js';
import { createTorobRequestGuard } from '../torob-requests.js';

const trace = createSearchTrace(null);
const payload = { error: { code: 'AFFILIO_NOT_CONFIGURED', message: 'private token: secret' } };
const response = new Response(JSON.stringify(payload),{ status:503, headers:{'content-type':'application/json'} });
const returned = await diagnosticFetch(async()=>response,trace)('http://127.0.0.1:3000/v1/search?q=private');
assert.deepEqual(await returned.json(),payload,'Error inspection must not consume the source response');
const event = trace.requests.at(-1);
assert.equal(event.http_status,503); assert.equal(event.error_code,'AFFILIO_NOT_CONFIGURED');
assert.equal(event.target_environment,'local'); assert.equal(event.operation,'piqo_search');
assert.equal(JSON.stringify(event).includes('private'),false);
assert.equal(JSON.stringify(event).includes('secret'),false);
for (const body of ['<html>private</html>',JSON.stringify({error:{code:'PRIVATE_SECRET'}}),'x'.repeat(5000)]) {
  await diagnosticFetch(async()=>new Response(body,{status:503,headers:{'content-type':'application/json'}}),trace)('https://api.piqoo.ir/v1/search');
  assert.equal(trace.requests.at(-1).error_code,'HTTP_ERROR');
}
await diagnosticFetch(async()=>new Response(JSON.stringify(payload),{status:503,headers:{'content-type':'application/json'}}),trace)('https://api.torob.com/search');
assert.equal(trace.requests.at(-1).error_code,'HTTP_ERROR','Vendor bodies are not collected');
assert.equal(trace.requests.at(-1).target_environment,'external');
// A stalled error body cannot stall the caller indefinitely.
let streamController;
const stalled=new Response(new ReadableStream({start(c){streamController=c;}}),{status:503,headers:{'content-type':'application/json'}});
await Promise.race([
 diagnosticFetch(async()=>stalled,trace)('https://api.piqoo.ir/v1/search'),
 new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('Error inspection stalled the request')),1000);timer.unref();}),
]);
assert.equal(trace.requests.at(-1).error_code,'HTTP_ERROR');
streamController.close();
// Consume the successful response to complete its event.
const success=await diagnosticFetch(async()=>new Response('{"results":[]}'),trace)('https://api.piqoo.ir/v1/divar/search');
await success.json();
assert.equal(trace.requests.at(-1).target_environment,'production');
assert.equal(trace.requests.at(-1).operation,'divar_search');
assert.equal(trace.requests.at(-1).error_code,undefined);
const safe=safeEvent({event_name:'request_finished',error_code:'SECRET',build_channel:'made-up',target_environment:'https://secret',operation:'/private'},'1.1.0');
for(const key of ['error_code','build_channel','target_environment','operation']) assert.equal(key in safe,false);
let rows={}; const diagnostics=createDiagnostics({version:'1.1.0',buildChannel:'dev',endpoint:'http://localhost/events',storage:{get:async key=>({[key]:rows[key]}),set:async v=>Object.assign(rows,v)}});
await diagnostics.emit({event_name:'search_started',search_id:crypto.randomUUID(),build_channel:'release'});
assert.equal(rows[DIAGNOSTICS_KEY][0].event.build_channel,'dev','Build metadata cannot be overridden by event payload');

const sourceEvent = { event_name: 'source_finished', search_id: crypto.randomUUID(), source: 'divar',
  result_count: 60, accepted_count: 0, rejection_counts: { 'missing-model': 60, private_title: 1 } };
assert.deepEqual(safeEvent(sourceEvent, '1.1.1').rejection_counts, { 'missing-model': 60 });
assert.equal(safeEvent({ ...sourceEvent, result_count: 59 }, '1.1.1').rejection_counts, undefined);
for (const includeRejectionCounts of [false, true]) {
  let storedEvents = {};
  let uploaded;
  const client = createDiagnostics({ version: '1.1.1', endpoint: 'http://localhost/events', includeRejectionCounts,
    storage: { get: async () => storedEvents, set: async value => Object.assign(storedEvents, value) },
    fetcher: async (_, { body }) => {
      [uploaded] = JSON.parse(body).events;
      return Response.json({ accepted_ids: [uploaded.event_id] });
    },
  });
  await client.emit(sourceEvent);
  await client.flush();
  assert.equal(Boolean(uploaded.rejection_counts), includeRejectionCounts);
}

const torobTrace = createSearchTrace(null);
const stored = {};
const storage = {
  get: async key => ({ [key]: stored[key] }),
  set: async value => Object.assign(stored, value),
};
let time = 1_000;
let calls = 0;
const guard = createTorobRequestGuard(storage, () => time);
const torobUrl = 'https://api.torob.com/v4/base-product/search/?q=fixture';
const blocked = diagnosticFetch(async () => {
  calls++;
  return new Response('challenge fixture', { status: 490, headers: { 'Retry-After': '120' } });
}, torobTrace);
const [actual, skipped] = await Promise.all([guard(blocked, torobUrl), guard(blocked, torobUrl)]);
assert.equal(actual.status, 490);
assert.equal(skipped, null);
assert.equal(calls, 1);
assert.deepEqual(torobTrace.requests.map(event => event.http_status), [490]);
const restarted = createTorobRequestGuard(storage, () => time);
time += 119_999;
assert.equal(await restarted(blocked, torobUrl), null, 'Cooldown survives worker suspension');
time++;
const recovered = await restarted(async () => new Response('{"results":[]}'), torobUrl);
assert.equal(recovered.status, 200);
const defaultGuard = createTorobRequestGuard(null, () => time);
await defaultGuard(async () => new Response(null, { status: 490 }), torobUrl);
time += 299_999;
assert.equal(await defaultGuard(blocked, torobUrl), null, 'Missing Retry-After uses a five-minute pause');
time++;
assert.equal((await defaultGuard(async () => new Response('{"results":[]}'), torobUrl)).status, 200);
console.log('Diagnostic details: HTTP/code/context, bounded body inspection, response preservation and privacy passed');
