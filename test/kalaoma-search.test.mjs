import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createSearchTrace } from '../diagnostics.js';
import { diagnosticFetch } from '../request-diagnostics.js';
import { parsePrice } from '../price-utils.js';

const title = 'قفل کتابی فولادی شوکا مدل K90';
const productUrl = 'https://kalaoma.com/product/km-2417675/';
let shouldTimeout = false;
const context = vm.createContext({
  URL, URLSearchParams, diagnosticFetch, parsePrice, console: { warn() {} },
  fetchWithTimeout: async (value, options) => {
    const url = new URL(value);
    assert.equal(url.pathname, '/wp-json/wc/store/products');
    assert.equal(url.searchParams.get('search'), title);
    assert.equal(url.searchParams.get('per_page'), '10');
    assert.equal(url.searchParams.get('_fields'), 'name,prices,permalink,images,is_in_stock');
    assert.equal(options.timeout, 9000);
    if (shouldTimeout) throw new DOMException('Timed out', 'AbortError');
    return Response.json([{ name: title, prices: { price: '2100000' }, permalink: productUrl, is_in_stock: true }]);
  },
});

const source = await readFile(new URL('../background.js', import.meta.url), 'utf8');
assert.match(source, /source: 'kalaoma', p: searchKalaoma\(fullName, trace\)/);
const start = source.indexOf('async function searchKalaoma(');
vm.runInContext(source.slice(start, source.indexOf('\n// ==============================', start)), context);

const success = createSearchTrace(null);
const [offer] = await context.searchKalaoma(title, success);
assert.equal(offer.url, productUrl);
assert.equal(offer.price, 2_100_000);
assert.equal(offer.availability, true);
assert.equal(success.requests[0].http_status, 200);
assert.equal(success.requests[0].result_count, 1);

shouldTimeout = true;
const failed = createSearchTrace(null);
assert.equal((await context.searchKalaoma(title, failed)).length, 0);
assert.equal(failed.requests[0].status, 'timeout');
assert.equal(failed.requests[0].error_code, 'TIMEOUT');
console.log('Kalaoma original title, bounded payload, timeout and monitoring passed');
