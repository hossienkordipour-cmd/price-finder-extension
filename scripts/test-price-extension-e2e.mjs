// Installed extension → real service worker → sidebar iframe → HTTP report.
// node scripts/test-price-extension-e2e.mjs [--live] [--mobile] [--production-monitoring]
// Optional --product-url=https://www.digikala.com/product/dkp-ID/ --initial-only
// --archive=path/to/release.zip tests the exact packaged code against offline fixtures.
// --live uses the public M171 page; the default uses a controlled merchant fixture.
// Monitoring is local by default. Explicit --production-monitoring requires --live;
// it sends only ordinary observations of the real public product to production.
import assert from 'node:assert/strict';
import {cp, mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import http from 'node:http';
import puppeteer from 'puppeteer-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const productionMonitoring=process.argv.includes('--production-monitoring');
const archive=process.argv.find(arg=>arg.startsWith('--archive='))?.slice('--archive='.length);
if(productionMonitoring && !process.argv.includes('--live')) throw new Error('Production monitoring requires a real --live product; fixtures are local only.');
const archiveFixture = archive && !productionMonitoring;
if(archiveFixture && process.argv.includes('--live')) throw new Error('Live archive tests require explicit --production-monitoring.');
const productUrl=process.argv.find(arg=>arg.startsWith('--product-url='))?.slice('--product-url='.length) || 'https://www.digikala.com/product/dkp-141244/';
if(!/^https:\/\/www\.digikala\.com\/product\/dkp-\d+\/$/.test(productUrl)) throw new Error('Use a public Digikala product URL without credentials or tracking.');
const initialOnly=process.argv.includes('--initial-only');
const scratch = await mkdtemp(path.join(tmpdir(), 'piqo-price-e2e-'));
const extension = path.join(scratch, 'extension');
await mkdir(extension);
if(archive) {
  const archivePath=path.resolve(archive);
  const files=execFileSync('tar',['-tf',archivePath],{encoding:'utf8'}).trim().split(/\r?\n/);
  assert.ok(files.includes('manifest.json'),'Archive contains a root manifest');
  for(const name of files) assert.ok(!name.includes('\\') && !name.includes(':') && !name.startsWith('/') && !name.split('/').includes('..'));
  execFileSync('tar',['-xf',archivePath,'-C',extension]);
} else {
  for (const name of ['manifest.json','background.js','filters.js','price-utils.js','digikala-offer.js','merchant-price.js','tab-state.js','api-logger.js','diagnostics.js','missing-price.js','price-observations.js','result-reports.js','request-diagnostics.js','survey.js','usage.js','search-cache.js','piqo-api-client.js','content','sidebar','icons']) {
    await cp(path.join(root, name), path.join(extension, name), {recursive:true});
  }
}
const observations = [];
const analytics = [];
const monitor = http.createServer(async (req, res) => {
  let body=''; for await (const chunk of req) body+=chunk;
  const data = body ? JSON.parse(body) : {};
  if(req.url==='/v1/price-observations') observations.push(...(data.observations || []));
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({accepted_ids:(data.observations || []).map(row=>row.observation_id)}));
});
await new Promise(resolve=>monitor.listen(0,'127.0.0.1',resolve));
const endpoint = `http://127.0.0.1:${monitor.address().port}`;
const clientPath=path.join(extension,'piqo-api-client.js');
if(!archive && !productionMonitoring) await writeFile(clientPath,(await readFile(clientPath,'utf8')).replace('export const PIQO_MONITORING_BASE_URL = "https://api.piqoo.ir";',`export const PIQO_MONITORING_BASE_URL = "${endpoint}";`));
const manifestPath=path.join(extension,'manifest.json');
const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
if(!archive) {
  manifest.name='PIQO isolated price test';
  manifest.version_name=manifest.version+'-dev';
  manifest.host_permissions.push(endpoint+'/*');
  await writeFile(manifestPath,JSON.stringify(manifest));
}

let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless:true,pipe:true,protocolTimeout:20000,enableExtensions:true,
    args:['--enable-unsafe-extension-debugging',...(archiveFixture?['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']:[])],
    userDataDir:path.join(scratch,'profile')});
  const extensionId=await browser.installExtension(extension);
  console.log('PASS: extension installed in a disposable Chrome profile', extensionId);
  if(archiveFixture) {
    const worker=await browser.waitForTarget(target=>target.type()==='service_worker' && target.url().startsWith(`chrome-extension://${extensionId}/`));
    await browser.waitForTarget(target=>target.type()==='page' && target.url()==='https://piqoo.ir/install-extension', {timeout:15000});
    const session=await worker.createCDPSession();
    await session.send('Fetch.enable');
    session.on('Fetch.requestPaused', async ({requestId,request})=>{
      try {
        const url=new URL(request.url);
        let response;
        if(url.origin==='https://api.piqoo.ir' && url.pathname==='/v1/price-observations') {
          const data=JSON.parse(request.postData);
          observations.push(...data.observations);
          response={accepted_ids:data.observations.map(row=>row.observation_id)};
        } else if(url.origin==='https://api.piqoo.ir' && url.pathname==='/v1/product-analytics/events') {
          const data=JSON.parse(request.postData);
          analytics.push(...data.events);
          response={accepted_ids:data.events.map(row=>row.event_id)};
        } else if(url.origin==='https://api.piqoo.ir' && url.pathname==='/v1/search') {
          response={results:[{name:'ماوس بی سیم لاجیتک مدل M171',price:2500000,store:'فروشگاه آزمایشی',url:'https://fixture.invalid/m171'}]};
        } else {
          await session.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});
          return;
        }
        const body=Buffer.from(JSON.stringify(response)).toString('base64');
        await session.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body});
      }catch(error){console.error('ARCHIVE FIXTURE ERROR:',error.message);}
    });
  }
  if(productionMonitoring) {
    const workerTarget=await browser.waitForTarget(target=>target.type()==='service_worker' && target.url().startsWith(`chrome-extension://${extensionId}/`));
    const network=await workerTarget.createCDPSession();
    const pending=new Map();
    await network.send('Network.enable');
    network.on('Network.responseReceived', ({response}) => {
      if (response.url === 'https://api.piqoo.ir/v1/diagnostics/events') console.log('PRODUCTION: diagnostics response', response.status);
    });
    network.on('Network.requestWillBeSent',event=>{
      if(event.request.url==='https://api.piqoo.ir/v1/price-observations' && event.request.method==='POST') {
        pending.set(event.requestId,{payload:event.request.postData});
      }
    });
    network.on('Network.responseReceived',event=>{const row=pending.get(event.requestId);if(row)row.status=event.response.status;});
    network.on('Network.loadingFinished',async event=>{
      const row=pending.get(event.requestId);if(!row)return;
      try {
        const response=await network.send('Network.getResponseBody',{requestId:event.requestId});
        const body=JSON.parse(response.base64Encoded?Buffer.from(response.body,'base64').toString():response.body);
        console.log('PRODUCTION: price observation response',row.status,JSON.stringify(body));
        assert.equal(row.status,200,'production observation endpoint accepts the request');
        const payload=row.payload || (await network.send('Network.getRequestPostData',{requestId:event.requestId})).postData;
        const accepted=new Set(body.accepted_ids || []);
        observations.push(...JSON.parse(payload).observations.filter(item=>accepted.has(item.observation_id)));
      } catch(error) {console.error('PRODUCTION REPORT ERROR:',error.message);}
    });
  }
  const page=await browser.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>console.log('PAGE ERROR:',error.message));
  page.on('console',message=>{if(message.type()==='error')console.log('PAGE CONSOLE:',message.text());});
  console.log('STEP: opened test tab');
  await page.setViewport(process.argv.includes('--mobile') ? {width:390,height:844,isMobile:true,hasTouch:true} : {width:1440,height:1000});
  await page.bringToFront();
  if(process.argv.includes('--live')) {
    console.log('LIVE: product URL',productUrl);
    await page.goto(productUrl,{waitUntil:'domcontentloaded',timeout:45000});
  } else {
    const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PIQO price test</title>
      <h1 data-testid="pdp-title">ماوس بی سیم لاجیتک مدل M171</h1>
      <article id="selected-offer"><span data-testid="price-final">۲,۶۶۵,۰۰۰</span><dds-icon name="value-toman"></dds-icon>
      <button data-testid="add-to-cart" data-cro-id="pdp-add-to-cart" data-add-to-cart-variant-id="test-black">افزودن به سبد خرید</button></article>
      <article>فروشنده دیگر <span data-testid="price-final">۲,۵۵۰,۰۰۰</span><dds-icon name="value-toman"></dds-icon><button data-testid="add-to-cart">خرید</button></article>`;
    await page.setRequestInterception(true);
    page.on('request',req=>req.isNavigationRequest() && req.frame()===page.mainFrame()
      ?req.respond({status:200,contentType:'text/html',body:fixture}) :req.continue());
    await page.goto('https://www.digikala.com/product/dkp-141244/',{waitUntil:'domcontentloaded',timeout:20000});
  }
  console.log('STEP: product page loaded');
  await page.bringToFront();
  await page.waitForFunction(()=>document.visibilityState==='visible');
  await page.waitForSelector('#piqo-main-btn',{timeout:30000});
  console.log('STEP: widget located');
  await page.evaluate(()=>document.querySelector('#piqo-main-btn').click());
  console.log('STEP: clicked PIQO');
  await page.waitForSelector('#piqo-popup-iframe',{visible:true});
  const panel=await (await page.$('#piqo-popup-iframe')).contentFrame();
  console.log('STEP: located extension iframe');
  await panel.waitForSelector('#current-product .card-title',{timeout:20000});
  if(archive && process.argv.includes('--mobile')) {
    await page.waitForFunction(()=>{
      const bounds=document.querySelector('#piqo-popup-iframe')?.getBoundingClientRect();
      const viewport=window.visualViewport.width;
      const visibleBottom=window.visualViewport.offsetTop+window.visualViewport.height;
      return bounds && Math.abs(bounds.width-viewport)<2 &&
        Math.abs(bounds.bottom-visibleBottom)<2 && bounds.top>0;
    },{timeout:10000});
    console.log('PASS: packaged extension opens as a mobile bottom sheet');
  }
  const panelPrice=()=>panel.$eval('#current-product .card-price',el=>el.innerText);
  if(process.argv.includes('--live')) {
    console.log('LIVE: panel',await panel.$eval('#current-product',el=>el.innerText));
    console.log('LIVE: primary offer',await page.$eval('[data-cro-id="pdp-add-to-cart"]',el=>el.closest('article')?.innerText || el.parentElement.parentElement.innerText));
  } else {
    assert.match(await panelPrice(),/۲[٬,]۶۶۵[٬,]۰۰۰/);
    console.log('PASS: real content script → background → iframe shows selected offer price');
  }
  const deadline=Date.now()+35000;
  while(observations.length===0 && Date.now()<deadline) await new Promise(r=>setTimeout(r,250));
  if (!observations.length) {
    console.log('Missing observation context:', await panel.evaluate(async () => ({
      visible: document.visibilityState,
      tab: currentTabId,
      probe: await chrome.runtime.sendMessage({type:'PRICE_PROBE', tabId:currentTabId})
    })));
  }
  assert.equal(observations[0]?.outcome,'success',JSON.stringify(observations));
  console.log('PASS: open visible panel sends a valid price observation',JSON.stringify(observations[0]));
  if(archiveFixture) {
    const waitForEvent = async name => {
      const deadline=Date.now()+15000;
      while(!analytics.some(event=>event.event_name===name) && Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,200));
      const event=analytics.find(item=>item.event_name===name);
      assert.ok(event,'Missing '+name+' event from archive');
      return event;
    };
    const viewed=await waitForEvent('results_viewed');
    const card=await panel.waitForSelector('#results-list a.result-card',{visible:true});
    assert.match(await card.evaluate(el=>el.innerText),/۲٬۵۰۰٬۰۰۰/);
    await card.click();
    const clicked=await waitForEvent('offer_clicked');
    assert.equal(clicked.search_id,viewed.search_id);
    assert.equal(clicked.rank,1);
    await page.bringToFront();
    console.log('PASS: packaged extension displays a fixture offer and sends linked impression and click events');
  }
  if(process.argv.includes('--live') && !initialOnly) {
    const originalVariant=await panel.evaluate(()=>currentProduct.variantId);
    const selected=await page.evaluate(()=>{
      const options=[...document.querySelectorAll('span,button,div')].filter(el=>el.textContent.trim()==='خاکستری' && ![...el.children].some(child=>child.textContent.trim()==='خاکستری'));
      const color=options.find(el=>el.getClientRects().length) || options[0];
      if(!color)return false;
      color.parentElement.click();return true;
    });
    assert.ok(selected,'real gray color selector exists');
    await panel.waitForFunction(previous=>currentProduct?.variantId && currentProduct.variantId!==previous,{timeout:20000},originalVariant);
    await panel.waitForFunction(()=>currentProduct?.price>0 && document.querySelector('#current-product .card-price'),{timeout:15000});
    const updated=await panel.evaluate(()=>({variant:currentProduct.variantId,price:currentProduct.price,shown:document.querySelector('#current-product .card-price').innerText}));
    const selectedVariant=await page.$$eval('[data-cro-id="pdp-add-to-cart"]',els=>els.find(el=>el.getClientRects().length)?.getAttribute('data-add-to-cart-variant-id'));
    assert.equal(updated.variant,selectedVariant,'panel variant is the selected cart variant');
    const digits=s=>Number(s.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d]/g,''));
    const shownPagePrices=await page.$$eval('[data-testid="price-final"],dds-price[slot="price"][variant="price"],[data-theme-animation="price-container"]',els=>els.filter(el=>el.getClientRects().length).map(el=>el.textContent));
    assert.ok(shownPagePrices.some(price=>digits(price)===updated.price),'updated card price appears on the real page');
    assert.equal(digits(updated.shown),updated.price);
    console.log('PASS: real gray variant changes the open panel and matches the page',JSON.stringify(updated));
    if(productionMonitoring) {
      const deadline=Date.now()+35000;
      while(observations.length<2 && Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,250));
      assert.equal(observations.length,2,'both initial and changed variants are accepted in production');
      assert.ok(observations.every(row=>row.outcome==='success'));
      console.log('PASS: production accepted both real variant observations',JSON.stringify(observations));
    }
    if(process.argv.includes('--mobile')) {
      const layout=await page.$eval('#piqo-popup-iframe',el=>({width:el.getBoundingClientRect().width,bottom:el.getBoundingClientRect().bottom,viewport:window.innerWidth,top:el.getBoundingClientRect().top}));
      assert.ok(Math.abs(layout.width-layout.viewport)<2 && layout.top>0,'mobile panel is a full-width bottom sheet');
      console.log('PASS: mobile bottom-sheet layout',JSON.stringify(layout));
    }
  }
  if(!process.argv.includes('--live')) {
    await page.evaluate(()=>{document.querySelector('#selected-offer [data-testid="price-final"]').textContent='۲,۷۵۰,۰۰۰';document.querySelector('#selected-offer button').dataset.addToCartVariantId='test-gray';});
    await panel.waitForFunction(()=>document.querySelector('#current-product .card-price')?.innerText.includes('۲٬۷۵۰٬۰۰۰'),{timeout:10000});
    console.log('PASS: same-URL variant change updates the open panel');
    await page.evaluate(()=>document.querySelector('#selected-offer [data-testid="price-final"]').remove());
    await panel.waitForFunction(()=>!document.querySelector('#current-product .card-price'),{timeout:10000});
    assert.ok(await panel.$('#current-product .card-title'));
    console.log('PASS: missing primary price hides price row and keeps product; other seller price is not borrowed');
    await page.evaluate(()=>{
      const price=document.createElement('span');price.dataset.testid='price-final';price.textContent='۲,۷۵۰,۰۰۰';
      document.querySelector('#selected-offer').prepend(price);
    });
    await panel.waitForFunction(()=>Boolean(document.querySelector('#current-product .card-price')));
    await page.evaluate(()=>{document.querySelector('#selected-offer button').disabled=true;});
    await panel.waitForFunction(()=>!document.querySelector('#current-product .card-price'));
    console.log('PASS: an unavailable selected offer hides its price despite other seller prices');
  }
  if(archiveFixture) {
    await panel.locator('::-p-aria([name="راهنما و سابقه"][role="button"])').click();
    const supportLink = await panel.waitForSelector('::-p-aria([name="ارتباط با پشتیبانی"][role="link"])', {visible: true});
    assert.equal(await supportLink.evaluate(link => link.getAttribute('href')), 'mailto:hossienkordipour@gmail.com');
    console.log('PASS: packaged support link points to the support mailbox');
  }
  await page.screenshot({path:path.join(scratch,'panel.png')});
  console.log('Evidence:',path.join(scratch,'panel.png'));
} catch(error) {
  console.error('FAIL:',error);
  process.exitCode=1;
} finally {
  await browser?.close();
  monitor.closeAllConnections();
  await new Promise(resolve=>monitor.close(resolve));
}
