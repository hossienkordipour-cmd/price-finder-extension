// ==============================
// Content Script
// تشخیص صفحه محصول در سایت‌های مختلف
// ==============================

(function () {
  "use strict";

  const piqoSiteOrigins = new Set(["https://piqoo.ir", "https://www.piqoo.ir"]);
  const isPiqoSite = piqoSiteOrigins.has(window.location.origin);

  if (isPiqoSite) {
    window.addEventListener("message", (event) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.source !== "piqo-site" || event.data?.type !== "PIQO_REQUEST_ONBOARDING_PRODUCTS") return;

      const queries = [
        "گوشی موبایل سامسونگ",
        "هدفون بلوتوثی انکر",
        "لپ تاپ لنوو",
        "سرخ کن فیلیپس",
      ];

      chrome.runtime.sendMessage({ type: "GET_ONBOARDING_PRODUCTS", queries }, (response) => {
        if (chrome.runtime.lastError || !Array.isArray(response?.products)) return;
        window.postMessage({
          source: "piqo-extension",
          type: "PIQO_ONBOARDING_PRODUCTS",
          products: response.products,
        }, window.location.origin);
      });
    });

    window.postMessage({ source: "piqo-extension", type: "PIQO_EXTENSION_READY" }, window.location.origin);
  }

  // ==============================
  // پاکسازی نام محصول برای جستجوی دقیق‌تر
  // ==============================


  function getAbsoluteUrl(value) {
    const url = typeof value === "object" ? value?.url || value?.contentUrl || value?.src : value;
    if (!url) return null;
    if (url.startsWith('//')) return 'https:' + url;
    if (url.startsWith('/')) return window.location.origin + url;
    return url;
  }

  const trackingQueryKeys = new Set([
    "gclid",
    "dclid",
    "fbclid",
    "msclkid",
    "ttclid",
    "twclid",
    "_ga",
    "_gl",
    "mc_cid",
    "mc_eid",
    "referrer",
    "affiliate",
    "affiliate_id",
    "aff_id",
  ]);

  function removeTrackingFromUrl(url) {
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (normalizedKey.startsWith("utm_") || trackingQueryKeys.has(normalizedKey)) {
        url.searchParams.delete(key);
      }
    }

    const isSpaRoute = /^#(?:!\/|\/)/.test(url.hash);
    if (!isSpaRoute) url.hash = "";
    return url;
  }

  function getPrivacySafePageUrl() {
    try {
      const currentUrl = new URL(window.location.href);
      const canonicalValue = document.querySelector('link[rel~="canonical"]')?.href;

      if (canonicalValue) {
        const canonicalUrl = new URL(canonicalValue, currentUrl);
        const isSafeCanonical = ["http:", "https:"].includes(canonicalUrl.protocol)
          && canonicalUrl.origin === currentUrl.origin;
        if (isSafeCanonical) {
          return removeTrackingFromUrl(canonicalUrl).toString();
        }
      }

      return removeTrackingFromUrl(currentUrl).toString();
    } catch {
      return window.location.href;
    }
  }

  function getImageFromElement(element) {
    if (!element) return null;
    const srcSet = element.getAttribute("srcset") || element.getAttribute("data-srcset") || "";
    const firstSrcSetUrl = srcSet.split(",")[0]?.trim().split(/\s+/)[0];
    return getAbsoluteUrl(
      element.currentSrc
      || element.getAttribute("src")
      || element.getAttribute("data-src")
      || element.getAttribute("data-lazy-src")
      || firstSrcSetUrl
    );
  }

  function toEnglishDigits(str) {
    if (!str) return str;
    const persianNumbers = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
    const arabicNumbers  = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
    for (let i = 0; i < 10; i++) {
      str = String(str).replace(persianNumbers[i], i).replace(arabicNumbers[i], i);
    }
    return str;
  }

  // A number without its unit is not safe: Digikala exposes both toman UI
  // values and raw rial values in its SPA markup.
  function parsePriceInTomans(value, unitText, fallbackUnit = "TOMAN") {
    const amount = parseInt(toEnglishDigits(value).replace(/[^0-9]/g, ""), 10);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const explicitUnit = String(unitText || "");
    const hasExplicitUnit = /(?:تومان|ریال|\birr\b|\birt\b|\brial\b|\btoman\b)/i.test(explicitUnit);
    const resolvedUnit = hasExplicitUnit ? explicitUnit : fallbackUnit;
    return /(?:ریال|\birr\b|\brial\b)/i.test(resolvedUnit || "")
      ? Math.round(amount / 10)
      : amount;
  }
  function cleanProductName(name) {
    if (!name) return null;

    // حذف پیشوندهای رایج فارسی
    const persianPrefixes = [
      /^خرید و قیمت\s*/i,
      /^خرید\s*/i,
      /^قیمت\s*/i,
      /^فروش\s*/i,
      /^مشخصات\s*/i,
    ];
    for (const prefix of persianPrefixes) {
      name = name.replace(prefix, "");
    }

    // حذف نام فروشگاه‌ها از انتها یا وسط (با |)
    name = name.split("|")[0].trim();
    name = name.split("–")[0].trim();
    name = name.split(" - ترب")[0].trim();
    name = name.replace(/\s*قیمت روز\s*$/i, "").trim();
    name = name.replace(/\s+(?:ترب|دیجی‌کالا|ایمالز|باسلام|گوشی\s*شاپ|گوشی‌شاپ)\s*$/i, "").trim();

    // حذف فاصله‌های اضافه
    name = name.replace(/\s+/g, " ").trim();

    return name.length > 2 ? name : null;
  }

  let lastUrl = location.href;
  let lastDetectedKey = null;
  let priceProbeProduct = null;
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message.type !== 'PIQO_PRICE_PROBE') return;
    const frame = document.getElementById('piqo-popup-iframe');
    const open = document.visibilityState === 'visible' && frame?.style.display !== 'none' && frame?.style.opacity === '1';
    const product = priceProbeProduct;
    const loading = document.readyState !== 'complete' || Boolean(document.querySelector('main[aria-busy="true"], [data-testid="product-loading"], [data-cro="pdp-loading"]'));
    respond({ open: Boolean(open), loading, opening: frame?.piqoPriceOpening || null,
      page_url: location.href, product, ...((open && !loading && !product?.plusPrice && globalThis.piqoPriceEvidence?.probe(product)) || {eligible:false,evidence:'unknown'}) });
  });
  let detectionTimer = null;
  let metadataTimer = null;
  let clearedPageUrl = null;

  function notifyPageChanged() {
    const url = removeTrackingFromUrl(new URL(location.href)).toString();
    globalThis.piqoDevWidget?.navigate(url);
    chrome.runtime.sendMessage({ type: 'PAGE_CHANGED', url });
  }

  function checkNavigation() {
    if (location.href === lastUrl) return false;
    lastUrl = location.href;
    clearTimeout(metadataTimer);
    lastDetectedKey = null;
    clearedPageUrl = null;
    removePiqoUI();
    notifyPageChanged();
    scheduleDetection();
    return true;
  }


  // نظارت بر تغییر URL (SPA)
  const observer = new MutationObserver((records) => {
    if (checkNavigation()) return;
    if (!isPiqoSite && records.some(record => {
      const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      return !element?.closest('#piqo-widget-container, #piqo-popup-iframe, #piqo-popup-backdrop');
    })) {
      clearTimeout(metadataTimer);
      metadataTimer = setTimeout(detectProduct, 250);
    }
  });
  observer.observe(document.body, { childList: true, characterData: true, attributes: true, subtree: true });

  function init() {
    if (isPiqoSite) return;
    notifyPageChanged();
    window.addEventListener('popstate', checkNavigation);
    window.addEventListener('hashchange', checkNavigation);
    // pushState need not change the DOM; observe URLs without overriding sites' APIs.
    setInterval(checkNavigation, 250);
    scheduleDetection();
  }

let detectionInterval = null;
  function scheduleDetection() {
    clearTimeout(detectionTimer);
    clearInterval(detectionInterval);
    
    let attempts = 0;
    // Initial quick check
    detectionTimer = setTimeout(() => {
      detectProduct();
      // Start polling if not found immediately
      detectionInterval = setInterval(() => {
        attempts++;
        detectProduct();
        if (attempts > 10) clearInterval(detectionInterval);
      }, 1500);
    }, 500);
  }



  function removePiqoUI() {
    priceProbeProduct = null;
    const widget = document.getElementById('piqo-widget-container');
    if (widget) widget.remove();
    const popup = document.getElementById('piqo-popup-iframe');
    if (popup) { popup.piqoDestroy?.(); popup.remove(); }
    lastDetectedKey = null; // reset state
  }

  // ==============================
  // تشخیص صفحه محصول
  // ==============================
  function detectProduct() {
    const hostname = window.location.hostname;
    let product = null;

    if (hostname === "piqoo.ir" || hostname === "www.piqoo.ir") {
      product = null;
    } else if (hostname.includes("digikala.com")) {
      product = extractDigikala();
    } else if (/^(www\.)?technolife\.(com|ir)$/.test(hostname)) {
      product = extractTechnolife();
    } else if (hostname.includes("khanoumi.com")) {
      product = extractKhanoumi();
    } else if (hostname.includes("gooshishop.com")) {
      product = extractGooshishop();
    } else if (/^(www\.)?etkala\.ir$/.test(hostname)) {
      product = extractEtkala();
    } else if (hostname.includes("torob.com")) {
      product = extractTorob();
    } else if (hostname.includes("emalls.ir")) {
      product = extractEmalls();
    } else if (hostname.includes("basalam.com")) {
      product = extractBasalam();
    } else if (hostname.includes("divar.ir")) {
      product = extractDivar();
    } else if (hostname.includes("sheypoor.com")) {
      product = extractSheypoor();
    } else {
      product = extractGeneric();
    }

if (product && product.name) {
      clearedPageUrl = null;
      product.navigationUrl = removeTrackingFromUrl(new URL(location.href)).toString();
      product.sourceUrl = getPrivacySafePageUrl();
      priceProbeProduct = product;
      clearInterval(detectionInterval);
      const detectionKey = `${product.sourceUrl || location.href}|${product.name}|${product.price || ""}|${product.plusPrice || ""}|${product.outOfStock || ""}|${product.unavailablePrice || ""}|${product.variantId || ""}|${product.image || ""}`;
      if (detectionKey !== lastDetectedKey) {
        console.log("[قیمت‌یاب] محصول:", product.name);
        lastDetectedKey = detectionKey;
        chrome.runtime.sendMessage({ type: "PRODUCT_DETECTED", product });
        injectFloatingButton();
      } else {
        // Just make sure widget is injected if it was somehow removed
        injectFloatingButton();
      }
    } else {
      priceProbeProduct = null;
      if (lastDetectedKey && clearedPageUrl !== location.href) {
        clearedPageUrl = location.href;
        chrome.runtime.sendMessage({ type: 'PRODUCT_CLEARED', url: removeTrackingFromUrl(new URL(location.href)).toString() });
      }
      // Not a product page anymore (SPA navigation to home page, etc.)
      // Only remove if the floating widget is present (which means a product was previously detected).
      if (document.getElementById('piqo-widget-container')) {
        removePiqoUI();
      }
    }
  }

  // ==============================
  // دیجی‌کالا
  // ==============================
  const digikalaPriceSelector = '[data-testid="price-final"], dds-price[slot="price"][variant="price"], [data-theme-animation="price-container"]';

  function isDigikalaOfferVisible(element) {
    if (!element?.getClientRects().length) return false;
    for (let parent = element; parent; parent = parent.parentElement) {
      const style = window.getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden' || parent.getAttribute('aria-hidden') === 'true') return false;
    }
    return true;
  }

  function getDigikalaOfferPrice(candidates) {
    const prices = new Set();
    for (const element of candidates) {
      if (element.closest('del, s, .line-through') || window.getComputedStyle(element).textDecoration.includes('line-through')) continue;
      const container = element.parentElement;
      const iconUnit = container?.querySelector('dds-icon[name="value-toman"]') ? 'تومان' : '';
      const unit = element.getAttribute('unit') || iconUnit || container?.textContent || '';
      if (!/(?:تومان|ریال|\birr\b|\birt\b|\brial\b|\btoman\b)/i.test(unit)) continue;
      const price = parsePriceInTomans(element.textContent, unit);
      if (price > 0) prices.add(price);
    }
    return prices.size === 1 ? prices.values().next().value : null;
  }

  function getDigikalaPlusPrice() {
    const normalizeLabel = text => text.replace(/[\s\p{M}\u200c\u200d\u200e\u200f]+/gu, '');
    const actions = [...document.querySelectorAll('button, dds-button, a[href], [role="button"]')].filter(element =>
      (normalizeLabel(element.getAttribute('aria-label') || '') === 'عضویتدرپلاس' || normalizeLabel(element.textContent) === 'عضویتدرپلاس') &&
      !element.matches(':disabled, [disabled], [aria-disabled="true"]') && isDigikalaOfferVisible(element));
    const prices = new Set();
    for (const action of actions) {
      for (let scope = action.parentElement; scope && !scope.matches('main, body'); scope = scope.parentElement) {
        if (actions.some(other => other !== action && scope.contains(other))) break;
        const label = [...scope.querySelectorAll('span, p, div, dds-text')].find(element =>
          normalizeLabel(element.textContent) === 'ویژهاعضایپلاس' && isDigikalaOfferVisible(element));
        if (!label) continue;
        const candidates = [...scope.querySelectorAll(digikalaPriceSelector)].filter(isDigikalaOfferVisible);
        if (!candidates.length) {
          if (scope.querySelector('dds-price-group')) break;
          continue;
        }
        const price = getDigikalaOfferPrice(candidates);
        if (price) prices.add(price);
        break;
      }
    }
    return prices.size === 1 ? prices.values().next().value : null;
  }

  function getDigikalaSelectedOffer() {
    const buttons = document.querySelectorAll('[data-cro-id="pdp-add-to-cart"], [data-cro-id="pdp-mini-add-to-cart"]');
    const primary = [...buttons].find(button => button.getAttribute('data-cro-id') === 'pdp-add-to-cart' && isDigikalaOfferVisible(button));
    for (const button of primary ? [primary] : buttons) {
      if (!isDigikalaOfferVisible(button) || button.disabled) continue;
      const variantId = button.getAttribute('data-add-to-cart-variant-id');
      for (let scope = button.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
        // Stop before reaching a list of unrelated sellers or recommended products.
        if (scope.querySelectorAll('button[data-testid="add-to-cart"]').length > 1) break;
        // Desktop uses price-final / DDS; the mobile buy bar uses price-container.
        // Keep all three scoped to the selected cart button, never the whole page.
        const candidates = [...scope.querySelectorAll(digikalaPriceSelector)].filter(isDigikalaOfferVisible);
        if (!candidates.length) {
          // The selected offer's price group can briefly be empty while its
          // variant changes. Do not climb into the shipping section in that case.
          if (scope.querySelector('dds-price-group')) return {price: null, variantId};
          continue;
        }
        return {price: getDigikalaOfferPrice(candidates), variantId};
      }
      return {price: null, variantId};
    }
    return {price: null, variantId: null};
  }

  function extractDigikala() {
    if (!/^\/product\/dkp-\d+/.test(window.location.pathname)) return null;
    let name = null, price = null, image = null;

    // H1 is the most reliable source for current SPA state
    const h1 = document.querySelector("h1");
    if (h1) {
      // Sometimes H1 has badges like <span>ناموجود</span>شامپو...
      // This causes textContent to return "ناموجودشامپو"
      name = h1.textContent.trim();
      // Remove known problematic badges at the start of the string
      name = name.replace(/^(ناموجود|توقف تولید)\s*/, '');
    }
    
    if (!name) {
      const og = document.querySelector('meta[property="og:title"]')?.content;
      if (og && !og.includes("بزرگترین فروشگاه")) name = og;
    }

    try {
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      for (const script of scripts) {
        const d = JSON.parse(script.textContent);
        const p = Array.isArray(d) ? d.find(x => x["@type"] === "Product") : (d["@type"] === "Product" ? d : null);
        if (p) { 
          if (!name) continue;
          if (name && p.name && !p.name.includes(name.substring(0, 10)) && !name.includes(p.name.substring(0, 10))) {
             continue;
          }
          // فقط تصویر از ld+json بگیر — قیمت رو نه! (دیجی‌کالا ریال میده ولی بقیه تومان)
          image = getAbsoluteUrl(Array.isArray(p.image) ? p.image[0] : p.image);
          break;
        }
      }
    } catch {}

    if (!image || !image.includes("/digikala-products/")) {
      const gallerySelectors = [
        '[data-testid="product-image"] img',
        '[data-cro="pdp-main-image"] img',
        'picture img[src*="/digikala-products/"]',
        'img[src*="/digikala-products/"]',
        'img[srcset*="/digikala-products/"]'
      ];
      for (const selector of gallerySelectors) {
        const candidate = getImageFromElement(document.querySelector(selector));
        if (candidate?.includes("/digikala-products/")) {
          image = candidate;
          break;
        }
      }
    }

    if (!image) {
      image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);
    }

    const selectedOffer = getDigikalaSelectedOffer();
    price = selectedOffer.price;


    if (name) name = cleanProductName(name);

    // Strict validation
    if (!name || name.includes("بزرگترین فروشگاه") || name.includes("فروشگاه اینترنتی")) return null;

    return {
      name, image, source: "digikala", store: "دیجی‌کالا", sourceUrl: window.location.href,
      variantId: selectedOffer.variantId,
      price: price ? parsePriceInTomans(price, "تومان") : null,
      plusPrice: price ? null : getDigikalaPlusPrice(),
    };
  }

  // ==============================
  // ترب — صفحه محصول
  // ==============================
  function extractTorob() {
    if (!window.location.pathname.startsWith("/p/")) return null;

    let name = null, price = null, image = null;

    name = document.querySelector("h1")?.textContent?.trim();
    if (!name) name = document.querySelector('meta[property="og:title"]')?.content;
    
    try {
      const ld = document.querySelector('script[type="application/ld+json"]');
      if (ld) {
        const d = JSON.parse(ld.textContent);
        const p = Array.isArray(d) ? d.find(x => x["@type"] === "Product") : d;
        if (p) {
          const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers;
          const rawPrice = offer?.price || offer?.lowPrice;
          const priceUnit = offer?.priceCurrency || offer?.priceSpecification?.priceCurrency;
          // Torob's structured price is commonly IRR even though the page shows toman.
          if (rawPrice) price = parsePriceInTomans(rawPrice, priceUnit, "IRR");
        }
      }
    } catch {}

    image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);

    if (name) name = cleanProductName(name);
    if (!name || name.length < 3) return null;
    
    return { name, image, source: "torob", store: "ترب", sourceUrl: window.location.href, price };
  }
  function extractEmalls() {
    if (window.location.pathname === "/" || window.location.pathname.toLowerCase().includes("search") || window.location.pathname.includes("لیست-قیمت")) return null;

    let name = document.querySelector('meta[property="og:title"]')?.content
      || document.querySelector("h1")?.textContent?.trim();
    const image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);

    if (name) name = cleanProductName(name);
    if (!name) return null;
    return { name, image, source: "emalls", store: "ایمالز", sourceUrl: window.location.href, price: null };
  }

  // ==============================
  // باسلام
  // ==============================
  function extractBasalam() {
    if (window.location.pathname === "/" || window.location.pathname.toLowerCase().includes("search")) return null;

    let name = document.querySelector("h1")?.textContent?.trim()
      || document.querySelector('meta[property="og:title"]')?.content;
    
    let image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);
    
    if (!image) {
      if (name) {
        const imgByAlt = document.querySelector(`img[alt="${name}"]`);
        if (imgByAlt) image = getAbsoluteUrl(imgByAlt.src || imgByAlt.getAttribute("data-src"));
      }
      if (!image) {
        const allImgs = Array.from(document.querySelectorAll("img"));
        const productImg = allImgs.find(img => {
          const src = img.src || img.getAttribute("data-src") || "";
          return src.includes('800X800') || src.includes('512X512') || (src.includes('.jpg') && !src.includes('avatar'));
        });
        if (productImg) image = getAbsoluteUrl(productImg.src || productImg.getAttribute("data-src"));
      }
    }

    if (name) name = cleanProductName(name);
    if (!name) return null;
    const price = /\/product\/\d+(?:\/|$)/.test(window.location.pathname) ? extractVisiblePurchasePrice() : null;
    return { name, image, source: "basalam", store: "باسلام", sourceUrl: window.location.href, price };
  }

  // ==============================
  // عمومی (Schema.org)
  // ==============================
  function hasSchemaType(node, expectedType) {
    if (!node || typeof node !== "object") return false;
    const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
    const normalizedExpectedType = expectedType.toLowerCase();

    return types.some(type => {
      if (typeof type !== "string") return false;
      const normalizedType = type.trim().toLowerCase();
      const shortType = normalizedType.split(/[\/#]/).pop();
      return shortType === normalizedExpectedType;
    });
  }

  function findProductSchema(data) {
    const candidates = Array.isArray(data)
      ? data
      : Array.isArray(data?.["@graph"])
        ? data["@graph"]
        : [data];

    return candidates.find(candidate => hasSchemaType(candidate, "Product")) || null;
  }

  function extractTechnolife() {
    if (!/^\/product-\d+(?:\/|$)/.test(location.pathname)) return null;
    const name = cleanProductName(document.querySelector('h1')?.textContent?.trim());
    if (!name) return null;
    const isVisible = element => {
      if (!element?.getClientRects().length) return false;
      for (let parent = element; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden' || parent.getAttribute('aria-hidden') === 'true') return false;
      }
      return true;
    };
    const carts = [...document.querySelectorAll('button')].filter(button => button.textContent.includes('افزودن به سبد خرید'));
    const primary = carts.find(button => button.querySelector('svg.icon-pdpCart') && isVisible(button));
    let price = null;
    if (primary && !primary.disabled) {
      for (let scope = primary.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
        if (carts.filter(button => scope.contains(button)).length > 1) break;
        const amounts = [...scope.querySelectorAll('p, span')].filter(element => {
          const unit = element.nextElementSibling?.textContent.trim();
          // Insurance is a separate charge inside the same purchase card.
          // Ignore its subtree, not the whole card (which also contains the cart).
          for (let parent = element.parentElement; parent && parent !== scope; parent = parent.parentElement) {
            if (!parent.contains(primary) && /بیمه/.test(parent.textContent)) return false;
          }
          return isVisible(element) && !element.closest('del, s, .line-through')
            && !getComputedStyle(element).textDecoration.includes('line-through')
            && /^[\d۰-۹٠-٩,٬\s]+$/.test(element.textContent.trim())
            && /^(تومان|ریال)$/.test(unit || '') && isVisible(element.nextElementSibling);
        }).map(element => parsePriceInTomans(element.textContent, element.nextElementSibling.textContent));
        if (!amounts.length) continue;
        const unique = [...new Set(amounts.filter(value => value > 0))];
        price = unique.length === 1 ? unique[0] : null;
        break;
      }
    }
    // This site's JSON-LD currently labels toman amounts as IRR. Never use it
    // as an unknown-price fallback or multiply guessed prices by ten.
    return { name, price, image: getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content),
      source: 'technolife', store: 'تکنولایف', sourceUrl: location.href };
  }

  function extractKhanoumi() {
    if (!/^\/products\//.test(location.pathname)) return null;
    const name = cleanProductName(document.querySelector('h1')?.textContent?.trim() || document.querySelector('meta[property="og:title"]')?.content);
    if (!name) return null;
    let price = null;
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      try {
        const d = JSON.parse(s.textContent);
        if (d['@type'] === 'Product' && d.offers?.price) {
          price = parsePriceInTomans(d.offers.price, d.offers.priceCurrency || 'IRR');
          break;
        }
      } catch {}
    }
    const image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);
    return { name, price, image, source: 'khanoumi', store: 'خانومی', sourceUrl: location.href };
  }

  function extractGooshishop() {
    if (!/^\/(?:gsp-\d+|product\/)/i.test(location.pathname)) return null;
    let name = cleanProductName(document.querySelector('h1')?.textContent?.trim() || document.querySelector('meta[property="og:title"]')?.content);
    if (!name) return null;
    let price = null;
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      try {
        const d = JSON.parse(s.textContent);
        const p = Array.isArray(d) ? d.find(x => x["@type"] === "Product") : (d["@type"] === "Product" ? d : null);
        if (p?.offers?.price) {
          price = parsePriceInTomans(p.offers.price, p.offers.priceCurrency || 'IRR');
          break;
        }
      } catch {}
    }
    const image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);
    return { name, price, image, source: 'gooshishop', store: 'گوشی شاپ', sourceUrl: location.href };
  }

  function extractEtkala() {
    if (!/^\/products\/\d+(?:\/|$)/.test(location.pathname)) return null;
    const name = cleanProductName(document.querySelector('h1')?.textContent?.trim());
    const photo = document.querySelector('img[alt="product-image-0"]');
    // Generic OG tags describe the shop, not this product. Require its actual
    // detail heading and gallery to avoid identifying error/category pages.
    if (!name || !photo) return null;
    const carts = [...document.querySelectorAll('button')].filter(e => e.textContent.trim() === 'افزودن به سبد خرید');
    const prices = [];
    for (const cart of carts) {
      if (cart.disabled || !cart.getClientRects().length) continue;
      let scope = cart.parentElement;
      for (let depth = 0; scope && scope !== document.body && depth < 4; depth++, scope = scope.parentElement) {
        const amounts = [...scope.querySelectorAll('.direction-reverse span.text-cool-gray-950')];
        if (!amounts.length) continue;
        for (const amount of amounts) {
          if (!amount.getClientRects().length || amount.closest('del, s, .line-through')) continue;
          const match = amount.textContent.trim().match(/^([\d۰-۹٠-٩,٬،\s]+)\s*(تومان|ریال)ء?$/);
          if (match) prices.push(parsePriceInTomans(match[1], match[2]));
        }
        break;
      }
    }
    const unique = [...new Set(prices.filter(value => value > 0))];
    return { name, price: unique.length === 1 ? unique[0] : null,
      image: getAbsoluteUrl(getImageFromElement(photo)), source: 'etkala', store: 'ات‌کالا', sourceUrl: location.href };
  }

  function extractVisiblePurchasePrice() {
    const nonSale = 'del, s, strike, [aria-hidden="true"], [hidden], [class*="line-through"], [class*="installment" i], [class*="old-price" i], [class*="price-old" i], [class*="recommend" i], [class*="related-product" i]';
    const isVisible = element => {
      if (!element.getClientRects().length || element.closest(nonSale)) return false;
      for (let node = element; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.visibility === "hidden" || style.opacity === "0" || style.textDecorationLine.includes("line-through")) return false;
      }
      return true;
    };
    const readAmount = element => {
      // Keep inline amount and currency together, without pulling in nested installment details.
      const parts = [];
      for (const node of element.childNodes) {
        if (node.nodeType === 3) {
          parts.push(node.textContent);
        } else if (node.matches?.(".bi-toman") && isVisible(node)) {
          parts.push("تومان");
        } else if (node.matches?.("span, b, strong, small, em, bdi") && isVisible(node)) {
          parts.push(node.textContent);
        }
      }
      const text = parts.join(" ").trim();
      const match = text.match(/^([0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬،\s]*)\s*(تومان|ریال|IRT|IRR)$/i);
      return match ? parsePriceInTomans(match[1], match[2]) : null;
    };
    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], [role="button"]'))
      .filter(button => {
        const label = button.getAttribute("aria-label") || button.value || button.textContent;
        return /^(?:افزودن به سبد(?: خرید)?|اضافه کردن به سبد(?: خرید)?|خرید آنلاین|خرید محصول|add to (?:cart|bag)|buy now)$/i
          .test(label.trim().replace(/[\s\u200c]+/g, " ")) &&
          !button.disabled && button.getAttribute("aria-disabled") !== "true" && isVisible(button);
      });
    const prices = new Set();
    for (const button of buttons) {
      let scope = button.parentElement;
      for (let depth = 0; scope && scope !== document.body && depth < 4; depth++, scope = scope.parentElement) {
        if (buttons.some(other => other !== button && scope.contains(other))) break;
        const scopedPrices = Array.from(scope.querySelectorAll('span, b, strong, small, em, bdi, p, div, [itemprop="price"]'))
          .filter(isVisible).map(readAmount).filter(price => price > 0);
        if (!scopedPrices.length) continue;
        for (const price of scopedPrices) prices.add(price);
        break;
      }
    }
    return prices.size === 1 ? prices.values().next().value : null;
  }

  function extractSafirKalaUnavailableOffer() {
    if (!/^(?:www\.)?safirkala\.com$/.test(location.hostname)) return null;
    const id = location.pathname.match(/^\/product\/sfp-(\d+)(?:\/|$)/)?.[1];
    if (!id) return null;
    const form = document.querySelector(`form.variations_form[data-product_id="${id}"][data-product_variations]`);
    if (!form) return null;
    let variants;
    try { variants = JSON.parse(form.getAttribute('data-product_variations')); }
    catch { return null; }
    if (!Array.isArray(variants) || !variants.length || !variants.every(variant => variant?.is_in_stock === false)) return null;
    // SafirKala's variant display_price uses tomans. Only use a single price
    // when it applies to every unavailable size.
    const price = Number(variants[0].display_price);
    const unavailablePrice = Number.isSafeInteger(price) && price > 0
      && variants.every(variant => Number(variant.display_price) === price) ? price : null;
    return { outOfStock: true, unavailablePrice };
  }

  function readStorefrontPurchasePrice(host) {
    const isDigiStyle = host === 'digistyle.com';
    const selector = isDigiStyle
      ? 'dds-icon[name="value-toman"]'
      : '.woocommerce-variation-price .woocommerce-Price-amount bdi';
    const prices = new Set();
    for (const element of document.querySelectorAll(selector)) {
      const amount = isDigiStyle ? element.parentElement?.previousElementSibling : element;
      if (!amount?.getClientRects().length || amount.closest('del, s, strike, [hidden]')) continue;
      if (isDigiStyle && !amount.matches('span.text-h4')) continue;
      if (!isDigiStyle && amount.querySelector('.woocommerce-Price-currencySymbol')?.textContent.trim() !== 'تومان') continue;
      const style = getComputedStyle(amount);
      if (style.visibility !== 'visible' || style.textDecorationLine.includes('line-through')) continue;
      const match = amount.textContent.trim().match(/^([0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬]+)\s*(?:تومان)?$/);
      if (match) prices.add(parsePriceInTomans(match[1], 'TOMAN'));
    }
    return prices.size === 1 ? prices.values().next().value : null;
  }

  function extractGeneric() {
    let name = null;
    let price = null;
    let image = null;
    let hasStructuredProduct = false;

    // 1. Try JSON-LD
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      const rawJson = script.textContent?.trim();
      if (!rawJson || !/product/i.test(rawJson)) continue;

      try {
        const data = JSON.parse(rawJson);
        const productSchema = findProductSchema(data);

        if (productSchema) {
          hasStructuredProduct = true;
          const p = productSchema;
          if (p.name) name = p.name;
          if (p.image) image = Array.isArray(p.image) ? p.image[0] : (typeof p.image === 'object' ? p.image.url : p.image);
          
          let offer = p.offers;
          if (Array.isArray(p.offers)) offer = p.offers[0];
          if (offer && (offer.price || offer.lowPrice)) {
             price = parsePriceInTomans(offer.price || offer.lowPrice, offer.priceCurrency);
          }
          break;
        }
      } catch {
        // Ignore only the malformed JSON-LD block and continue with the rest.
      }
    }

    // 2. Try Open Graph / Microdata
    const hasProductType = document.querySelector('meta[property="og:type"]')?.content?.includes("product");
    
    if (!name) name = document.querySelector('meta[property="og:title"]')?.content || document.querySelector('[itemprop="name"]')?.textContent?.trim() || document.querySelector("h1")?.textContent?.trim();
    if (!image) image = document.querySelector('meta[property="og:image"]')?.content;
    image = getAbsoluteUrl(image);
    
    if (!price) {
       const metaPrice = document.querySelector('meta[property="product:price:amount"]')?.content;
       const metaCurrency = document.querySelector('meta[property="product:price:currency"]')?.content;
       if (metaPrice) price = parsePriceInTomans(metaPrice, metaCurrency);
    }

    if (!name) return null;
    name = cleanProductName(name);
    if (!name || name.length < 3) return null;

    // Ensure it's truly a product page (to avoid activating on random articles)
    const isLikelyProduct = hasStructuredProduct
      || hasProductType
      || price > 0
      || document.querySelector('[itemtype*="schema.org/Product"]');
    if (!isLikelyProduct) return null;

    const unavailableOffer = extractSafirKalaUnavailableOffer();
    if (unavailableOffer) price = null;
    else {
      const host = location.hostname.replace(/^www\./, '');
      const storefrontProduct = (host === 'digistyle.com' && /^\/product\/\d+(?:[-/]|$)/.test(location.pathname))
        || (host === 'kalaoma.com' && /^\/product\/km-\d+(?:\/|$)/.test(location.pathname));
      if (storefrontProduct) price = readStorefrontPurchasePrice(host) ?? extractVisiblePurchasePrice();
      else if (!price) price = extractVisiblePurchasePrice();
    }

    return { 
      name, 
      image, 
      source: "generic", 
      store: window.location.hostname.replace("www.", ""), 
      sourceUrl: window.location.href, 
      price,
      ...unavailableOffer
    };
  }

  // ==============================
  // دیوار
  // ==============================
  function extractDivar() {
    if (!window.location.pathname.includes("/v/")) return null;

    let name = document.querySelector("h1")?.textContent?.trim()
      || document.querySelector('meta[property="og:title"]')?.content;
    const listingPhoto = value => {
      try {
        const url = new URL(value, location.href);
        return url.protocol === 'https:' && !url.username && !url.password
          && (url.hostname === 'divarcdn.com' || url.hostname.endsWith('.divarcdn.com'))
          && url.pathname.startsWith('/static/photo/') ? url.href : null;
      } catch { return null; }
    };
    let image = null;
    for (const element of document.querySelectorAll('img.kt-image-block__image')) {
      image = listingPhoto(getImageFromElement(element));
      if (image) break;
    }
    if (!image) image = listingPhoto(getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content));

    let price = null;
    const prices = [];
    for (const row of document.querySelectorAll('.kt-unexpandable-row')) {
      const label = (row.querySelector('.kt-unexpandable-row__title')?.textContent || '')
        .replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[\u200c\u200d]/g, ' ')
        .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[:：]\s*$/, '').replace(/\s+/g, ' ').trim();
      // Only total sale-price fields. Rent, deposit, installments and per-unit
      // amounts have different meanings and must not become the base price.
      if (!/^قیمت(?:\s+(?:پایه|کل))?$/.test(label)) continue;
      if (!row.getClientRects().length || getComputedStyle(row).visibility === 'hidden') continue;
      const text = row.querySelector('.kt-unexpandable-row__value')?.textContent.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim() || '';
      const match = text.match(/^([\d۰-۹٠-٩,٬\s]+)\s*(تومان|ریال)(?:\s*\(مقطوع\))?$/);
      if (!match) { prices.push(null); continue; }
      const value = parsePriceInTomans(match[1], match[2]);
      prices.push(value > 0 ? value : null);
    }
    if (prices.length && prices.every(value => value === prices[0])) price = prices[0];
    if (name) name = cleanProductName(name);
    if (!name) return null;
    return { name, image, source: "divar", store: "دیوار", sourceUrl: window.location.href, price };
  }

  // ==============================
  // شیپور
  // ==============================
  function extractSheypoor() {
    if (!/^\/v\/.+-\d+\.html$/.test(window.location.pathname)) return null;

    let name = document.querySelector("h1")?.textContent?.trim()
      || document.querySelector('meta[property="og:title"]')?.content;
    const image = getAbsoluteUrl(document.querySelector('meta[property="og:image"]')?.content);

    let price = null;
    const heading = document.querySelector('h1');
    for (let scope = heading?.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
      if (scope.querySelectorAll('h1').length > 1) break;
      // Verified current Sheypoor hero-price format; never scan description
      // amounts or use recommended listings as an unknown-price fallback.
      const candidates = [...scope.querySelectorAll('strong [class*="!text-heading-3-bolder"]')];
      if (!candidates.length) continue;
      if (candidates.length !== 1) break;
      const element = candidates[0];
      if (!element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') break;
      const text = element.textContent.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim();
      const match = text.match(/^([\d۰-۹٠-٩,٬\s]+)\s*(تومان|ریال)?$/);
      // The SVG in this specific hero-price component is the site's toman glyph.
      const unit = match?.[2] || (element.querySelector('svg') ? 'تومان' : null);
      if (match && unit) {
        const value = parsePriceInTomans(match[1], unit);
        price = value > 0 ? value : null;
      }
      break;
    }
    if (name) name = cleanProductName(name);
    if (!name) return null;
    return { name, image, source: "sheypoor", store: "شیپور", sourceUrl: window.location.href, price };
  }
  init();
})();




// ==============================
// Advanced Floating Widget (Piqo Button)
// ==============================

// ==============================
// Popup UI (Iframe Overlay)
// ==============================

function togglePiqoPopup(isLeft) {
  let popup = document.getElementById('piqo-popup-iframe');
  let widget = document.getElementById('piqo-widget-container');
  
  if (!popup) {
    popup = document.createElement('iframe');
    popup.id = 'piqo-popup-iframe';
    popup.title = 'پیکو — مقایسهٔ قیمت';
    popup.src = chrome.runtime.getURL('sidebar/sidebar.html') + (window.innerWidth <= 600 ? '?presentation=sheet' : '');
    popup.style.cssText = `
      position: fixed;
      top: 8px;
      width: 380px;
      height: calc(100vh - 16px);
      max-height: 800px;
      border: 1px solid rgba(0,0,0,0.05);
      border-radius: 24px;
      box-shadow: 0 12px 36px rgba(10, 10, 10, 0.12);
      z-index: 2147483646;
      background: #F5F7F6;
      display: none;
      opacity: 0;
      transition: opacity 0.3s cubic-bezier(0.25, 0.8, 0.25, 1), transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
      color-scheme: light;
    `;
    // An empty srcdoc added by page/extension code overrides the extension URL
    // and renders a blank panel. This frame must always load our packaged UI.
    const panelFrame = popup;
    const backdrop = document.createElement('div');
    backdrop.id = 'piqo-popup-backdrop';
    backdrop.setAttribute('aria-hidden','true');
    backdrop.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.28);z-index:2147483645;display:none;';
    document.body.appendChild(backdrop);
    let savedOverflow = null;
    let closeTimer;
    panelFrame.piqoExpanded = false;
    const unlockPage = () => {
      if (savedOverflow !== null) {
        document.documentElement.style.overflow = savedOverflow;
        savedOverflow = null;
      }
    };
    const syncLayout = () => {
      const mobile = window.innerWidth <= 600;
      const open = panelFrame.style.display !== 'none' && panelFrame.style.opacity !== '0';
      panelFrame.piqoMobile = mobile;
      const style = panelFrame.style;
      style.transitionDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? '0s' : '0.3s';
      if (mobile) {
        style.boxSizing = 'border-box';
        const viewport = window.visualViewport;
        const availableHeight = viewport?.height || window.innerHeight;
        style.top = 'auto'; style.left = '0px'; style.right = '0px';
        style.bottom = `${Math.max(0,window.innerHeight-availableHeight-(viewport?.offsetTop || 0))}px`;
        style.width = '100%'; style.height = `${Math.round(availableHeight*(panelFrame.piqoExpanded ? .94 : .76))}px`;
        style.maxHeight = 'none'; style.borderRadius = '24px 24px 0 0';
        style.boxShadow = '0 -8px 36px rgba(10,10,10,.18)';
        if (open && savedOverflow === null) {
          savedOverflow = document.documentElement.style.overflow;
          document.documentElement.style.overflow = 'hidden';
        }
      } else {
        style.boxSizing = 'content-box';
        style.top = '8px'; style.bottom = 'auto'; style.width = '380px';
        style.height = 'calc(100vh - 16px)'; style.maxHeight = '800px';
        style.borderRadius = '24px'; style.boxShadow = '0 12px 36px rgba(10,10,10,.12)';
        style.left = panelFrame.piqoIsLeft ? '8px' : 'auto';
        style.right = panelFrame.piqoIsLeft ? 'auto' : '8px';
        unlockPage();
      }
      backdrop.style.display = mobile && open ? 'block' : 'none';
      panelFrame.contentWindow?.postMessage({type:'PIQO_PANEL_LAYOUT',mobile,expanded:panelFrame.piqoExpanded,open,opening:panelFrame.piqoPriceOpening},'*');
    };
    panelFrame.piqoSyncLayout = syncLayout;
    panelFrame.piqoClose = () => {
      panelFrame.style.opacity = '0';
      panelFrame.piqoSyncLayout();
      panelFrame.style.transform = panelFrame.piqoMobile ? 'translateY(100%)' : (panelFrame.piqoIsLeft ? 'translateX(-40px)' : 'translateX(40px)');
      backdrop.style.display = 'none'; unlockPage();
      const currentWidget = document.getElementById('piqo-widget-container');
      if (currentWidget) {
        currentWidget.style.opacity = '1'; currentWidget.style.pointerEvents = 'auto';
        currentWidget.querySelector('#piqo-main-btn')?.setAttribute('aria-expanded','false');
      }
      clearTimeout(closeTimer);
      closeTimer = setTimeout(()=>{
        if (panelFrame.style.opacity === '0') {
          panelFrame.style.display = 'none';
          currentWidget?.querySelector('#piqo-main-btn')?.focus({preventScroll:true});
        }
      },300);
    };
    const escapePanel = event => {
      if (event.key === 'Escape' && panelFrame.style.opacity === '1') panelFrame.piqoClose();
    };
    backdrop.addEventListener('click',panelFrame.piqoClose);
    window.addEventListener('resize',syncLayout);
    window.visualViewport?.addEventListener('resize',syncLayout);
    window.visualViewport?.addEventListener('scroll',syncLayout);
    window.addEventListener('keydown',escapePanel);
    panelFrame.addEventListener('load',syncLayout);
    panelFrame.piqoDestroy = () => {
      clearTimeout(closeTimer); unlockPage(); backdrop.remove(); panelObserver.disconnect();
      window.removeEventListener('resize',syncLayout);
      window.visualViewport?.removeEventListener('resize',syncLayout);
      window.visualViewport?.removeEventListener('scroll',syncLayout);
      window.removeEventListener('keydown',escapePanel);
    };
    const restorePanelSource = () => {
      if (panelFrame.hasAttribute('srcdoc')) panelFrame.removeAttribute('srcdoc');
    };
    const panelObserver = new MutationObserver(restorePanelSource);
    panelObserver.observe(panelFrame, {
      attributes: true,
      attributeFilter: ['srcdoc'],
    });
    document.body.appendChild(popup);
    restorePanelSource();
  }

  popup.piqoIsLeft = Boolean(isLeft);
  popup.piqoSyncLayout();
  const slideStart = popup.piqoMobile ? 'translateY(100%)' : (isLeft ? 'translateX(-40px)' : 'translateX(40px)');

  // Update position
  if (!popup.piqoMobile && isLeft) {
    popup.style.right = 'auto';
    popup.style.left = '8px';
  } else if (!popup.piqoMobile) {
    popup.style.left = 'auto';
    popup.style.right = '8px';
  }

  // Toggle
  if (popup.style.display === 'none' || popup.style.opacity === '0') {
    popup.piqoPriceOpening = globalThis.crypto?.randomUUID?.() || String(Date.now());
    chrome.runtime.sendMessage({ type: 'PIQO_OPENED', url: location.href }).catch(() => {});
    // Prep animation
    popup.style.transform = slideStart;
    popup.style.display = 'block';
    
    // Hide Widget
    if (widget) {
      widget.piqoStopMotion?.();
      widget.style.transition = 'opacity 0.2s ease';
      widget.style.opacity = '0';
      widget.style.pointerEvents = 'none';
      widget.querySelector('#piqo-main-btn')?.setAttribute('aria-expanded', 'true');
    }

    // force reflow
    void popup.offsetWidth;
    popup.style.opacity = '1';
    popup.style.transform = popup.piqoMobile ? 'translateY(0)' : 'translateX(0)';
    popup.piqoSyncLayout();
  } else {
    popup.piqoClose();
  }
}

// Listen for close request from the iframe
window.addEventListener('message', (event) => {
  const popup = document.getElementById('piqo-popup-iframe');
  if (!popup || event.source !== popup.contentWindow) return;
  if (event.data?.type === 'PIQO_PRICE_PANEL_READY') popup.piqoSyncLayout?.();
  if (event.data === 'CLOSE_PIQO_POPUP') popup.piqoClose?.();
  if (event.data === 'TOGGLE_PIQO_SHEET' && popup.piqoMobile) {
    popup.piqoExpanded = !popup.piqoExpanded;
    popup.piqoSyncLayout?.();
  }
});



function injectFloatingButton() {
  if (document.getElementById('piqo-widget-container')) return;

  const wrapper = document.createElement('div');
  wrapper.id = 'piqo-widget-container';
  wrapper.style.cssText = `
    position: fixed;
    right: 0px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2147483647; direction: ltr;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  `;

  
  const manifestName = chrome.runtime.getManifest().name;
  const isDev = manifestName.includes("DEV");
  function openWidget() {
    wrapper.classList.remove('piqo-onboarding-nudge');
    chrome.storage.local.get('piqoOnboardingState', (data) => {
      const onboardingState = data.piqoOnboardingState;
      if (!onboardingState || onboardingState.completed) return;
      chrome.storage.local.set({
        piqoOnboardingState: {
          ...onboardingState,
          completed: true,
          completedAt: Date.now(),
        },
      });
    });
    togglePiqoPopup(wrapper.classList.contains('piqo-left'));
  }

  if (isDev && globalThis.piqoDevWidget) {
    globalThis.piqoDevWidget.mount(wrapper, openWidget);
    return;
  }

  const bgColor = isDev ? "#808080" : "#22F498";

  wrapper.innerHTML = `
    <style>
      #piqo-widget-container .piqo-control {
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.2s ease, visibility 0.2s ease;
      }
      #piqo-widget-container:hover .piqo-control {
        opacity: 1;
        visibility: visible;
      }
      .piqo-btn-core {
        width: 54px;
        height: 54px;
        background: ${bgColor};
        padding: 0;
        border: 0;
        border-radius: 27px 0 0 27px;
        box-shadow: -4px 4px 15px rgba(0, 0, 0, 0.15);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0;
        overflow: hidden;
        cursor: pointer;
        color: #081011;
        font-family: Tahoma, Arial, sans-serif;
        transition: border-radius 0.3s ease, filter 0.2s ease, width 0.45s cubic-bezier(0.22, 1, 0.36, 1), padding 0.45s cubic-bezier(0.22, 1, 0.36, 1), gap 0.45s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .piqo-btn-core:hover {
        filter: brightness(1.04);
      }
      /* When snapped to left */
      #piqo-widget-container.piqo-left .piqo-btn-core {
        border-radius: 0 27px 27px 0;
        box-shadow: 4px 4px 15px rgba(0, 0, 0, 0.15);
      }
      .piqo-logo-mark {
        display: block;
        flex: 0 0 auto;
        width: 28px;
        height: 28px;
      }
      .piqo-onboarding-label {
        max-width: 0;
        opacity: 0;
        overflow: hidden;
        direction: rtl;
        white-space: nowrap;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        transition: max-width 0.35s ease, opacity 0.2s ease;
      }
      #piqo-widget-container.piqo-onboarding-nudge .piqo-btn-core {
        width: 190px;
        justify-content: flex-start;
        gap: 12px;
        padding: 0 17px 0 18px;
      }
      #piqo-widget-container.piqo-onboarding-nudge .piqo-onboarding-label {
        max-width: 125px;
        opacity: 1;
        transition-delay: 0.12s;
      }
      #piqo-widget-container.piqo-left .piqo-logo-mark {
        margin-left: -4px;
      }
      #piqo-widget-container:not(.piqo-left) .piqo-logo-mark {
        margin-right: -4px;
      }
      
      .piqo-close-btn {
        width: 22px;
        height: 22px;
        background: white;
        border-radius: 50%;
        box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        font-family: sans-serif;
        font-size: 12px;
        font-weight: bold;
        color: #666;
      }
      .piqo-close-btn:hover { background: #f1f1f1; color: #E42112; }
      
      .piqo-row {
        display: flex;
        align-items: center;
      }
      .piqo-grab {
        cursor: grab;
        padding: 4px 8px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      @media (prefers-reduced-motion: reduce) {
        .piqo-btn-core,
        .piqo-onboarding-label {
          transition-duration: 0.01ms !important;
        }
      }
    </style>
    
    <div class="piqo-control piqo-close-btn" id="piqo-close" title="بستن موقت قیمت‌یاب">✕</div>
    <div class="piqo-row">
      <div class="piqo-control piqo-grab" id="piqo-grab-left">
        <svg width="12" height="16" viewBox="0 0 12 16" fill="#0A0A0A" style="opacity: 0.4;">
          <circle cx="4" cy="4" r="1.5"/><circle cx="4" cy="8" r="1.5"/><circle cx="4" cy="12" r="1.5"/>
          <circle cx="8" cy="4" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="12" r="1.5"/>
        </svg>
      </div>
      <button class="piqo-btn-core" id="piqo-main-btn" type="button" aria-label="باز کردن پیکو و مقایسه قیمت" aria-expanded="false">
        <svg class="piqo-logo-mark" fill="black" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="68 53 129 126"><path d="M75 166C74 153 70 138 70 122C70 84 98 56 135 56C170 56 195 80 195 111C195 145 168 171 134 171C119 171 114 167 108 167C100 167 92 176 85 176Q76 176 75 166Z"/><path fill="white" d="M91 150C90 141 87 130 87 116C87 87 107 64 136 64C165 64 186 84 186 111C186 134 164 153 139 153C125 153 121 149 115 149C107 149 101 158 96 158Q92 158 91 150Z"/><path d="M124 92A12.2 12.2 0 1 1 120 98C126 102 130 95 124 92ZM155 89A12 12 0 1 1 151 96C157 100 161 92 155 89Z"/></svg>
        <span class="piqo-onboarding-label">ارزون‌ترش هست؟</span>
      </button>
      <div class="piqo-control piqo-grab" id="piqo-grab-right" style="display:none;">
        <svg width="12" height="16" viewBox="0 0 12 16" fill="#0A0A0A" style="opacity: 0.4;">
          <circle cx="4" cy="4" r="1.5"/><circle cx="4" cy="8" r="1.5"/><circle cx="4" cy="12" r="1.5"/>
          <circle cx="8" cy="4" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="12" r="1.5"/>
        </svg>
      </div>
    </div>
  `;

  document.body.appendChild(wrapper);

  // --- Drag and Drop Logic ---
  let isDragging = false;
  let hasMoved = false;
  let startX = 0, startY = 0;
  let initialLeft = 0, initialTop = 0;

  const mainBtn = wrapper.querySelector('#piqo-main-btn');
  const closeBtn = wrapper.querySelector('#piqo-close');
  const grabLeft = wrapper.querySelector('#piqo-grab-left');
  const grabRight = wrapper.querySelector('#piqo-grab-right');

  chrome.storage.local.get('piqoOnboardingState', (data) => {
    if (chrome.runtime.lastError || !wrapper.isConnected) return;
    const onboardingState = data.piqoOnboardingState;
    if (!onboardingState || onboardingState.completed || onboardingState.nudgeShown) return;

    wrapper.classList.add('piqo-onboarding-nudge');
    chrome.storage.local.set({
      piqoOnboardingState: {
        ...onboardingState,
        nudgeShown: true,
        nudgeShownAt: Date.now(),
      },
    });

    window.setTimeout(() => {
      wrapper.classList.remove('piqo-onboarding-nudge');
    }, 8000);
  });

  wrapper.addEventListener('mousedown', (e) => {
    if (e.target.closest('#piqo-close')) return;
    
    isDragging = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    
    const rect = wrapper.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;
    
    wrapper.style.transition = 'none'; 
    wrapper.style.transform = 'none'; // Clear translateY
    wrapper.style.top = initialTop + 'px';
    wrapper.style.left = initialLeft + 'px';
    wrapper.style.right = 'auto';
    
    grabLeft.style.cursor = 'grabbing';
    grabRight.style.cursor = 'grabbing';
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMoved = true;
    
    let newLeft = initialLeft + dx;
    let newTop = initialTop + dy;
    
    // Keep widget within screen bounds
    newLeft = Math.max(0, Math.min(window.innerWidth - wrapper.offsetWidth, newLeft));
    newTop = Math.max(0, Math.min(window.innerHeight - wrapper.offsetHeight, newTop));
    
    wrapper.style.left = newLeft + 'px';
    wrapper.style.top = newTop + 'px';
  });

  window.addEventListener('mouseup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    grabLeft.style.cursor = 'grab';
    grabRight.style.cursor = 'grab';
    
    // Snapping Logic
    const rect = wrapper.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const screenMid = window.innerWidth / 2;
    
    wrapper.style.transition = 'left 0.4s cubic-bezier(0.25, 0.8, 0.25, 1), top 0.4s cubic-bezier(0.25, 0.8, 0.25, 1)';
    
    if (centerX > screenMid) {
      // Snap to Right Edge
      wrapper.style.left = (window.innerWidth - wrapper.offsetWidth) + 'px';
      wrapper.classList.remove('piqo-left');
      grabLeft.style.display = 'flex';
      grabRight.style.display = 'none';
      
      // Cleanup after transition
      setTimeout(() => {
        if(isDragging) return;
        wrapper.style.transition = 'none';
        wrapper.style.left = 'auto';
        wrapper.style.right = '0px';
      }, 400);
    } else {
      // Snap to Left Edge
      wrapper.style.left = '0px';
      wrapper.classList.add('piqo-left');
      grabLeft.style.display = 'none';
      grabRight.style.display = 'flex';
    }
  });

  // Close Action
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    wrapper.remove();
  });

  // Open Sidebar Action
  mainBtn.addEventListener('click', (e) => {
    if (hasMoved) return; // Prevent opening if it was a drag
    openWidget();
  });
}




// Listen for toolbar icon clicks
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "TOGGLE_POPUP") {
    let isLeft = false;
    const wrapper = document.getElementById('piqo-widget-container');
    if (wrapper) {
      isLeft = wrapper.classList.contains('piqo-left');
    }
    togglePiqoPopup(isLeft);
  }
});

// Page bridge for stores that render search results in the browser.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== "STORE_PAGE_SEARCH") return;

  const toEng = (val) => String(val || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const parseToman = (val) => {
    const n = Number(toEng(val).replace(/[^0-9]/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const absolute = (val) => {
    if (!val) return "";
    try { return new URL(val, location.origin).href; } catch { return ""; }
  };
  const waitFor = (selector, timeout = 10000) => new Promise(resolve => {
    const started = Date.now();
    const check = () => {
      const nodes = document.querySelectorAll(selector);
      if (nodes.length || Date.now() - started >= timeout) return resolve(nodes);
      setTimeout(check, 250);
    };
    check();
  });
  const collect = async () => {
    if (message.store === "خانومی") {
      const anchors = await waitFor('a[href*="/products/"], a[href*="/product/"]');
      const seen = new Set();
      return [...anchors].map(anchor => {
        const url = absolute(anchor.getAttribute("href"));
        if (!url || seen.has(url)) return null;
        seen.add(url);
        const name = anchor.querySelector("h3, h2, .product-title")?.innerText?.trim() || anchor.getAttribute("title");
        if (!name) return null;
        const pricing = anchor.querySelector('[data-sentry-component="Pricing"], .price, [class*="price"]');
        const current = pricing?.querySelector(".text-text-black")?.innerText || pricing?.innerText || "";
        const price = parseToman(current);
        if (!price) return null;
        return {
          store: "خانومی",
          storeColor: "#E91E63",
          name,
          price,
          originalPrice: price,
          discount: 0,
          url,
          image: absolute(anchor.querySelector("img")?.src),
          rating: 0,
          reviewCount: 0,
          availability: true
        };
      }).filter(Boolean).slice(0, 6);
    }
    return [];
  };

  collect().then(items => sendResponse({ items })).catch(() => sendResponse({ items: [] }));
  return true;
});
