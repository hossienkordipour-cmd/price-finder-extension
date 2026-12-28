import { getCurrencyUnit, parsePrice } from './price-utils.js';

function productKey(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.port || !['amiirstore.com', 'www.amiirstore.com'].includes(url.hostname)
      || !url.pathname.startsWith('/product/')) return null;
    return decodeURIComponent(url.pathname).replace(/\/+$/, '').toLowerCase();
  } catch { return null; }
}
export function needsMerchantPriceCheck(url) {
  try { return ['amiirstore.com', 'www.amiirstore.com'].includes(new URL(url).hostname); }
  catch { return false; }
}

// Limited to Amir Store's verified format. Never infer units from magnitude.
export function parseAmirStorePrice(html, requestedUrl, responseUrl = requestedUrl) {
  const key = productKey(requestedUrl);
  if (!key || productKey(responseUrl) !== key) return null;
  const products = [];
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(match[1]);
      const nodes = Array.isArray(data) ? data : (data['@graph'] || [data]);
      products.push(...nodes.filter(node => [node['@type']].flat().includes('Product')));
    } catch { /* Malformed JSON cannot verify a price. */ }
  }
  const offers = products.flatMap(product => [product.offers].flat().filter(Boolean))
    .filter(offer => productKey(offer.url) === key);
  if (offers.length !== 1) return null;
  const offer = offers[0];
  const unit = getCurrencyUnit(offer.priceCurrency);
  if (!unit || !/^https?:\/\/schema\.org\/InStock$/.test(offer.availability)
    || !/^\d+(?:\.0+)?$/.test(String(offer.price))) return null;
  const price = parsePrice(String(Number(offer.price)), unit);
  if (price <= 0) return null;
  // Related-product cards reuse current-price; only the main global component counts.
  const components = [...html.matchAll(/<div\b(?=[^>]*\bdata-prk-price-sync-context=["']global["'])[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi)];
  const visiblePrices = components.flatMap(component => [...component[1].matchAll(/<span\b[^>]*class=["'][^"']*\bcurrent-price\b[^"']*["'][^>]*>\s*([^<]+)<\/span>\s*<span\b[^>]*class=["'][^"']*\bcurrency-symbol\b[^"']*["'][^>]*>\s*([^<]+)<\/span>/gi)]);
  if (!visiblePrices.length || visiblePrices.some(match => !getCurrencyUnit(match[2])
    || parsePrice(match[1], match[2]) !== price)) return null;
  return price;
}
export async function verifyDigipayMerchantOffer(offer, fetchPage) {
  if (!needsMerchantPriceCheck(offer.url)) return offer;
  if (!productKey(offer.url)) return null;
  try {
    const response = await fetchPage(offer.url, {
      timeout: 5000, logStore: 'امیر استور', logOperation: 'verify-price', credentials: 'omit',
    });
    if (!response.ok) return null;
    const price = parseAmirStorePrice(await response.text(), offer.url, response.url || offer.url);
    return price === null ? null : {
      ...offer, price, source: 'digipay', priceVerified: true,
      priceSource: 'merchant-page', priceCheckedAt: Date.now(),
    };
  } catch { return null; }
}

export function getDefaultOfferPage(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^www\./, '');
    const site = host === 'digistyle.com' ? 'digistyle' : host === 'kalaoma.com' ? 'kalaoma' : null;
    const id = (site === 'digistyle' ? /^\/product\/(\d+)(?:[-/]|$)/ : /^\/product\/km-(\d+)(?:\/|$)/).exec(url.pathname)?.[1];
    return site && id ? { site, id, url: url.origin + url.pathname } : null;
  } catch { return null; }
}

function positiveInteger(value) {
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

export function parseDigiStyleDefaultOffer(payload, productId) {
  const product = payload?.data?.product;
  if (String(product?.id) !== productId || product.status !== 'marketable') return null;
  // The storefront's public API returns rial prices for each seller and color.
  const variant = Array.isArray(product.variants)
    ? product.variants.find(offer => offer?.id === product.default_variant_id) : null;
  const sale = variant?.price?.selling_price;
  if (variant?.status !== 'marketable' || variant.price?.marketable_stock === 0 || !positiveInteger(sale)) return null;
  return parsePrice(sale, 'IRR');
}

function htmlAttribute(tag, name) {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return match?.[1] ?? match?.[2];
}

export function parseKalaomaDefaultVariant(html, productId) {
  const forms = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
  const form = forms.find(([, tag]) => htmlAttribute(tag, 'data-product_id') === productId
    && /\bvariations_form\b/.test(htmlAttribute(tag, 'class') || ''));
  if (!form) return { variable: false, price: null };
  try {
    const raw = htmlAttribute(form[1], 'data-product_variations');
    const variants = JSON.parse(raw?.replace(/&quot;|&#34;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&amp;/g, '&'));
    if (!Array.isArray(variants)) return { variable: true, price: null };
    const selected = new Map();
    for (const [, tag, options] of form[2].matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
      const field = htmlAttribute(tag, 'name');
      if (!field?.startsWith('attribute_')) continue;
      const option = [...options.matchAll(/<option\b([^>]*)>/gi)].find(([, attrs]) => /(?:^|\s)selected(?:\s|=|$)/i.test(attrs));
      selected.set(field, option && htmlAttribute(option[1], 'value'));
    }
    const available = variants.filter(v => v.is_in_stock === true && v.is_purchasable === true
      && v.variation_is_active === true && v.variation_is_visible === true);
    const matching = available.filter(v => Object.entries(v.attributes || {}).every(([name, value]) => {
      const selection = selected.get(name);
      return !selection || !value || selection === value;
    }));
    // Kalaoma's WooCommerce display_price is in toman. Apply it only when the
    // selected attributes identify a single amount across purchasable variants.
    if (!matching.length || matching.some(v => !positiveInteger(v.display_price))) return { variable: true, price: null };
    const prices = new Set(matching.map(v => Number(v.display_price)));
    return { variable: true, price: prices.size === 1 ? prices.values().next().value : null };
  } catch { return { variable: true, price: null }; }
}

function parseKalaomaSimpleOffer(item, id) {
  const raw = item?.prices?.price;
  const decimals = item?.prices?.currency_minor_unit;
  const unit = getCurrencyUnit(item?.prices?.currency_code || item?.prices?.currency_symbol);
  if (String(item?.id) !== id || item.type !== 'simple' || !item.is_in_stock || !item.is_purchasable
    || !positiveInteger(raw) || !unit || !Number.isInteger(decimals) || decimals < 0 || decimals > 6) return null;
  const tomans = Number(raw) / 10 ** decimals / (unit === 'IRR' ? 10 : 1);
  return Math.round(tomans) || null;
}

export async function fetchDefaultStoreOffer(page, fetchPage) {
  const options = { timeout: 5000, credentials: 'omit', cache: 'no-store', logOperation: 'verify-price' };
  try {
    if (page.site === 'digistyle') {
      const response = await fetchPage(`https://api.digistyle.com/v1/products/${page.id}/`, {
        ...options, logStore: 'دیجی استایل', redirect: 'error',
      });
      return response.ok ? parseDigiStyleDefaultOffer(await response.json(), page.id) : null;
    }
    const kalaomaOptions = { ...options, logStore: 'کالائوما' };
    const response = await fetchPage(page.url, kalaomaOptions);
    const finalPage = getDefaultOfferPage(response.url || page.url);
    if (!response.ok || finalPage?.site !== page.site || finalPage.id !== page.id) return null;
    const { variable, price } = parseKalaomaDefaultVariant(await response.text(), page.id);
    if (variable) return price;
    const details = await fetchPage(`https://kalaoma.com/wp-json/wc/store/v1/products/${page.id}`, {
      ...kalaomaOptions, redirect: 'error',
    });
    return details.ok ? parseKalaomaSimpleOffer(await details.json(), page.id) : null;
  } catch { return null; }
}
