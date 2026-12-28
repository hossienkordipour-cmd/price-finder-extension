import assert from 'node:assert/strict';
import { fetchDefaultStoreOffer, getDefaultOfferPage, parseDigiStyleDefaultOffer, parseKalaomaDefaultVariant } from '../merchant-price.js';

const digistyle = getDefaultOfferPage('https://www.digistyle.com/product/2286378-flask/?utm_source=test');
const product = { id: 2286378, status: 'marketable', default_variant_id: 1, variants: [
  { id: 1, status: 'marketable', price: { selling_price: 18239900 } },
  { id: 2, status: 'marketable', price: { selling_price: 17985800 } },
] };
assert.equal(parseDigiStyleDefaultOffer({ data: { product } }, digistyle.id), 1823990);
assert.equal(parseDigiStyleDefaultOffer({ data: { product } }, '99'), null);
assert.equal(parseDigiStyleDefaultOffer({ data: { product: { ...product, default_variant_id: 3 } } }, digistyle.id), null);
assert.equal(getDefaultOfferPage('https://digistyle.com.example.com/product/2286378-flask/'), null);

const kalaoma = getDefaultOfferPage('https://kalaoma.com/product/km-1149269/flask/');
const variant = (color, price, stock = true) => ({
  attributes: { attribute_pa_color: color }, display_price: price,
  is_in_stock: stock, is_purchasable: true, variation_is_active: true, variation_is_visible: true,
});
const markup = selection => {
  const variants = JSON.stringify([variant('white', 2700000), variant('cream', 2600000), variant('gray', 1700000, false)]).replaceAll('"', '&quot;');
  return `<form class="variations_form" data-product_id="1149269" data-product_variations="${variants}">
    <select name="attribute_pa_color">
      <option value="white"${selection === 'white' ? ' selected="selected"' : ''}>سفید</option>
      <option value="cream"${selection === 'cream' ? ' selected' : ''}>کرم</option>
      <option value="gray"${selection === 'gray' ? ' selected' : ''}>طوسی</option>
    </select></form>`;
};
assert.deepEqual(parseKalaomaDefaultVariant(markup('white'), kalaoma.id), { variable: true, price: 2700000 });
assert.deepEqual(parseKalaomaDefaultVariant(markup('cream'), kalaoma.id), { variable: true, price: 2600000 });
assert.equal(parseKalaomaDefaultVariant(markup('gray'), kalaoma.id).price, null);
assert.equal(parseKalaomaDefaultVariant(markup(), kalaoma.id).price, null);
assert.equal(await fetchDefaultStoreOffer(kalaoma, async url => {
  if (url === kalaoma.url) return new Response('<meta name="product_price" content="1700000">');
  assert.match(url, /\/products\/1149269$/);
  return Response.json({
    id: 1149269, type: 'simple', is_in_stock: true, is_purchasable: true,
    prices: { price: '270000000', currency_code: 'IRT', currency_minor_unit: 2 },
  });
}), 2700000);
console.log('Default store variants, availability, minor units and merchant identity passed');
