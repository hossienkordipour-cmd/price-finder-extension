import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { assessProductMatch, buildSearchQuery, isPriceValid, normalizeProductText } from '../filters.js';
import { createDigikalaOfferVerifier, getDigikalaProductId } from '../digikala-offer.js';
const source = readFileSync(new URL('../background.js', import.meta.url), 'utf8');
const name = 'کیبورد گیمینگ هیسکا مدل HX-KEG460';
const url = 'https://www.digikala.com/product/dkp-21372366/';
const signed = 'https://publisher.affilio.ir/click?utm_signature=original&p=' + url;
const context = {URL,  console: { log() {} }, globalAffilioPrefix: null, assessProductMatch, buildSearchQuery, isPriceValid, normalizeProductText, logApiResults() {},
  createDigikalaOfferVerifier, getDigikalaProductId,
  searchPiqoApi: async () => [{ name, store: 'دیجی کالا', price: 19668000, url: signed, sourceUrl: url, source: 'affilio', availability: true, isAffiliate: true }],
  searchDigipay: async () => [{ name, store: 'دیجی‌کالا', price: 17790000, url, availability: true }, { name, store: 'اسنپ‌شاپ', price: 19490000, url: 'https://snappshop.ir/product/snp-982944724', availability: true }],
  fetchWithTimeout: async () => ({ ok: true, json: async () => ({ data: { product: { id: 21372366, title_fa: name, status: 'marketable', default_variant: { id: 81467417, status: 'marketable', price: { selling_price: 196680000 } } } } }) }),
};
for (const fn of ['searchDigikala','searchTorob','searchEmalls','searchBasalam','searchDivar','searchSheypoor','searchMasterKala','searchKalaoma','searchTechnolife','searchKhanoumi','searchGooshishop']) context[fn] = async () => [];
vm.createContext(context);
vm.runInContext(source.slice(source.indexOf('async function searchPricesFromStores('), source.indexOf('\nasync function searchPiqoApi(')), context);
const progress = [];
const results = await context.searchPricesFromStores({ name, price: 19668000 }, items => progress.push(items.map(x => ({ ...x }))));
assert.ok(progress.every(items => items.every(x => x.store !== 'دیجی‌کالا' || x.price === 19668000)), 'Do not briefly show stale Digipay price');
const dk = results.filter(x => x.store === 'دیجی‌کالا');
assert.equal(dk.length, 1);
assert.equal(dk[0].price, 19668000);
assert.equal(dk[0].url, signed);
assert.equal(results.find(x => x.store === 'اسنپ‌شاپ')?.price, 19490000);
console.log('All Digikala sources corrected before progress, merged by DKP; SnappShop unchanged');

let releaseAffiliate;
const affiliateResponse = new Promise(resolve => { releaseAffiliate = resolve; });
context.searchPiqoApi = async () => affiliateResponse;
context.searchDigipay = async () => [{
  name, store: 'دیجی‌کالا', price: 19_668_000, url, availability: true,
}];
context.fetchWithTimeout = async () => ({ok: false, status: 503});
let firstProgress;
const started = new Promise(resolve => { firstProgress = resolve; });
const partialResults = [];
const finished = context.searchPricesFromStores({name}, items => {
  partialResults.push(Array.from(items));
  firstProgress();
});
await started;
assert.ok(partialResults.every(items => !items.some(item => item.store === 'دیجی‌کالا')));
releaseAffiliate([
  { name: 'نام ناهماهنگ افیلیو', store: 'Digikala', price: 1, url: signed,
    sourceUrl: url, source: 'affilio', availability: true, isAffiliate: true },
  { name, store: 'دیجی کالا', price: 1, url: signed.replace('21372366', '11111111'),
    sourceUrl: url, source: 'affilio', availability: true, isAffiliate: true },
]);
const corrected = (await finished).filter(item => item.store === 'دیجی‌کالا');
assert.equal(corrected.length, 1);
assert.equal(corrected[0].url, signed);
assert.equal(corrected[0].price, 19_668_000);
assert.equal(corrected[0].isAffiliate, true);
console.log('Exact affiliate destination survives rejected listing metadata and is present on first render');

const phoneName = 'تلفن رومیزی آلکاتل مدل ORIGIN POP VOICE';
const phoneUrl = 'https://www.digikala.com/product/dkp-11411577/';
const phoneAffiliate = 'https://publisher.affilio.ir/click?utm_signature=fixture&p=' + encodeURIComponent(phoneUrl);
const queries = [];
context.searchDigikala = async () => [{name: phoneName, store: 'دیجی‌کالا',
  price: 13_900_000, url: phoneUrl, availability: true,
  priceSource: 'digikala-product-api', priceVerified: true, variantId: 12}];
context.searchDigipay = async () => [];
context.searchPiqoApi = async query => {
  queries.push(query);
  if (query === 'ORIGIN POP VOICE') return [{name: phoneName, store: 'دیجی‌کالا', source: 'affilio',
    url: phoneAffiliate, sourceUrl: phoneUrl, price: 1, isAffiliate: true, availability: true}];
  return [{name: phoneName, store: 'اسنپ‌شاپ', source: 'affilio',
    url: 'https://aflo.ir/example', price: 13_900_000, isAffiliate: true, availability: true}];
};
const phone = await context.searchPricesFromStores({name: phoneName, source: 'technolife'});
assert.equal(queries.filter(query => query === 'ORIGIN POP VOICE').length, 1);
assert.equal(phone.find(result => result.store === 'دیجی‌کالا')?.url, phoneAffiliate);
console.log('Multi-word model fallback finds the phone link from a different store page');

const watchName = 'ساعت مچی عقربه‌ای کوارتز مردانه اسکمی مدل 9361 SIBK';
const related = [
  ['16858446', '2328 TRBK'],
  ['23140240', '9361BKGD'],
  ['23141248', '9361TGDBK'],
  ['22030493', '2084 SIBK'],
  ['8995531', '9262 SIBK'],
].map(([id, model]) => ({
  id, model, name: 'ساعت مچی عقربه‌ای مردانه اسکمی مدل ' + model, store: 'دیجی‌کالا',
  url: `https://www.digikala.com/product/dkp-${id}/`, price: 3_320_000, availability: true,
  priceVerified: true, priceSource: 'digikala-product-api', variantId: 12,
}));
context.assessProductMatch = () => ({ accepted: true, score: 1 });
context.searchDigikala = async () => related;
const recoveredQueries = [];
context.searchPiqoApi = async query => {
  recoveredQueries.push(query);
  const item = related.find(offer => offer.model === query);
  if (!item || query === '9262 SIBK') return [];
  return [{ ...item, source: 'affilio', isAffiliate: true, sourceUrl: item.url,
    url: 'https://publisher.affilio.ir/click?utm_signature=fixture&p=' + encodeURIComponent(item.url) }];
};
const watchResults = await context.searchPricesFromStores({ name: watchName });
for (const item of related) {
  assert.ok(recoveredQueries.includes(item.model), 'Search each suggested card by exact model');
  const offer = watchResults.find(offer => getDigikalaProductId(offer) === item.id);
  assert.ok(offer);
  assert.equal(offer.price, item.price);
  assert.equal(new URL(offer.url).hostname, item.model === '9262 SIBK' ? 'www.digikala.com' : 'publisher.affilio.ir');
}
console.log('Suggested watch cards recover matching affiliate links by model; missing links remain direct');
