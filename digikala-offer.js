import { parsePrice } from './price-utils.js';

export function digikalaSearchProducts(payload) {
  const widgets = payload?.data?.widgets;
  if (!Array.isArray(widgets)) return null;
  const listings = widgets.filter(widget => widget?.type === 'vertical_product_listing');
  if (listings.some(widget => !Array.isArray(widget.data?.widgets))) return null;
  return listings.flatMap(widget => widget.data.widgets)
    .filter(entry => entry?.type === 'product' && entry.data?.id)
    .map(entry => entry.data);
}

export function getDigikalaProductId(offer) {
  for (const value of [offer?.url, offer?.sourceUrl]) {
    try {
      let url = new URL(value);
      if (url.hostname === 'publisher.affilio.ir' && url.searchParams.get('p')) url = new URL(url.searchParams.get('p'));
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
      if (!/^(www\.)?digikala\.com$/.test(url.hostname)) continue;
      const id = url.pathname.match(/^\/product\/dkp-(\d+)(?:\/|$)/)?.[1];
      if (id && Number.isSafeInteger(Number(id)) && Number(id) > 0) return id;
    } catch { /* Unknown destination is not evidence of a Digikala product. */ }
  }
  return null;
}

const digikalaRequestLimit = 2;
const fallbackRetryDelay = 5_000;
let activeRequests = 0;
let retryAt = 0;
const waitingRequests = [];

export async function fetchDigikalaRequest(fetchPage, url, options) {
  if (Date.now() < retryAt) return null;
  if (activeRequests >= digikalaRequestLimit) {
    await new Promise(resolve => waitingRequests.push(resolve));
  } else {
    activeRequests++;
  }
  try {
    if (Date.now() < retryAt) return null;
    const response = await fetchPage(url, options);
    if (response.status === 429) {
      const header = response.headers?.get('Retry-After')?.trim();
      const now = Date.now();
      const deadline = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
      retryAt = Math.max(retryAt, Number.isFinite(deadline) ? deadline : now + fallbackRetryDelay);
    }
    return response;
  } finally {
    const next = waitingRequests.shift();
    if (next) next();
    else activeRequests--;
  }
}

export function createDigikalaOfferVerifier(fetchPage, { refresh = false } = {}) {
  const requests = new Map();
  return async (offer, inputSource) => {
    const id = getDigikalaProductId(offer);
    if (!id) return offer;
    if (!refresh && offer.priceVerified && offer.priceSource === 'digikala-product-api' && offer.variantId) {
      if (!requests.has(id)) requests.set(id, Promise.resolve(offer));
      return offer;
    }
    if (!requests.has(id)) requests.set(id, (async () => {
      try {
        // DigiCDN requires its connection cookie to complete the redirect.
        const response = await fetchDigikalaRequest(fetchPage, `https://api.digikala.com/product/v1/products/${id}/`, {
          timeout: 5000, logStore: 'دیجی‌کالا', logOperation: 'verify-offer', credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!response?.ok) return null;
        return parseDigikalaVerifiedOffer(await response.json(), {}, id);
      } catch { return null; }
    })());
    const verified = await requests.get(id);
    // Preserve the pre-existing result on verification failure; no new deletion policy.
    if (!verified) return { ...offer, priceVerification: 'unavailable' };
    return {
      ...offer, name: verified.name || offer.name, price: verified.price,
      originalPrice: verified.originalPrice, discount: verified.discount,
      variantId: verified.variantId, sellerName: verified.sellerName, offerColor: verified.offerColor,
      offerWarranty: verified.offerWarranty, priceSource: verified.priceSource,
      priceVerified: true, priceCheckedAt: verified.priceCheckedAt,
      priceInputSource: offer.priceInputSource || inputSource || offer.source || 'unknown',
      store: 'دیجی‌کالا', sourceUrl: `https://www.digikala.com/product/dkp-${id}/`,
      originalAffiliateUrl: offer.originalAffiliateUrl || (offer.source === 'affilio' && offer.isAffiliate && !offer.isMerged ? offer.url : undefined),
    };
  };
}

export function parseDigikalaVerifiedOffer(payload, candidate, productId) {
  const product = payload?.data?.product;
  const variant = product?.default_variant;
  if (!product || Number(product.id) !== Number(productId) || product.status !== 'marketable'
    || !variant?.id || variant.status !== 'marketable' || variant.price?.is_locked_for_digiplus
    || variant.price?.is_plus_early_access || variant.price?.marketable_stock === 0) return null;
  const rawPrice = Number(variant.price?.selling_price);
  if (!Number.isSafeInteger(rawPrice) || rawPrice <= 0) return null;
  const price = parsePrice(rawPrice, 'IRR');
  const originalPrice = Math.max(price, parsePrice(variant.price?.rrp_price || rawPrice, 'IRR'));
  return {
    ...candidate, name: product.title_fa || candidate.name,
    price, originalPrice, discount: Math.max(0, Math.round((originalPrice - price) / originalPrice * 100)),
    availability: true, variantId: variant.id,
    sellerName: variant.seller?.title || null, offerColor: variant.color?.title || null,
    offerWarranty: variant.warranty?.title_fa || null,
    priceSource: 'digikala-product-api', priceVerified: true, priceCheckedAt: Date.now(),
  };
}
