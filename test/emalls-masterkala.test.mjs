import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parsePrice } from '../price-utils.js';

const source = readFileSync(new URL('../background.js', import.meta.url), 'utf8');
const ctx = vm.createContext({ parsePrice });
for (const name of ['searchMasterKala', 'searchEmalls']) {
  vm.runInContext(source.match(new RegExp('async function ' + name + '\\([\\s\\S]*?\\n}'))[0], ctx);
}
ctx.fetchWithTimeout = async url => {
  assert.equal(url, 'https://emalls.ir/لیست-قیمت~skey~M171');
  return new Response(`<div class="item product-block">
    <img alt="ماوس لاجیتک M171"><a href="/مشخصات_m171~id~332759"></a>
    <div class="prd-price"><span>&#x6F7;۵۰,۰۰۰</span><small class="unit"></small></div></div>`);
};
const [mouse] = await ctx.searchEmalls('M171');
assert.equal(mouse.price, 750000);
assert.equal(mouse.url, 'https://emalls.ir/مشخصات_m171~id~332759');
ctx.fetchWithTimeout = async () => new Response('<span id="lblNoItem"></span>');
assert.equal((await ctx.searchEmalls('unknown')).length, 0);
const emallsTerms = [];
ctx.fetchWithTimeout = async url => {
  const term = decodeURIComponent(url.split('~skey~')[1]);
  emallsTerms.push(term);
  return new Response(term === 'A2658' ? `<div class="item product-block">
    <img alt="شارژر انکر A2658"><a href="/مشخصات_a2658&#x200C;~id~28425655"></a>
    <div class="prd-price"><span>4,800,000</span></div></div>` : '<span id="lblNoItem"></span>');
};
const [emallsCharger] = await ctx.searchEmalls('شارژر انکر A2658');
assert.deepEqual(emallsTerms, ['شارژر انکر A2658', 'A2658']);
assert.equal(emallsCharger.price, 4800000);
assert.equal(emallsCharger.url, 'https://emalls.ir/مشخصات_a2658\u200c~id~28425655');
ctx.fetchWithTimeout = async () => new Response('Unexpected markup');
await assert.rejects(ctx.searchEmalls('M171'), /Unknown product layout/);
const terms = [];
ctx.fetchWithTimeout = async (_, options) => {
  const { query } = JSON.parse(options.body);
  terms.push(query);
  return Response.json({ products: query === 'A2658' ? [{
    name: 'Anker A2658', product_id: '28566', quantity: '1', price: '5818000.0000', pricewithdiscount: '0',
  }] : [] });
};
const [charger] = await ctx.searchMasterKala('شارژر انکر A2658');
assert.deepEqual(terms, ['شارژر انکر A2658', 'A2658']);
assert.equal(charger.price, 5818000);
ctx.fetchWithTimeout = async () => new Response(null, { status: 403 });
await assert.rejects(ctx.searchMasterKala('Anker'), /403/);
console.log('Emalls and MasterKala search checks passed');
