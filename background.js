import {buildResultReport, reportEvidence} from './result-reports.js';
import {createPriceReports, classifyPriceObservation, createMonitoringQueue} from './price-observations.js';
import {createPriceReporter,normalizeReportUrl} from './missing-price.js';
import { createDiagnostics, createSearchTrace, uuid } from './diagnostics.js';
import { createUsageTracker, classifyCategory } from './usage.js';
import { diagnosticFetch } from './request-diagnostics.js';
import { createTorobRequestGuard } from './torob-requests.js';
import { createSurvey } from './survey.js';
import {
  assessProductMatch,
  buildSearchQuery,
  isPriceValid,
  normalizeProductText,
} from './filters.js';
import { parsePrice } from './price-utils.js';
import { digikalaSearchProducts, fetchDigikalaRequest, createDigikalaOfferVerifier, getDigikalaProductId } from './digikala-offer.js';
import { getDefaultOfferPage, fetchDefaultStoreOffer, needsMerchantPriceCheck, verifyDigipayMerchantOffer } from './merchant-price.js';
import { getTabStateKey, TabSearchRegistry, getPageKey } from './tab-state.js';
import {
  beginApiRequest,
  clearApiLogs,
  completeApiRequest,
  failApiRequest,
  logApiCache,
  logApiResults,
  readApiLogs,
} from './api-logger.js';
import { SearchResultCache } from './search-cache.js';

import { PIQO_API_BASE_URL, PIQO_MONITORING_BASE_URL, parsePiqoApiResponse, parsePiqoDivarResponse } from './piqo-api-client.js';

// An unpacked DEV installation keeps its storage when switching builds.
// Never replay locally queued test data against the production API.
const monitorStorage = PIQO_MONITORING_BASE_URL === 'https://api.piqoo.ir' &&
  chrome.runtime.getManifest().version_name?.endsWith('-dev') ? {
    async get(key) {
      const scoped = 'onlineDev:' + key;
      return { [key]: (await chrome.storage.local.get(scoped))[scoped] };
    },
    set(values) {
      return chrome.storage.local.set(Object.fromEntries(
        Object.entries(values).map(([key, value]) => ['onlineDev:' + key, value])
      ));
    }
  } : chrome.storage.local;
const diagnostics = typeof createDiagnostics === 'function' ? createDiagnostics({ storage: monitorStorage,
  buildChannel: chrome.runtime.getManifest().version_name?.endsWith('-dev') ? 'dev' : 'release',
  includeRejectionCounts: PIQO_MONITORING_BASE_URL === 'http://127.0.0.1:3000',
  version: chrome.runtime.getManifest().version, endpoint: PIQO_MONITORING_BASE_URL + '/v1/diagnostics/events' }) : null;
const productAnalytics = typeof createDiagnostics === 'function' ? createDiagnostics({ storage: monitorStorage,
  version: chrome.runtime.getManifest().version, storageKey: 'piqoProductAnalyticsV1',
  endpoint: PIQO_MONITORING_BASE_URL + '/v1/product-analytics/events' }) : null;
const survey = typeof createSurvey === 'function' ? createSurvey({ storage: monitorStorage,
  version: chrome.runtime.getManifest().version, endpoint: PIQO_MONITORING_BASE_URL + '/v1/surveys' }) : null;
const priceReporter=typeof createPriceReporter==='function'?createPriceReporter({storage:monitorStorage,version:chrome.runtime.getManifest().version,buildChannel:chrome.runtime.getManifest().version_name?.endsWith('-dev')?'dev':'release',endpoint:PIQO_MONITORING_BASE_URL+'/v1/price-reports'}):null;
const activeTraces = new Map();
const resultReports = typeof createMonitoringQueue === 'function' ? createMonitoringQueue({
  storage: monitorStorage, endpoint: PIQO_MONITORING_BASE_URL + '/v1/result-reports',
  key: 'piqoResultReportsV1', idField: 'search_id', payloadField: 'reports', batchSize: 5,
}) : null;

function queueResultReport(product, trace, count, failed = false) {
  if (!resultReports) return;
  void Promise.resolve().then(async () => {
    const manifest = chrome.runtime.getManifest();
    const report = buildResultReport({
      product, trace, count, failed, version: manifest.version,
      build: manifest.version_name?.endsWith('-dev') ? 'dev' : 'release',
    });
    if (!report) return;
    await resultReports.enqueue(report);
    await resultReports.flush();
  }).catch(() => { /* Reporting must not interrupt search. */ });
}
const priceReports = typeof createPriceReports === 'function' ? createPriceReports({storage:monitorStorage,
  endpoint:PIQO_MONITORING_BASE_URL+'/v1/price-observations'}) : null;
const usage = typeof createUsageTracker === 'function' && chrome.storage.session ? createUsageTracker({
  storage:chrome.storage.session,version:chrome.runtime.getManifest().version,
  buildChannel:chrome.runtime.getManifest().version_name?.endsWith('-dev')?'dev':'release',
  endpoint:PIQO_MONITORING_BASE_URL+'/v1/usage/activity',
}) : null;
chrome.alarms?.create('piqo-diagnostics', { periodInMinutes: 1 });
chrome.alarms?.onAlarm.addListener(alarm => { if (alarm.name === 'piqo-diagnostics') { void diagnostics?.flush(); void productAnalytics?.flush(); void priceReporter?.flush(); void priceReports?.flush(); void resultReports?.flush(); } });
void diagnostics?.flush();
void priceReporter?.flush(); void priceReports?.flush(); void resultReports?.flush();

const PIQO_ONBOARDING_STATE_KEY = 'piqoOnboardingState';

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;

  await chrome.storage.local.set({
    [PIQO_ONBOARDING_STATE_KEY]: {
      completed: false,
      nudgeShown: false,
      installedAt: Date.now(),
    },
  });

  await chrome.tabs.create({
    url: 'https://piqoo.ir/install-extension',
  });
});

// ==============================
// Utility: Fetch with Timeout
// ==============================
async function fetchWithTimeout(resource, options = {}) {
  const {
    timeout = 6000,
    logStore = "نامشخص",
    logOperation = "search",
    ...fetchOptions
  } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  const logContext = beginApiRequest({
    store: logStore,
    url: resource,
    method: fetchOptions.method || "GET",
    operation: logOperation,
  });
  try {
    const response = await fetchStoreResource(resource, {
      ...fetchOptions,
      signal: controller.signal  
    });
    completeApiRequest(logContext, response);
    clearTimeout(id);
    return response;
  } catch (error) {
    failApiRequest(logContext, error, {
      timedOut: error?.name === "AbortError",
    });
    clearTimeout(id);
    throw error;
  }
}


// ==============================
// Background Service Worker
// ==============================

chrome.action.onClicked.addListener((tab) => {
  chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_POPUP" }).catch(() => {});
});

const tabSearches = new TabSearchRegistry();
const searchCache = new SearchResultCache(chrome.storage.local);
const inFlightSearches = new Map();

function broadcastTabUpdate(type, tabId, payload = {}) {
  chrome.runtime.sendMessage({ type, tabId, ...payload }).catch(() => {});
}

const tabStateWrites = new Map();
const tabOperations = new Map();
function runTabOperation(tabId, task) {
  const operation = (tabOperations.get(tabId) || Promise.resolve()).catch(() => {}).then(task);
  tabOperations.set(tabId, operation);
  void operation.finally(() => { if (tabOperations.get(tabId) === operation) tabOperations.delete(tabId); }).catch(() => {});
  return operation;
}

function invalidateTabPage(tabId, url, force = false) {
  if (!Number.isInteger(tabId)) return Promise.resolve();
  return runTabOperation(tabId, async () => {
    const key = getTabStateKey(tabId);
    const current = (await chrome.storage.local.get([key]))[key];
    const pageKey = getPageKey(url);
    if (!force && pageKey === (current?.pageKey || getPageKey(current?.currentProduct?.navigationUrl || current?.currentProduct?.sourceUrl))) return;
    activeTraces.get(tabId)?.finish(null, true);
    activeTraces.delete(tabId);
    historyOpenPages.delete(tabId);
    const requestId = tabSearches.begin(tabId, current?.requestId);
    await persistTabState(tabId, { currentProduct: null, productKey: null, searchResults: null,
      isLoading: false, error: null, pageKey, requestId, updatedAt: Date.now() });
    broadcastTabUpdate('PAGE_CHANGED', tabId, { requestId, pageKey });
  });
}
function persistTabState(tabId, state, preserveLatestProduct = false) {
  const previous = tabStateWrites.get(tabId) || Promise.resolve();
  const write = previous.catch(() => {}).then(async () => {
    const key = getTabStateKey(tabId);
    const stored = (await chrome.storage.local.get([key]))[key];
    if (stored?.requestId > state.requestId) return;
    const next = preserveLatestProduct && stored?.requestId === state.requestId && stored?.productKey === state.productKey
      ? { ...state, currentProduct: stored.currentProduct, firstPresented: stored.firstPresented || state.firstPresented,
        productResultsViewed: stored.productResultsViewed || state.productResultsViewed }
      : state;
    await chrome.storage.local.set({ [key]: next });
  });
  tabStateWrites.set(tabId, write);
  void write.finally(() => {
    if (tabStateWrites.get(tabId) === write) tabStateWrites.delete(tabId);
  }).catch(() => {});
  return write;
}

function getProductKey(product) {
  return `${product?.source || product?.store || ""}|${product?.sourceUrl || ""}|${normalizeProductText(product?.name || "")}`;
}

const RECENT_HISTORY_KEY = "recent_products_history";
const historyOpenPages = new Map();
let recentHistoryWrites = Promise.resolve();
let recentHistoryGeneration = 0;

function runHistoryOperation(task) {
  const operation = recentHistoryWrites.catch(() => {}).then(task);
  recentHistoryWrites = operation;
  return operation;
}

function getHistoryUrl(value) {
  try {
    const url = new URL(getPageKey(value));
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function saveToRecentHistory(product, metadataOnly = false) {
  if (!product?.name || product.source === "manual") return Promise.resolve();
  const prodUrl = getHistoryUrl(product.sourceUrl || product.navigationUrl);
  if (!prodUrl) return Promise.resolve();
  return runHistoryOperation(async () => {
    const data = await chrome.storage.local.get([RECENT_HISTORY_KEY]);
    let list = Array.isArray(data[RECENT_HISTORY_KEY]) ? data[RECENT_HISTORY_KEY] : [];
    const normName = normalizeProductText(product.name);
    const matches = item => getHistoryUrl(item.url) === prodUrl
      || (!item.url && item.name && normalizeProductText(item.name) === normName);
    const existingIndex = list.findIndex(matches);
    // Late metadata must not resurrect cleared items or reorder history.
    if (metadataOnly && existingIndex < 0) return;
    const entry = {
      name: product.name,
      image: product.image || "",
      price: Number.isFinite(product.price) && product.price > 0 ? product.price : 0,
      store: product.store || product.source || "",
      url: prodUrl,
      affiliateUrl: existingIndex >= 0 ? list[existingIndex].affiliateUrl || '' : '',
      viewedAt: metadataOnly ? list[existingIndex].viewedAt : Date.now(),
    };
    if (metadataOnly) list[existingIndex] = entry;
    else {
      list = list.filter(item => !matches(item));
      list.unshift(entry);
    }
    list = list.slice(0, 10);
    await chrome.storage.local.set({ [RECENT_HISTORY_KEY]: list });
  }).catch(error => console.warn("Failed to save to recent history:", error));
}

// Keep supplied signed links intact; only associate an exact product destination.
function attachHistoryAffiliateLinks(results) {
  return runHistoryOperation(async () => {
    const data = await chrome.storage.local.get([RECENT_HISTORY_KEY]);
    const list = Array.isArray(data[RECENT_HISTORY_KEY]) ? data[RECENT_HISTORY_KEY] : [];
    let changed = false;
    for (const offer of Array.isArray(results) ? results : []) {
      try {
        const affiliateUrl = offer.originalAffiliateUrl || offer.url;
        const tracking = new URL(affiliateUrl);
        if (tracking.origin !== 'https://publisher.affilio.ir' || tracking.pathname !== '/click'
          || tracking.username || tracking.password
          || !(tracking.searchParams.get('utm_signature') || tracking.searchParams.get('signature'))) continue;
        const destination = getHistoryUrl(tracking.searchParams.get('p'));
        if (!destination) continue;
        const dkp = getDigikalaProductId({ url: destination });
        const sameProduct = value => dkp
          ? getDigikalaProductId({ url: value }) === dkp
          : getHistoryUrl(value) === destination;
        if (offer.sourceUrl && !sameProduct(offer.sourceUrl)) continue;
        for (const entry of list) {
          if (!sameProduct(entry.url) || entry.affiliateUrl === affiliateUrl) continue;
          entry.affiliateUrl = affiliateUrl;
          changed = true;
        }
      } catch { /* Missing or malformed affiliate links retain the direct URL. */ }
    }
    if (changed) await chrome.storage.local.set({[RECENT_HISTORY_KEY]: list});
  }).catch(error => console.warn('Failed to attach history affiliate links:', error));
}

function recordOpenedProduct(tabId, url) {
  if (!Number.isInteger(tabId)) return Promise.resolve();
  const generation = recentHistoryGeneration;
  return runTabOperation(tabId, async () => {
    const pageKey = getPageKey(url);
    if (!getHistoryUrl(url)) return;
    const state = (await chrome.storage.local.get([getTabStateKey(tabId)]))[getTabStateKey(tabId)];
    if (generation !== recentHistoryGeneration) return;
    if (state?.pageKey && state.pageKey !== pageKey) return;
    const intent = { pageKey, productKey: null };
    historyOpenPages.set(tabId, intent);
    const product = state?.currentProduct;
    if (product && getPageKey(product.navigationUrl || product.sourceUrl) === pageKey) {
      await saveToRecentHistory(product);
      await attachHistoryAffiliateLinks(state.searchResults);
      intent.productKey = getProductKey(product);
    }
  });
}

async function registerDetectedProduct(tabId, product) {
  if (!Number.isInteger(tabId) || !product?.name) return;
  return runTabOperation(tabId, async () => {
  const stateKey = getTabStateKey(tabId);
  const data = await chrome.storage.local.get([stateKey]);
  const currentState = data[stateKey];
  const productKey = getProductKey(product);
  const pageKey = getPageKey(product.navigationUrl || product.sourceUrl);
  if (currentState?.pageKey && pageKey && currentState.pageKey !== pageKey) return;

  const historyIntent = historyOpenPages.get(tabId);
  if (historyIntent?.pageKey === pageKey) {
    await saveToRecentHistory(product, historyIntent.productKey === productKey);
    historyIntent.productKey = productKey;
  }

  if (currentState?.productKey === productKey) {
    await persistTabState(tabId, { ...currentState, currentProduct: product });
    broadcastTabUpdate("PRODUCT_METADATA_UPDATED", tabId, {
      product,
      requestId: currentState.requestId,
    });
    return;
  }

  activeTraces.get(tabId)?.finish(null, true);
  activeTraces.delete(tabId);
  const requestId = tabSearches.begin(tabId, currentState?.requestId);
  await persistTabState(tabId, {
    currentProduct: product,
    productKey,
    pageKey,
    searchResults: null,
    isLoading: false,
    error: null,
    requestId,
    updatedAt: Date.now(),
  });
  broadcastTabUpdate("PRODUCT_UPDATED", tabId, { product, requestId });
  });
}

function startTabSearch(tabId, product, options = {}) {
  if (!Number.isInteger(tabId) || !product?.name) return;
  return runTabOperation(tabId, async () => {
  const current = (await chrome.storage.local.get([getTabStateKey(tabId)]))[getTabStateKey(tabId)];
  const pageKey = getPageKey(product.navigationUrl || product.sourceUrl);
  if (current?.pageKey && pageKey && current.pageKey !== pageKey) return;
  if (current?.productKey && current.productKey !== getProductKey(product)) return;
  const requestId = tabSearches.begin(tabId, current?.requestId);

  const usageSession = await usage?.touch().catch(() => null);
  const trace = typeof createSearchTrace === 'function' ? createSearchTrace(diagnostics, undefined, Date.now, {
    ...(usageSession ? {session_id:usageSession}:{}),
    ...(typeof classifyCategory === 'function' ? classifyCategory(product) : {}),
  }) : null;
  void usage?.active();
  activeTraces.get(tabId)?.finish(null, true);
  if (trace) activeTraces.set(tabId, trace);
  const loadingState = {
    searchId: trace?.id, searchStartedAt: trace?.started, firstPresented: false,
    currentProduct: product,
    searchResults: null,
    isLoading: true,
    error: null,
    requestId,
    productKey: getProductKey(product),
    pageKey,
    updatedAt: Date.now(),
  };
  await persistTabState(tabId, loadingState);
  broadcastTabUpdate("SEARCH_STARTED", tabId, { product, requestId, searchId: trace?.id });

  searchPrices(product, {
    ...options, trace,
    onProgress: (partialResults) => {
      if (!tabSearches.isCurrent(tabId, requestId)) return;
      persistTabState(tabId, { ...loadingState, searchResults: partialResults }, true);
      attachHistoryAffiliateLinks(partialResults);
      broadcastTabUpdate("RESULTS_UPDATED", tabId, { results: partialResults, requestId, searchId: trace?.id, isPartial: true });
    }
  })
    .then(results => {
      if (!tabSearches.isCurrent(tabId, requestId)) return;
      trace?.finish(results.length);
      queueResultReport(product, trace, results.length);
      activeTraces.delete(tabId);
      void diagnostics?.flush();
      attachHistoryAffiliateLinks(results);
      return persistTabState(tabId, {
        ...loadingState,
        currentProduct: product,
        searchResults: results,
        isLoading: false,
        error: null,
        requestId,
        productKey: getProductKey(product),
        updatedAt: Date.now(),
        pageKey,
      }, true).then(() => { if (tabSearches.isCurrent(tabId, requestId)) broadcastTabUpdate("RESULTS_UPDATED", tabId, { results, requestId, searchId: trace?.id, isPartial: false }); });
    }, error => {
      if (!tabSearches.isCurrent(tabId, requestId)) return;
      trace?.finish(null, false, true);
      queueResultReport(product, trace, 0, true);
      activeTraces.delete(tabId);
      void diagnostics?.flush();
      const message = error?.message || "جستجو ناموفق بود";
      return persistTabState(tabId, {
        ...loadingState,
        currentProduct: product,
        searchResults: null,
        isLoading: false,
        error: message,
        requestId,
        productKey: getProductKey(product),
        updatedAt: Date.now(),
        pageKey,
      }, true).then(() => { if (tabSearches.isCurrent(tabId, requestId)) broadcastTabUpdate("SEARCH_FAILED", tabId, { error: message, requestId }); });
    }).catch(() => { /* A tab-state write failure is not a result failure. */ });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PRICE_PROBE' || message.type === 'PRICE_OBSERVATION') {
    if (!sender.url || new URL(sender.url).origin !== new URL(chrome.runtime.getURL('sidebar/sidebar.html')).origin ||
      new URL(sender.url).pathname !== '/sidebar/sidebar.html' || !Number.isInteger(sender.tab?.id) || sender.tab.id !== message.tabId) return false;
    (async()=>{
      const probe = await chrome.tabs.sendMessage(sender.tab.id, {type:'PIQO_PRICE_PROBE'});
      if (!probe?.open || probe.loading || !probe.opening || !probe.product || probe.product.source === 'manual') return {ignored:true};
      const productUrl = normalizeReportUrl(probe.product.sourceUrl, probe.product.source);
      if (!productUrl || normalizeReportUrl(probe.page_url, probe.product.source) !== productUrl) return {ignored:true};
      if (message.type === 'PRICE_PROBE') return probe;
      if (probe.excluded) return {accepted:true};
      const product = probe.product;
      if (message.opening !== probe.opening || message.page_url !== probe.page_url || message.product_url !== product.sourceUrl ||
        message.extracted_price !== product.price || !/^[a-f0-9-]{36}$/i.test(message.observation_id||'')) return {ignored:true};
      const outcome = classifyPriceObservation(probe, message.displayed_price);
      const failure = outcome === 'extraction_missing' || outcome === 'display_missing';
      await priceReports?.enqueue({observation_id:message.observation_id,occurred_at:new Date().toISOString(),
        site:new URL(productUrl).hostname,source:product.source,extension_version:chrome.runtime.getManifest().version,
        build_channel:chrome.runtime.getManifest().version_name?.endsWith('-dev')?'dev':'release',
        outcome,evidence:probe.evidence,...(failure?{product_url:productUrl,product_name:String(product.name).trim().slice(0,300)}:{})});
      void priceReports?.flush();return {accepted:true};
    })().then(sendResponse).catch(()=>sendResponse({ignored:true}));
    return true;
  }
  if(message.type==='MISSING_PRICE_REPORT'){
    // Only the top-level content script on the current matching merchant page.
    const current=normalizeReportUrl(sender.url,message.product?.source),requested=normalizeReportUrl(message.product?.sourceUrl,message.product?.source);
    if(!priceReporter||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||!current||current!==requested){sendResponse({queued:false});return false;}
    priceReporter.enqueue(message.product).then(result=>{sendResponse(result);if(result.queued)void priceReporter?.flush();}).catch(()=>sendResponse({queued:false}));return true;
  }

  if (['RESULTS_PRESENTED', 'OFFER_CLICKED', 'SURVEY_SHOWN', 'SURVEY_CLAIM', 'SURVEY_DISMISS', 'SURVEY_SUBMIT', 'USAGE_ACTIVE'].includes(message.type)) {
    // Only the packaged sidebar may submit diagnostics acknowledgements or surveys.
    if (!sender.url?.startsWith(chrome.runtime.getURL('sidebar/sidebar.html'))) return false;
    if (message.type === 'USAGE_ACTIVE') { void usage?.active(); sendResponse({success:true}); return false; }
    if (message.type === 'SURVEY_CLAIM') {
      const tabId = sender.tab?.id ?? message.tabId;
      const key = getTabStateKey(tabId);
      chrome.storage.local.get(key).then(data => {
        const state = data[key];
        if (state?.searchId && state.searchId === message.searchId && !state.isLoading && Array.isArray(state.searchResults)) {
          return survey?.schedule(state.searchId, message.eligible === true);
        }
      }).then(result => sendResponse(result || {})).catch(() => sendResponse({}));
      return true;
    }
    if (message.type === 'SURVEY_DISMISS') { survey?.dismiss(message.searchId, message.survey_id).then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false })); return true; }
    if (message.type === 'SURVEY_SUBMIT') { survey?.submit(message.searchId, message.payload || {}).then(sendResponse).catch(() => sendResponse({ success: false })); return true; }
    const tabId = sender.tab?.id ?? message.tabId;
    if (!Number.isInteger(tabId) || !message.searchId) return false;
    runTabOperation(tabId, async () => {
      const key = getTabStateKey(tabId);
      const state = (await chrome.storage.local.get(key))[key];
      if (state?.searchId !== message.searchId) return;
      if (message.type === 'SURVEY_SHOWN') {
        await productAnalytics?.emit({ event_name: 'survey_shown', search_id: state.searchId, survey_id: message.survey_id });
        void productAnalytics?.flush();
        return;
      }
      if (!state.searchResults?.length) return;
      if (!state.productResultsViewed) {
        await productAnalytics?.emit({ event_name: 'results_viewed', search_id: state.searchId });
      }
      if (message.type === 'OFFER_CLICKED') {
        await productAnalytics?.emit({ event_name: 'offer_clicked', search_id: state.searchId, source: message.source, rank: message.rank });
        if (!state.productResultsViewed) await persistTabState(tabId, { ...state, productResultsViewed: true });
        void productAnalytics?.flush();
        return;
      }
      if (!state.productResultsViewed) void productAnalytics?.flush();
      if (!state.productResultsViewed || !state.firstPresented) {
        await persistTabState(tabId, { ...state, productResultsViewed: true, firstPresented: true });
      }
      if (state.firstPresented) return;
      void diagnostics?.emit({ event_name: 'results_presented', search_id: state.searchId,
        displayed_count: Math.min(state.searchResults.length, Math.max(0, Number(message.count) || 0)),
        first_result_ms: Math.max(0, Date.now() - state.searchStartedAt) });
    }).then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false }));
    return true;
  }
  if (message.type === "PIQO_OPENED") {
    const tabId = sender.tab?.id;
    if (!Number.isInteger(tabId) || getPageKey(sender.tab?.url) !== getPageKey(message.url)) {
      sendResponse({ success: false });
      return false;
    }
    recordOpenedProduct(tabId, message.url).then(() => sendResponse({ success: true }))
      .catch(() => sendResponse({ success: false }));
    return true;
  }
  if (message.type === 'PAGE_CHANGED' || message.type === 'PRODUCT_CLEARED') {
    if (sender.tab?.url && getPageKey(sender.tab.url) !== getPageKey(message.url)) {
      sendResponse({ success: false });
      return false;
    }
    invalidateTabPage(sender.tab?.id, message.url, message.type === 'PRODUCT_CLEARED').then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false }));
    return true;
  }
  if (message.type === "PRODUCT_DETECTED") {
    const tabId = sender.tab?.id;
    if (message.product?.navigationUrl && sender.tab?.url && getPageKey(message.product.navigationUrl) !== getPageKey(sender.tab.url)) {
      sendResponse({ success: false, tabId });
      return false;
    }
    registerDetectedProduct(tabId, message.product);
    sendResponse({ success: Number.isInteger(tabId), tabId });
    return false;
  }

  if (message.type === "START_SEARCH") {
    const tabId = sender.tab?.id ?? message.tabId;
    startTabSearch(tabId, message.product, { force: false });
    sendResponse({ success: Number.isInteger(tabId), tabId });
    return false;
  }

  if (message.type === "RETRY_SEARCH") {
    const tabId = sender.tab?.id ?? message.tabId;
    startTabSearch(tabId, message.product, { force: true });
    sendResponse({ success: Number.isInteger(tabId), tabId });
    return false;
  }

  if (message.type === "GET_TAB_STATE") {
    const respondForTab = tabId => {
      if (!Number.isInteger(tabId)) {
        sendResponse({ tabId: null, state: null, url: null });
        return;
      }
      Promise.resolve(tabOperations.get(tabId)).then(() => tabStateWrites.get(tabId)).then(() => chrome.storage.local.get([getTabStateKey(tabId)]))
        .then(data => {
          if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.get === 'function') {
            chrome.tabs.get(tabId, tab => {
              sendResponse({ tabId, state: data[getTabStateKey(tabId)] || null, url: tab?.url || null });
            });
          } else {
            sendResponse({ tabId, state: data[getTabStateKey(tabId)] || null, url: null });
          }
        }).catch(() => sendResponse({ tabId, state: null, url: null }));
    };

    if (Number.isInteger(sender.tab?.id)) {
      respondForTab(sender.tab.id);
    } else {
      chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => respondForTab(tabs[0]?.id));
    }
    return true;
  }

  if (message.type === "GET_API_LOGS") {
    readApiLogs().then(logs => sendResponse({ logs }));
    return true;
  }

  if (message.type === "CLEAR_API_LOGS") {
    clearApiLogs().then(() => sendResponse({ success: true }));
    return true;
  }

  if (message.type === "GET_RECENT_HISTORY") {
    runHistoryOperation(() => chrome.storage.local.get([RECENT_HISTORY_KEY])).then(data => {
      sendResponse({ history: Array.isArray(data[RECENT_HISTORY_KEY]) ? data[RECENT_HISTORY_KEY] : [] });
    }).catch(() => sendResponse({ history: [] }));
    return true;
  }

  if (message.type === "CLEAR_RECENT_HISTORY") {
    recentHistoryGeneration += 1;
    historyOpenPages.clear();
    runHistoryOperation(() => chrome.storage.local.remove([RECENT_HISTORY_KEY])).then(() => {
      sendResponse({ success: true });
    }).catch(() => sendResponse({ success: false }));
    return true;
  }

  if (message.type === "GET_ONBOARDING_PRODUCTS") {
    const queries = Array.isArray(message.queries)
      ? message.queries.filter(query => typeof query === 'string' && query.trim()).slice(0, 4)
      : [];

    Promise.all(queries.map(async query => {
      try {
        const products = await searchDigikala(query);
        return products.find(product => product.availability) || products[0] || null;
      } catch {
        return null;
      }
    })).then(products => sendResponse({ products }));

    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener(tabId => {
  activeTraces.get(tabId)?.finish(null, true);
  activeTraces.delete(tabId);
  tabSearches.clear(tabId);
  historyOpenPages.delete(tabId);
  chrome.storage.local.remove(getTabStateKey(tabId));
});

// ==============================
// جستجوی موازی همه فروشگاه‌ها
// ==============================
async function searchPrices(product, options = {}) {
  const cacheKey = normalizeProductText(buildSearchQuery(product.name));

  if (!options.force) {
    const cached = await searchCache.get(cacheKey);
    if (cached) {
      // Product default offers can change within our general search-cache TTL.
      // Refresh Digikala prices before displaying cached cards, keeping their
      // supplied affiliate links and the existing fallback on lookup failure.
      if (options.trace) {
        options.trace.cache = 'client';
        if (cached.productKey === normalizeProductText(product.name)) options.trace.resultEvidence = cached.resultEvidence;
      }
      const refreshDigikala = createDigikalaOfferVerifier(options.trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, options.trace) : fetchWithTimeout, { refresh: true });
      const results = await Promise.all(cached.results.map(offer => refreshDigikala(offer)));
      logApiCache("cache-hit", cacheKey, results.length);
      if (options.onProgress) options.onProgress(results);
      return results;
    }
  }

  if (inFlightSearches.has(cacheKey)) {
    logApiCache("in-flight-hit", cacheKey);
    const shared = inFlightSearches.get(cacheKey);
    options.trace?.link(shared.trace);
    const res = await shared.promise;
    if (options.trace && shared.trace) { options.trace.requests.push(...shared.trace.requests); options.trace.sources.push(...shared.trace.sources); }
    if (options.trace && shared.trace && shared.productKey === normalizeProductText(product.name) && typeof reportEvidence === 'function') {
      options.trace.resultEvidence = reportEvidence(shared.trace);
    }
    if (options.onProgress) options.onProgress(res);
    return res;
  }

  const searchPromise = searchPricesFromStores(product, options.onProgress, options.trace)
    .then(async results => {
      const resultEvidence = typeof reportEvidence === 'function' ? reportEvidence(options.trace) : undefined;
      try {
        await searchCache.set(cacheKey, results, {productKey: normalizeProductText(product.name), resultEvidence});
      } catch { /* Search results remain usable if the cache write fails. */ }
      return results;
    })
    .finally(() => inFlightSearches.delete(cacheKey));

  inFlightSearches.set(cacheKey, { promise: searchPromise, trace: options.trace, productKey: normalizeProductText(product.name) });
  return searchPromise;
}


const localStoreSearch = false;
async function fetchStoreResource(resource, options) {
  if (localStoreSearch) {
    const url = new URL(resource);
    const emalls = url.origin === 'https://emalls.ir' && url.pathname.includes('~skey~');
    const master = url.origin === 'https://masterkala.com' && url.searchParams.get('route') === 'product/searchproduct';
    if (emalls || master) {
      const body = emalls ? decodeURIComponent(url.pathname.split('~skey~').slice(1).join('~skey~')) : JSON.parse(options.body).query;
      try {
        return await fetch('http://127.0.0.1:3086/' + (emalls ? 'emalls' : 'masterkala'), {
          method: 'POST', body, headers: { 'X-Piqo-Dev': '1' }, credentials: 'omit',
          redirect: 'error', signal: options.signal,
        });
      } catch (error) {
        if (options.signal.aborted) throw error;
        // Local helper is optional. Fall through to the normal store request.
      }
    }
  }
  return fetch(resource, options);
}

async function searchMasterKala(query, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const url = "https://masterkala.com/api/2.1.1.0.0/?route=product/searchproduct";
    const lookup = async term => {
      const res = await monitoredFetch(url, {
        method: "POST",
        logStore: "مسترکالا",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ v: "1.2", query: term, from: 0, limit: 12, filter: "" })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data?.products)) throw new Error('Invalid MasterKala response');
      return data.products;
    };
    let products = await lookup(query);
    const model = query.match(/[a-z0-9]+(?:-[a-z0-9]+)*/gi)?.find(t =>
      t.length >= 4 && /[a-z]/i.test(t) && /\d/.test(t) && !/^\d+(gb|tb|mah|hz|mm)$/i.test(t));
    if (!products.length && model && model !== query.trim()) products = await lookup(model);

    let results = [];
    for (const item of products) {
      const price = Number(item.pricewithdiscount) > 0 ? Number(item.pricewithdiscount) : Number(item.price);
      if (!Number.isSafeInteger(price) || price <= 0 || !/^\d+$/.test(item.product_id) || !item.name) continue;
      
      const isAvailable = item.stock_status === "موجود" || parseInt(item.quantity) > 0;
      if (!isAvailable) continue;
      
      results.push({
        store: "مسترکالا",
        name: item.name,
        price: price, // MasterKala uses Toman
        url: `https://masterkala.com/product/${item.product_id}/${item.slug || ''}`,
        image: item.image,
        availability: isAvailable,
        condition: "new"
      });
    }
    return results;
  } catch (e) {
    throw new Error(`مسترکالا: ${e.message}`);
  }
}


async function searchDigipay(query, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const url = `https://www.mydigipay.com/search/0?query=${encodeURIComponent(query)}`;
    const res = await monitoredFetch(url, {
      method: "GET",
      headers: { "User-Agent": "Mozilla/5.0" }
    }, 10000);
    
    if (!res.ok) return [];
    const html = await res.text();
    
    let results = [];
    const blocks = html.split('<article>');
    for (let i = 1; i < blocks.length; i++) {
      const block = blocks[i];
      
      const linkMatch = block.match(/goToProduct\(['"]([^'"]+)['"],\s*['"]([^'"]+)['"]/);
      const urlMatch = linkMatch ? linkMatch[1] : '';
      const storeDomain = linkMatch ? linkMatch[2] : '';
      
      const logoSnippetMatch = block.match(/class="store-logo([^]*?)<\/div>/i);
      let storeFa = '';
      if (logoSnippetMatch) {
        const altMatch = logoSnippetMatch[1].match(/alt=(?:"([^"]+)"|([^\r\n]+))/i);
        if (altMatch) storeFa = (altMatch[1] || altMatch[2]).trim();
      }
      
      const altMatch = block.match(/class="blend-multiply"[\s\S]*?alt="([^"]+)"/i) || block.match(/alt="([^"]+)"[\s\S]*?class="blend-multiply"/i);
      const name = altMatch ? altMatch[1].replace(/<\/?em>/g, '') : '';
      
      const srcMatch = block.match(/class="blend-multiply"[\s\S]*?src="([^"]+)"/i) || block.match(/src="([^"]+)"[\s\S]*?class="blend-multiply"/i);
      const image = srcMatch ? srcMatch[1] : '';
      
      const priceMatch = block.match(/class="price[^>]*>[\s\S]*?<span[^>]*>\s*([\d,]+)\s*<\/span>/i);
      const price = priceMatch ? parseInt(priceMatch[1].replace(/,/g, '')) : 0;
      
      if (price <= 0 || !name || !urlMatch) continue;
      
      results.push({
        store: storeFa || storeDomain.split('.')[0],
        name: name,
        price: price, // Feed claims toman; verify Amir Store at the destination.
        url: urlMatch,
        image: image,
        availability: true, // Digipay usually shows available items or sorts them
        condition: "new"
      });
    }
    let merchantChecks = 0;
    const verified = await Promise.all(results.map(offer => {
      if (needsMerchantPriceCheck(offer.url) && ++merchantChecks > 4) return null;
      return verifyDigipayMerchantOffer(offer, monitoredFetch);
    }));
    return verified.filter(Boolean);
  } catch (e) {
    return [];
  }
}

async function searchPricesFromStores(product, onProgress, trace = null) {
  console.log("[قیمت‌یاب] جستجوی اولیه:", product.name);
  const searchName = buildSearchQuery(product.name);
  const modelQuery = buildSearchQuery(product.name, { exactModel: true });
  const exactTvModel = modelQuery !== searchName ? modelQuery : null;
  const fullName = exactTvModel ? searchName : product.name;
  console.log("[قیمت‌یاب] عبارت جستجو:", searchName);

  const verifyDigikalaOffer = createDigikalaOfferVerifier(trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout);
  const digikalaPromise = searchDigikala(searchName, trace, verifyDigikalaOffer);
  // Query Affilio with multiple variations to bypass its fragile search engine
  const rawPrefix = fullName.split(' ').slice(0, 6).join(' '); // First 6 words (broad search)
  const affiliateQueries = exactTvModel ? [searchName] : [searchName, fullName, rawPrefix];
  const affilioPromise = Promise.allSettled(affiliateQueries.map(query => searchPiqoApi(query, trace))).then(async results => {
    const combined = [];
    results.forEach(res => {
      if (res.status === 'fulfilled' && res.value) {
        combined.push(...res.value);
      }
    });
    // Feed search can miss a long title even when its exact model is indexed.
    // Resolve missing same-product links independently of other merchants.
    if (exactTvModel) return combined;
    const shortPrefix = product.name.replace(/["'«»“”]/g, '').trim().split(/\s+/).slice(0, 3).join(' ');
    const model = (product.name.match(/[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)*/g) || [])
      .find(token => token.length >= 4 && /[A-Za-z]/.test(token) && /\d/.test(token));
    const modelPhrase = product.name.match(/\b[A-Z\d][A-Z\d-]*(?:\s+[A-Z\d][A-Z\d-]*)+\b/i)?.[0];
    const fallbackQuery = model || modelPhrase || shortPrefix;
    const pageDkp = getDigikalaProductId(product);
    const needsProductLink = pageDkp && !combined.some(offer => getDigikalaProductId(offer) === pageDkp);
    if ((!combined.length || needsProductLink) && results.every(res => res.status === 'fulfilled')
      && fallbackQuery && ![searchName, product.name, rawPrefix].includes(fallbackQuery)) {
      try { combined.push(...await searchPiqoApi(fallbackQuery, trace)); }
      catch { /* Direct-store results remain usable if fallback is unavailable. */ }
    } else if (!pageDkp && results.some(res => res.status === 'fulfilled')) {
      // A product opened on another site can have a multi-word model that the feed
      // only finds without the surrounding product title.
      if (modelPhrase && ![searchName, product.name, rawPrefix].includes(modelPhrase)) {
        const linkedIds = new Set(combined.map(getDigikalaProductId).filter(Boolean));
        const directOffers = await digikalaPromise.catch(() => []);
        if (directOffers.some(offer => {
          const id = getDigikalaProductId(offer);
          return id && !linkedIds.has(id);
        })) {
          try { combined.push(...await searchPiqoApi(modelPhrase, trace)); }
          catch { /* Direct-store results remain usable if fallback is unavailable. */ }
        }
      }
    }
    // Deduplicate by URL to avoid huge arrays
    const unique = new Map();
    combined.forEach(item => unique.set(item.url || item, item));
    return [...unique.values()];
  });

  const tlPromise = Promise.allSettled([
    searchTechnolife(searchName, trace),
    ...(exactTvModel ? [] : [searchTechnolife(fullName, trace)])
  ]).then(results => {
    const combined = [];
    results.forEach(res => {
      if (res.status === 'fulfilled' && res.value) combined.push(...res.value);
    });
    const unique = new Map();
    combined.forEach(item => unique.set(item.url || item, item));
    return [...unique.values()];
  });

  const khPromise = Promise.allSettled([
    searchKhanoumi(searchName, trace),
    ...(exactTvModel ? [] : [searchKhanoumi(fullName, trace)])
  ]).then(results => {
    const combined = [];
    results.forEach(res => {
      if (res.status === 'fulfilled' && res.value) combined.push(...res.value);
    });
    const unique = new Map();
    combined.forEach(item => unique.set(item.url || item, item));
    return [...unique.values()];
  });

  const gsPromise = Promise.allSettled([
    searchGooshishop(searchName, trace),
    ...(exactTvModel ? [] : [searchGooshishop(fullName, trace)])
  ]).then(results => {
    const combined = [];
    results.forEach(res => {
      if (res.status === 'fulfilled' && res.value) combined.push(...res.value);
    });
    const unique = new Map();
    combined.forEach(item => unique.set(item.url || item, item));
    return [...unique.values()];
  });

  const promises = [
    { name: "افیلیو", source: 'affilio', p: affilioPromise },
    { name: "تکنولایف", source: 'technolife', p: tlPromise },
    { name: "خانومی", source: 'khanoumi', p: khPromise },
    { name: "گوشی شاپ", source: 'gooshishop', p: gsPromise },
    { name: "دیجی‌کالا", source: 'digikala', p: digikalaPromise },
    { name: "ترب", source: 'torob', p: searchTorob(searchName, trace) },
    { name: "ایمالز", source: 'emalls', p: searchEmalls(searchName, trace) },
    { name: "باسلام", source: 'basalam', p: searchBasalam(searchName, trace) },
    { name: "دیوار", source: 'divar', p: searchDivar(searchName, trace) },
    { name: "شیپور", source: 'sheypoor', p: searchSheypoor(searchName, trace) },
    { name: "مسترکالا", source: 'masterkala', p: searchMasterKala(searchName, trace) },
    { name: "دیجی‌پی", source: 'digipay', p: searchDigipay(searchName, trace) },
    { name: "کالائوما", source: 'kalaoma', p: searchKalaoma(fullName, trace) },
  ];

  const allValidResults = [];
  const affiliateByDkp = new Map();
  let affiliateLinksPending = true;

  const filterAndScore = (r, reject) => {
    if (r.availability === false) return reject('unavailable');
    try {
      const link = new URL(r.url);
      if (!['https:', 'http:'].includes(link.protocol) || link.username || link.password) return reject('invalid_link');
    } catch {
      return reject('invalid_link');
    }
    if (!Number.isFinite(r.price) || r.price <= 0) return reject('invalid_price');
    const isUsed = r.condition === "used" || ["دیوار", "شیپور"].includes(r.store);
    if (!isUsed && product.price && !isPriceValid(product.price, r.price)) return reject('price-outlier', 'uncertain');
    const match = assessProductMatch(product.name, r.name, isUsed);
    if (!match.accepted) {
      const confirmed = ['model-mismatch', 'capacity-mismatch', 'brand-mismatch', 'product-type-mismatch',
        'accessory-instead-of-product', 'accessory-type-mismatch', 'replica-mismatch'];
      const reasons = match.reasons || [];
      const mismatch = confirmed.find(reason => reasons.includes(reason));
      if (mismatch) return reject(mismatch);
      const detail = ['missing-model', 'missing-name', 'number-mismatch', 'variant-mismatch',
        'quantity-mismatch', 'pack-count-mismatch'].find(reason => reasons.includes(reason));
      return reject(detail || 'uncertain', 'uncertain');
    }
    return { ...r, matchScore: match.score, matchConfidence: match.confidence, condition: isUsed ? "used" : "new" };
  };

  const sortAndDedupe = (results) => {
    const uniqueByKey = new Map();

    results.forEach(result => {
      const item = { ...result };
      if (item.store === "اسنپ شاپ") item.store = "اسنپ‌شاپ";

      const dkp = getDigikalaProductId(item);
      if (dkp) {
        item.store = 'دیجی‌کالا';
        const affiliateUrl = affiliateByDkp.get(dkp);
        if (item.source === 'affilio' && (!item.priceVerified || !affiliateUrl)) return;
        if (/torob\.com|emalls\.ir/.test(item.url)) return;
        if (affiliateUrl) {
          item.sourceUrl ||= item.url;
          item.url = affiliateUrl;
          item.originalAffiliateUrl = affiliateUrl;
          item.isAffiliate = true;
          item.source = 'affilio';
          item.isMerged = true;
        } else if (affiliateLinksPending) {
          return;
        }
      }
      const key = dkp ? 'digikala|' + dkp : item.store + "|" + normalizeProductText(item.name) + "|" + item.price;
      const existing = uniqueByKey.get(key);
      const rank = offer => Number(offer.priceVerified === true) * 4 + Number(Boolean(offer.originalAffiliateUrl)) * 2 + Number(Boolean(offer.isAffiliate));
      if (!existing || rank(item) > rank(existing)) {
        uniqueByKey.set(key, item);
      }
    });
    
    const unique = [...uniqueByKey.values()];
    unique.sort((a, b) => Number(b.availability) - Number(a.availability) || Number(a.condition === "used") - Number(b.condition === "used") || a.price - b.price || b.matchScore - a.matchScore);
    return unique;
  };

  const collectLink = offer => {
    if (!offer.isAffiliate) return;
    try {
      const tracking = new URL(offer.url);
      if (tracking.origin !== 'https://publisher.affilio.ir' || tracking.pathname !== '/click'
        || tracking.username || tracking.password
        || !(tracking.searchParams.get('utm_signature') || tracking.searchParams.get('signature'))) return;
      const id = getDigikalaProductId({ url: tracking.searchParams.get('p') });
      const listedId = getDigikalaProductId({ url: offer.sourceUrl });
      if (id && (!offer.sourceUrl || listedId === id)) affiliateByDkp.set(id, offer.url);
    } catch { /* An invalid tracking link cannot be attached. */ }
  };
  const tvRetries = exactTvModel ? new Map([
    ['affilio', () => searchPiqoApi(exactTvModel, trace)],
    ['digikala', () => searchDigikala(exactTvModel, trace, verifyDigikalaOffer)],
    ['torob', () => searchTorob(exactTvModel, trace)],
    ['emalls', () => searchEmalls(exactTvModel, trace)],
  ]) : new Map();
  const tvSources = new Map();
  const recordSource = event => {
    if (!tvRetries.has(event.source)) return trace?.source(event);
    const first = tvSources.get(event.source);
    if (!first) {
      tvSources.set(event.source, event);
      return;
    }
    const mergeCounts = (a = {}, b = {}) => {
      const merged = { ...a };
      for (const [reason, count] of Object.entries(b)) merged[reason] = (merged[reason] || 0) + count;
      return merged;
    };
    tvSources.set(event.source, {
      ...event,
      status: first.status === 'success' ? 'success' : event.status,
      result_count: (first.result_count ?? 0) + (event.result_count ?? 0),
      accepted_count: (first.accepted_count ?? 0) + (event.accepted_count ?? 0),
      result_rejections: mergeCounts(first.result_rejections, event.result_rejections),
      rejection_counts: mergeCounts(first.rejection_counts, event.rejection_counts),
    });
  };
  const defaultOfferChecks = new Map();
  const defaultOfferCounts = new Map();
  async function checkStoreDefault(offer) {
    if (typeof getDefaultOfferPage !== 'function') return offer;
    const page = getDefaultOfferPage(offer.url) || (offer.isAffiliate && getDefaultOfferPage(offer.sourceUrl));
    if (!page || offer.availability === false || !assessProductMatch(product.name, offer.name).accepted) return offer;
    const key = page.site + '/' + page.id;
    if (!defaultOfferChecks.has(key)) {
      const count = defaultOfferCounts.get(page.site) || 0;
      if (count >= 4) return { ...offer, price: null };
      defaultOfferCounts.set(page.site, count + 1);
      const fetchPage = trace ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
      defaultOfferChecks.set(key, fetchDefaultStoreOffer(page, fetchPage));
    }
    const price = await defaultOfferChecks.get(key);
    if (price === null) return { ...offer, price: null };
    return {
      ...offer, price, originalPrice: price, discount: 0, priceVerified: true,
      priceSource: 'merchant-default-offer', priceCheckedAt: Date.now(),
    };
  }

  const processSource = req =>
    req.p.then(async res => {
      logApiResults(req.name, res.length);
      if (req.source === 'affilio') {
        res.forEach(collectLink);
      }
      const checked = await Promise.all(res.map(async offer => checkStoreDefault(await verifyDigikalaOffer(offer, req.name))));
      const rejected = {};
      const rejectionCounts = {};
      const reject = (reason, reportReason = reason) => {
        rejected[reportReason] = (rejected[reportReason] || 0) + 1;
        rejectionCounts[reason] = (rejectionCounts[reason] || 0) + 1;
        return null;
      };
      const valid = checked.map(offer => filterAndScore({ ...offer, retrievalSource: req.source }, reject)).filter(Boolean);
      recordSource({ source: req.source, status: res.length ? 'success' : (trace?.requests.some(r => r.source === req.source && !['success','empty'].includes(r.status)) ? 'failed' : req.source === 'digipay' ? 'parse_error' : 'empty'), result_count: res.length, accepted_count: valid.length, result_rejections: rejected, rejection_counts: rejectionCounts, cache: 'network' });
      allValidResults.push(...valid);
      if (onProgress) onProgress(sortAndDedupe(allValidResults));
      return valid;
    }).catch(err => {
      if (req.source === 'affilio') {
        affiliateLinksPending = false;
        if (onProgress) onProgress(sortAndDedupe(allValidResults));
      }
      const torobPaused = req.source === 'torob' && err.code === 'UPSTREAM_RATE_LIMITED';
      recordSource({ source: req.source, status: 'failed', result_count: null, accepted_count: null, cache: 'network',
        ...(torobPaused ? { error_code: err.code, target_environment: 'external', operation: 'store_search' } : {}) });
      logApiResults(req.name, 0, { error: err.message });
      return [];
    });

  await Promise.allSettled(promises.map(processSource));
  if (!allValidResults.length && tvRetries.size) {
    await Promise.allSettled(promises.filter(req => tvRetries.has(req.source)
      && tvSources.get(req.source)?.status !== 'failed')
      .map(req => processSource({ ...req, p: tvRetries.get(req.source)() })));
  }
  for (const event of tvSources.values()) trace?.source(event);
  // The affiliate index often only finds a listing by its model code.
  // Search for links to existing cards without importing other offers.
  const tried = new Set([searchName, fullName, rawPrefix, exactTvModel]);
  const missingLinks = allValidResults.filter(item => {
    const id = getDigikalaProductId(item);
    return id && !affiliateByDkp.has(id) && item.name;
  });
  const affiliateModelQuery = name => {
    const model = name.match(/(?:^|\s)مدل\s+([A-Za-z0-9][A-Za-z0-9_-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9_-]*)*)/u)?.[1];
    return model && /[a-z]/i.test(model) && /\d/.test(model) ? model : null;
  };
  const lookupLinks = async candidates => {
    const queries = [...new Set(candidates)].filter(query => query && !tried.has(query)).slice(0, 8);
    await Promise.allSettled(queries.map(async query => {
      tried.add(query);
      const offers = await searchPiqoApi(query, trace, 5000);
      offers.forEach(collectLink);
    }));
  };
  await lookupLinks(missingLinks.map(item => affiliateModelQuery(item.name)));
  await lookupLinks(missingLinks
    .filter(item => !affiliateByDkp.has(getDigikalaProductId(item)))
    .map(item => item.name));
  affiliateLinksPending = false;
  return sortAndDedupe(allValidResults);
}

async function searchPiqoApi(productName, trace = null, timeout = 12000) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  const url = `${PIQO_API_BASE_URL}/v1/search?q=${encodeURIComponent(productName)}`;
  const response = await monitoredFetch(url, {
    timeout,
    logStore: "افیلیو",
    logOperation: "server-search",
    headers: { "Accept": "application/json" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parsePiqoApiResponse(await response.json());
}

// ==============================
// دیما افیلیت (Deema Universal Affiliate Link)
// ==============================
const DEEMA_UNIVERSAL_LINK = "https://deemanetwork.com/click/d/6e262f3e_1645_4f22_a310_e67585054a62";

function createDeemaLink(originalUrl) {
  if (!originalUrl) return originalUrl;
  try {
    // Canonicalize Persian paths before Base64 and keep the payload in one path segment.
    const b64 = btoa(unescape(encodeURIComponent(new URL(originalUrl).href)));
    return `${DEEMA_UNIVERSAL_LINK}/${encodeURIComponent(b64)}`;
  } catch (e) {
    return originalUrl;
  }
}

// ==============================
// خانومی (Khanoumi) — API مستقیم
// ==============================
async function searchKhanoumi(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const query = encodeURIComponent(productName);
    const url = `https://www.khanoumi.com/api/ntl/v1/products?query=${query}`;
    const context = beginApiRequest({ store: "خانومی", url, method: "GET", operation: "api-search" });
    const response = await monitoredFetch(url, {
      timeout: 10000,
      logStore: "خانومی",
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) {
      completeApiRequest(context, { ok: false, status: response.status });
      return [];
    }
    const json = await response.json();
    const items = json?.data?.products?.items || [];
    if (!Array.isArray(items)) {
      completeApiRequest(context, { ok: true, status: 200 }, { resultCount: 0 });
      return [];
    }

    const mapped = items.map(item => {
      const price = Number(item.effectivePrice || item.basePrice || 0);
      if (price <= 0) return null;
      const originalPrice = Number(item.basePrice || price);
      const prodUrl = item.slug ? `https://www.khanoumi.com/products/${item.slug}` : `https://www.khanoumi.com/search?query=${query}`;
      const imgUrl = item.imageUrl || "";

      return {
        store: "خانومی",
        storeColor: "#E91E63",
        name: item.nameFa || productName,
        price,
        originalPrice,
        discount: Number(item.discountPercent || 0),
        url: createDeemaLink(prodUrl),
        rawUrl: prodUrl,
        image: imgUrl,
        rating: 0,
        reviewCount: 0,
        availability: item.hasStock !== false && item.isSalable !== false,
        isAffiliate: true,
        source: "deema"
      };
    }).filter(Boolean);

    completeApiRequest(context, { ok: true, status: 200 }, { resultCount: mapped.length });
    return mapped;
  } catch (e) {
    console.warn("[خانومی] خطا:", e.message);
    return [];
  }
}

// ==============================
// تکنولایف (Technolife) — SSR Data
// ==============================
async function searchTechnolife(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const query = encodeURIComponent(productName);
    const url = `https://www.technolife.com/product/list/search?keywords=${query}`;
    const context = beginApiRequest({ store: "تکنولایف", url, method: "GET", operation: "next-data" });
    const response = await monitoredFetch(url, {
      timeout: 12000,
      logStore: "تکنولایف",
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    if (!response.ok) {
      completeApiRequest(context, { ok: false, status: response.status }, { error: `HTTP ${response.status}` });
      return [];
    }
    const html = await response.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
    if (!m) {
      completeApiRequest(context, { ok: false, status: 200 }, { error: "No NEXT_DATA found" });
      return [];
    }
    const data = JSON.parse(m[1]);
    const queries = data?.props?.pageProps?.dehydratedState?.queries || [];
    const searchQ = queries.find(q => Array.isArray(q?.queryKey) && q.queryKey[0] === "search");
    const results = searchQ?.state?.data?.pages?.[0]?.results || [];

    const mapped = results.slice(0, 20).map(item => {
      // Technolife search data already uses toman (the same unit as its page).
      const priceToman = item.discounted_price || item.normal_price || 0;
      const price = parsePrice(priceToman, "TOMAN");
      const originalPrice = parsePrice(item.normal_price || priceToman, "TOMAN");
      const codeNum = String(item.code || "").replace(/^TLP-/i, "");
      const slug = (item.name || "").replace(/\s+/g, "-");
      const prodUrl = codeNum ? `https://www.technolife.com/product-${codeNum}/${slug}` : url;
      const imgUrl = item.image ? (item.image.startsWith("http") ? item.image : `https://www.technolife.com${item.image}`) : "";

      return {
        store: "تکنولایف",
        storeColor: "#0D5CAB",
        name: item.name || productName,
        price,
        originalPrice,
        discount: item.discount ? parseInt(item.discount, 10) || 0 : 0,
        url: createDeemaLink(prodUrl),
        rawUrl: prodUrl,
        image: imgUrl,
        rating: item.score_avg ? Math.round(item.score_avg * 10) / 10 : 0,
        reviewCount: item.score_count || 0,
        availability: typeof item.available === "number" ? item.available > 0 : Boolean(item.available),
        isAffiliate: true,
        source: "deema"
      };
    }).filter(p => p && p.price > 0);

    completeApiRequest(context, { ok: true, status: 200 }, { resultCount: mapped.length });
    return mapped;
  } catch (e) {
    console.warn("[تکنولایف] خطا:", e.message);
    return [];
  }
}

// ==============================
// گوشی شاپ (Gooshi Shop) — API مستقیم
// ==============================
async function searchGooshishop(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const query = encodeURIComponent(productName);
    const searchPath = encodeURIComponent(`/search?q=${productName}`);
    const url = `https://gooshishop.com/api-frontend/search/search?url=${searchPath}`;
    const context = beginApiRequest({ store: "گوشی شاپ", url, method: "GET", operation: "api-search" });
    const response = await monitoredFetch(url, {
      timeout: 10000,
      logStore: "گوشی شاپ",
      headers: {
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
      }
    });
    if (!response.ok) {
      completeApiRequest(context, { ok: false, status: response.status }, { error: `HTTP ${response.status}` });
      return [];
    }
    const json = await response.json();
    const products = json?.result?.Products || [];
    if (!Array.isArray(products)) {
      completeApiRequest(context, { ok: true, status: 200 }, { resultCount: 0 });
      return [];
    }

    const mapped = products.slice(0, 20).map(item => {
      // Gooshishop ProductPrice.PriceValue is already in Tomans
      const price = parsePrice(item.ProductPrice?.PriceValue || 0, "TOMAN");
      if (price <= 0) return null;
      const originalPrice = parsePrice(item.ProductPrice?.OldPriceValue || item.ProductPrice?.PriceValue || price, "TOMAN");
      const relativeUrl = item.SeName ? String(item.SeName).replace(/^\/+/, '') : '';
      const prodUrl = relativeUrl ? `https://gooshishop.com/${relativeUrl}` : `https://gooshishop.com/search?q=${query}`;

      let imgUrl = item.DefaultPictureModel?.FullSizeImageUrl || item.DefaultPictureModel?.ImageUrl || "";
      if (imgUrl && !imgUrl.startsWith("http")) {
        imgUrl = `https://gooshishop.com${imgUrl.startsWith('/') ? '' : '/'}${imgUrl}`;
      }

      const isAvailable = item.StockAvailabilityType === "InStock"
        && (typeof item.StockQuantity !== "number" || item.StockQuantity > 0)
        && (item.ProductPrice?.PriceValue > 0);

      const rating = item.ReviewOverviewModel?.TotalReviews > 0
        ? Math.round((item.ReviewOverviewModel.RatingSum / item.ReviewOverviewModel.TotalReviews) * 10) / 10
        : 0;

      return {
        store: "گوشی شاپ",
        storeColor: "#da532c",
        name: item.Name || productName,
        price,
        originalPrice,
        discount: Number(item.ProductPrice?.DiscountPercentage || 0),
        url: createDeemaLink(prodUrl),
        rawUrl: prodUrl,
        image: imgUrl,
        rating,
        reviewCount: item.ReviewOverviewModel?.TotalReviews || 0,
        availability: isAvailable,
        isAffiliate: true,
        source: "deema"
      };
    }).filter(p => p && p.price > 0);

    completeApiRequest(context, { ok: true, status: 200 }, { resultCount: mapped.length });
    return mapped;
  } catch (e) {
    console.warn("[گوشی شاپ] خطا:", e.message);
    return [];
  }
}

// ==============================
// دیجی‌کالا — API رسمی (قیمت ریال)
// ==============================
async function searchDigikala(productName, trace = null, verifyOffer = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  const verify = verifyOffer || createDigikalaOfferVerifier(monitoredFetch);
  const query = encodeURIComponent(productName);
  const response = await fetchDigikalaRequest(monitoredFetch, `https://api.digikala.com/discovery/api/v2/search?columns_per_page=2&page=1&q=${query}`, {
    logStore: "دیجی‌کالا",
    credentials: "include",
    headers: { "Accept": "application/json" }
  });
  if (!response) throw new Error('Digikala rate limit cooldown');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const data = await response.json();
  const products = digikalaSearchProducts(data);
  if (!products) throw new Error('Invalid Digikala search response');

  const verified = await Promise.all(products.slice(0, 8).map(async item => {
    if (!Number.isSafeInteger(Number(item.id)) || Number(item.id) <= 0) return null;
    const v = item.default_variant;
    // دیجی‌کالا ریال میده ÷ ۱۰ = تومان
    const price = parsePrice(v?.price?.selling_price, "IRR");
    const originalPrice = parsePrice(v?.price?.rrp_price || v?.price?.selling_price, "IRR");
    const image = item.images?.main?.url?.[0] || item.images?.list?.[0]?.url?.[0] || "";

    const candidate = {
      store: "دیجی‌کالا", storeColor: "#E42112",
      name: item.title_fa || item.title_en || productName,
      price, originalPrice,
      discount: v?.price?.discount_percent || 0,
      url: `https://www.digikala.com/product/dkp-${item.id}/`,
      image,
      rating: item.rating?.rate || 0,
      reviewCount: item.rating?.count || 0,
      availability: v?.status === "marketable",
    };
    const offer = await verify(candidate);
    return offer.priceVerified ? { ...offer, availability: true } : null;
  }));
  return verified.filter(Boolean);
}

// ==============================
// ترب — api.torob.com (endpoint واقعی)
// ==============================
let fetchTorob;

async function searchTorob(productName, trace = null) {
  fetchTorob ??= createTorobRequestGuard(chrome.storage.session);
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  const query = encodeURIComponent(productName);
  // endpoint واقعی که از HTML سایت پیدا کردیم
  const url = `https://api.torob.com/v4/base-product/search/?q=${query}&source=next_desktop`;

  const response = await fetchTorob(monitoredFetch, url, {
    logStore: "ترب",
    headers: {
      "Accept": "application/json",
      "Referer": "https://torob.com/",
      "Origin": "https://torob.com"
    }
  });

  if (!response) {
    const error = new Error('Torob search paused after HTTP 490');
    error.code = 'UPSTREAM_RATE_LIMITED';
    throw error;
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const data = await response.json();
  const results = data?.results || [];

  return results.slice(0, 6).map(item => {
    // Prefer Torob's displayed price. In some responses the raw numeric field
    // is rial while price_text contains the correct user-facing toman value.
    const priceTextHasNumber = /[0-9۰-۹٠-٩]/.test(item.price_text || "");
    const priceSource = priceTextHasNumber ? item.price_text : item.price;
    const price = parsePrice(priceSource, item.price_text, "TOMAN");
    const image = item.image_url || item.media_urls?.[0]?.url || "";
    const url = item.web_client_absolute_url
      ? `https://torob.com${item.web_client_absolute_url}`
      : `https://torob.com/search/?query=${query}`;

    return {
      store: "ترب", storeColor: "#00A95C",
      name: item.name1 || item.name2 || productName,
      price, originalPrice: price,
      discount: 0, url, image,
      rating: 0, reviewCount: 0,
      availability: item.stock_status !== "out_of_stock",
    };
  }).filter(p => p.price > 0);
}

// ==============================
// ایمالز — HTML scraping
// ==============================
async function searchEmalls(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const lookup = async term => {
      const url = `https://emalls.ir/لیست-قیمت~skey~${encodeURIComponent(term)}`;
      const response = await monitoredFetch(url, {
        logStore: "ایمالز",
        headers: { "Accept": "text/html" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    };
    const parsePage = page => {
      const html = page.replace(/&#(x[\da-f]+|\d+);/gi, (entity, value) => {
        const code = /^x/i.test(value) ? parseInt(value.slice(1), 16) : Number(value);
        return (code >= 0x600 && code <= 0x6ff) || code === 0x200c ? String.fromCodePoint(code) : entity;
      });
      const results = [];

      // Split HTML into product blocks
      const blocks = html.split(/class="item product-block"/i);
      if (blocks.length === 1 && !html.includes('id="lblNoItem"')) throw new Error('Unknown product layout');
    
      // Skip the first chunk (header)
      for (let i = 1; i < blocks.length; i++) {
        const block = blocks[i];
      
        // Extract name from alt or title attributes within the block
        const nameMatch = block.match(/(?:alt|title)="([^"]{5,150})"/i);
        const name = nameMatch ? nameMatch[1].replace(/قیمت\s*/g, '').trim() : null;
      
        const priceText = block.match(/class="prd-price"[^>]*>\s*<span[^>]*>\s*([\d,۰-۹٬٠-٩]+)\s*<\/span>/i)?.[1];
      
        // Extract URL (href starting with /)
        const urlMatch = block.match(/href="(\/(?!\/)[^"]+~id~\d+)"/i);
        const urlPath = urlMatch ? urlMatch[1] : null;
      
        // Extract image (src containing emalls.ir/files or similar)
        const imgMatch = block.match(/src=["'](https?:\/\/[^"']+\.(?:jpg|png|webp|jpeg)[^"']*)["']/i);
        const img = imgMatch ? imgMatch[1] : "";

        if (name && priceText && urlPath) {
          const price = parsePrice(priceText, "TOMAN");
          if (price > 0) {
            results.push({
              store: "ایمالز", storeColor: "#F5A623",
              name, price, originalPrice: price, discount: 0,
              url: `https://emalls.ir${urlPath}`,
              image: img, rating: 0, reviewCount: 0, availability: true, condition: "new"
            });
          }
        }
        if (results.length >= 5) break;
      }
      return results;
    };
    const results = parsePage(await lookup(productName));
    const model = productName.match(/[a-z0-9]+(?:-[a-z0-9]+)*/gi)?.find(token =>
      token.length >= 4 && /[a-z]/i.test(token) && /\d/.test(token) && !/^\d+(gb|tb|mah|hz|mm)$/i.test(token));
    if (!results.length && model && model !== productName.trim()) {
      return parsePage(await lookup(model));
    }
    return results;
  } catch (e) {
    throw new Error(`ایمالز: ${e.message}`);
  }
}

// ==============================
// باسلام — API
// ==============================
async function searchBasalam(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  const query = encodeURIComponent(productName);
  const endpoints = [
    `https://search.basalam.com/ai-engine/api/v2.0/product/search?q=${query}&limit=6`,
    `https://basalam.com/api/v4.0/product/search?q=${query}&limit=6`
  ];

  for (const url of endpoints) {
    try {
      const response = await monitoredFetch(url, {
        logStore: "باسلام",
        headers: {
          "Accept": "application/json"
        }
      });
      if (!response.ok) continue;

      const data = await response.json();
      const items = data?.products || data?.data?.items || data?.items || data?.results || [];
      if (!Array.isArray(items) || items.length === 0) continue;

      return items.slice(0, 5).map(item => {
        // Basalam returns its numeric price in rial and usually omits the unit.
        const price = parsePrice(
          item.price || item.sell_price || 0,
          item.currency || item.currency_code,
          "IRR"
        );
        return {
          store: "باسلام", storeColor: "#8B5CF6",
          name: item.name || item.title || productName,
          price, originalPrice: price, discount: 0,
          url: (item.vendor && item.vendor.identifier && item.id) ? `https://basalam.com/${item.vendor.identifier}/product/${item.id}` : `https://basalam.com/s?q=${query}`,
          image: item.thumbnail || item.image || item.photo?.MEDIUM || item.photo?.SMALL || item.cover || "",
          rating: item.rate || item.rating?.score || 0, reviewCount: item.rate_count || item.rating?.count || 0, availability: true,
        };
      }).filter(p => p.price > 0);
    } catch (e) {
      console.warn("[باسلام] endpoint خطا:", e.message);
      continue;
    }
  }
  return [];
}

// ==============================
// دیوار — از طریق API پیکو و Divar MCP
// ==============================
async function searchDivar(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const url = `${PIQO_API_BASE_URL}/v1/divar/search?q=${encodeURIComponent(productName)}`;
    const response = await monitoredFetch(url, {
      logStore: "دیوار",
      timeout: 10000, // Backend pagination has an eight-second total budget.
      headers: {
        "Accept": "application/json",
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parsePiqoDivarResponse(await response.json());
  } catch (e) {
    console.warn("[دیوار] خطا:", e.message);
    return [];
  }
}

// ==============================
// شیپور — API
// ==============================
async function searchSheypoor(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const query = encodeURIComponent(productName);
    const url = `https://www.sheypoor.com/api/v10.0.0/search?q=${query}`;
    
    const response = await monitoredFetch(url, {
      logStore: "شیپور",
      credentials: "omit",
      headers: { "Accept": "application/json" }
    });
    
    if (!response.ok) return [];

    const data = await response.json();
    // data.data is an ARRAY (not object with .items)
    const items = Array.isArray(data?.data) ? data.data : (data?.data?.items || []);
    
    return items.map(item => {
      const attributes = item.attributes;
      if (!attributes) return null;
      
      const title = attributes.title;
      if (!title) return null;
      
      // قیمت در attributes.price است که آرایه‌ای از آبجکت‌هاست
      const priceArr = attributes.price || [];
      const priceObj = Array.isArray(priceArr) ? priceArr[0] : null;
      if (!priceObj) return null;
      
      const amountStr = String(priceObj.amount || "");
      if (amountStr.includes("توافقی") || amountStr.includes("معاوضه") || amountStr === "") return null;
      
      // Respect Sheypoor's explicit unit; numeric prices without a unit are rial.
      const price = parsePrice(amountStr, priceObj.currency || priceObj.unit, "IRR");
      if (price === 0) return null;
      
      // تصویر در attributes.images.thumbnails است
      const imgUrl = attributes.images?.thumbnails?.landscape || attributes.images?.thumbnails?.round || attributes.image || "";
      
      return {
        store: "شیپور", storeColor: "#0050FF",
        name: title,
        price, originalPrice: price, discount: 0,
        url: attributes.url || `https://www.sheypoor.com/search?q=${query}`,
        image: imgUrl,
        rating: 0, reviewCount: 0, availability: true, condition: "used",
      };
    }).filter(p => p !== null).slice(0, 5);
  } catch (e) {
    console.warn("[شیپور] خطا:", e.message);
    return [];
  }
}


// ==============================
// اسنپ شاپ (Snapp Shop)
// ==============================
async function searchSnappShop(productName) {
  // Strategy: open snappshop.ir in a background tab, inject fetch, close tab
  return new Promise((resolve) => {
    // First check if there's already an open snappshop tab
    chrome.tabs.query({ url: "*://*.snappshop.ir/*" }, (existingTabs) => {
      if (existingTabs && existingTabs.length > 0) {
        // Use existing tab
        sendToSnappBridge(existingTabs[0].id, productName, resolve, false);
      } else {
        // Open a new background tab to snappshop.ir
        chrome.tabs.create({ url: "https://snappshop.ir", active: false }, (newTab) => {
          if (chrome.runtime.lastError || !newTab) {
            resolve(searchSnappShopDirect(productName));
            return;
          }
          // Wait for the tab to fully load (snappshop needs to run JS challenge)
          const tabId = newTab.id;
          let loaded = false;
          
          const onUpdated = (updatedTabId, info) => {
            if (updatedTabId !== tabId) return;
            if (info.status === "complete" && !loaded) {
              loaded = true;
              chrome.tabs.onUpdated.removeListener(onUpdated);
              // Wait a bit for ArvanCloud challenge to resolve
              setTimeout(() => {
                sendToSnappBridge(tabId, productName, (results) => {
                  chrome.tabs.remove(tabId).catch(() => {});
                  resolve(results);
                }, true);
              }, 2000);
            }
          };
          
          chrome.tabs.onUpdated.addListener(onUpdated);
          
          // Timeout after 15s
          setTimeout(() => {
            if (!loaded) {
              chrome.tabs.onUpdated.removeListener(onUpdated);
              chrome.tabs.remove(tabId).catch(() => {});
              resolve(searchSnappShopDirect(productName));
            }
          }, 15000);
        });
      }
    });
  });
}

function sendToSnappBridge(tabId, productName, resolve, isNewTab) {
  const query = encodeURIComponent(productName);
  const apiUrl = `https://apix.snappshop.ir/search/v1?query=${query}&lat=35.6969675&lng=51.4080675`;
  const logContext = beginApiRequest({
    store: "اسنپ‌شاپ",
    url: apiUrl,
    method: "GET",
    operation: "bridge-search",
  });
  chrome.tabs.sendMessage(tabId, { type: "SNAPPSHOP_SEARCH", query: productName }, (response) => {
    if (chrome.runtime.lastError || !response) {
      failApiRequest(logContext, new Error(chrome.runtime.lastError?.message || "Bridge failed"));
      resolve(searchSnappShopDirect(productName));
      return;
    }
    if (response.error) {
      failApiRequest(logContext, new Error(response.error), {
        status: response.apiMeta?.status || 0,
        remoteDurationMs: response.apiMeta?.durationMs,
      });
      resolve([]);
      return;
    }
    const parsedItems = parseSnappShopItems(response.items, productName);
    completeApiRequest(logContext, {
      ok: true,
      status: response.apiMeta?.status || 200,
    }, {
      remoteDurationMs: response.apiMeta?.durationMs,
      resultCount: parsedItems.length,
    });
    resolve(parsedItems);
  });
}

async function searchSnappShopDirect(productName) {
  // Fallback: direct fetch (may get 403 from ArvanCloud on some requests)
  try {
    const query = encodeURIComponent(productName);
    const url = `https://apix.snappshop.ir/search/v1?query=${query}&lat=35.6969675&lng=51.4080675`;
    const response = await fetchWithTimeout(url, {
      logStore: "اسنپ‌شاپ",
      logOperation: "direct-search",
      credentials: "include",
      headers: { "Accept": "application/json", "Referer": "https://snappshop.ir/" }
    });
    if (!response.ok) { console.warn("[اسنپ‌شاپ] HTTP", response.status); return []; }
    const data = await response.json();
    const items = data?.data?.items || data?.data?.products || data?.products || [];
    return parseSnappShopItems(items, productName);
  } catch (e) {
    console.warn("[اسنپ‌شاپ]", e.message);
    return [];
  }
}

function parseSnappShopItems(items, productName) {
  if (!items || items.length === 0) return [];
  const query = encodeURIComponent(productName);
  return items.map(item => {
    let priceVal = 0;
    if (item.price && typeof item.price === 'object') {
      priceVal = item.price.discounted_price || item.price.price || 0;
    } else {
      priceVal = item.price || item.selling_price || item.discounted_price || 0;
    }
    const price = parsePrice(priceVal, item.currency || item.currency_code || item.price?.currency || "TOMAN");
    if (price === 0) return null;
    
    let imgUrl = "";
    if (item.images && item.images.length > 0) {
      imgUrl = item.images[0].url || item.images[0] || "";
    } else {
      imgUrl = item.image || item.image_url || item.thumbnail || "";
    }
    return {
      store: "اسنپ‌شاپ", storeColor: "#21D970",
      name: item.title || item.title_fa || productName,
      price, originalPrice: price, discount: 0,
      url: item.id ? `https://snappshop.ir/product/${item.id}` : `https://snappshop.ir/search?query=${query}`,
      image: imgUrl,
      rating: item.rating || 0, reviewCount: item.reviews_count || 0, availability: true,
    };
  }).filter(p => p !== null).slice(0, 5);
}



// ==============================
// کالائوما (Kalaoma)
// ==============================
async function searchKalaoma(productName, trace = null) {
  const monitoredFetch = trace && typeof diagnosticFetch === 'function' ? diagnosticFetch(fetchWithTimeout, trace) : fetchWithTimeout;
  try {
    const url = new URL('https://kalaoma.com/wp-json/wc/store/products');
    url.search = new URLSearchParams({
      search: productName.trim(),
      per_page: '10',
      _fields: 'name,prices,permalink,images,is_in_stock',
    });
    const response = await monitoredFetch(url.href, {
      timeout: 9000,
      logStore: "کالائوما",
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) return [];
    const items = await response.json();
    if (!Array.isArray(items)) return [];
    
    return items.map(item => {
      const priceStr = item.prices?.price || item.prices?.regular_price || "0";
      let price = parsePrice(priceStr, "TOMAN"); // Kalaoma usually returns minor units or exact string. Since it's IRT, parsePrice handles it.
      if (price === 0) return null;
      
      const imgUrl = item.images && item.images.length > 0 ? item.images[0].src : "";
      
      return {
        store: "کالائوما", storeColor: "#FBEE01",
        name: item.name,
        price, originalPrice: price, discount: 0,
        url: item.permalink || `https://kalaoma.com/?s=${encodeURIComponent(productName)}&post_type=product`,
        image: imgUrl,
        rating: 0, reviewCount: 0, availability: item.is_in_stock
      };
    }).filter(p => p !== null).slice(0, 5);
  } catch (e) {
    console.warn("[کالائوما] خطا:", e.message);
    return [];
  }
}

// ==============================
// روژا شاپ (Rojashop)
// ==============================
async function searchRojashop(productName) {
  try {
    const query = encodeURIComponent(productName);
    const url = `https://rojashop.com/search?q=${query}`;
    const response = await fetchWithTimeout(url, {
      logStore: "روژا",
      headers: { 
        "Accept": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      }
    });
    if (!response.ok) return [];
    const resData = await response.json();
    let html = resData?.data?.products || "";
    if (typeof html !== 'string') return [];
    
    const items = [];
    // Simple regex to extract product tiles from HTML
    const productRegex = /<div class="product-item[^>]*>.*?<a href="([^"]+)".*?<img[^>]*src="([^"]+)".*?<h3[^>]*>(.*?)<\/h3>.*?<span class="price">([^<]+)<\/span>/gs;
    
    let match;
    while ((match = productRegex.exec(html)) !== null && items.length < 5) {
       const [ , pUrl, pImg, pName, pPriceStr ] = match;
       let price = parsePrice(pPriceStr.replace(/,/g, ''), "TOMAN");
       if (price > 0) {
           items.push({
             store: "روژا", storeColor: "#FF0000",
             name: pName.trim().replace(/(<([^>]+)>)/gi, ""),
             price, originalPrice: price, discount: 0,
             url: pUrl,
             image: pImg,
             rating: 0, reviewCount: 0, availability: true
           });
       }
    }
    return items;
  } catch (e) {
    console.warn("[روژا] خطا:", e.message);
    return [];
  }
}

// Dynamically set popup for restricted pages where content scripts can't run
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' || changeInfo.url) {
    void invalidateTabPage(tabId, changeInfo.url || tab.url, changeInfo.status === 'loading').catch(() => {});
  }
  if (tab.url) {
    const isRestricted = tab.url.startsWith('chrome://') || 
                         tab.url.startsWith('edge://') || 
                         tab.url.startsWith('about:') || 
                         tab.url.startsWith('https://chrome.google.com/webstore') ||
                         tab.url.startsWith('https://chromewebstore.google.com');
                         
    if (isRestricted) {
      chrome.action.setPopup({ tabId: tabId, popup: "sidebar/sidebar.html?presentation=popup" });
    } else {
      chrome.action.setPopup({ tabId: tabId, popup: "" });
    }
  }
});

chrome.tabs.onActivated.addListener(activeInfo => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (tab && tab.url) {
      const isRestricted = tab.url.startsWith('chrome://') || 
                           tab.url.startsWith('edge://') || 
                           tab.url.startsWith('about:') || 
                           tab.url.startsWith('https://chrome.google.com/webstore') ||
                           tab.url.startsWith('https://chromewebstore.google.com');
      if (isRestricted) {
        chrome.action.setPopup({ tabId: tab.id, popup: "sidebar/sidebar.html?presentation=popup" });
      } else {
        chrome.action.setPopup({ tabId: tab.id, popup: "" });
      }
    }
  });
});
