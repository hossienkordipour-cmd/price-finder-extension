import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import puppeteer from 'puppeteer-core';

const content = process.argv.includes('--baseline') ? execFileSync('git',['show','HEAD:content/content.js'],{encoding:'utf8'}) : await readFile(new URL('../content/content.js',import.meta.url),'utf8');
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'),headless:true});
const fixture = `<!doctype html><meta charset="utf-8"><h1 data-testid="pdp-title">هدفون Anker R50i A3949</h1>
<section><span data-testid="price-final">۴۰۵,۹۰۰</span><dds-icon name="value-toman"></dds-icon><p>بیمه</p></section>
<article id="selected-offer"><span class="line-through" data-testid="price-no-discount">۴,۵۴۵,۲۰۰</span>
<div><span data-testid="price-final"><div>۳,۰۰۳,۱۰۰</div></span><dds-icon name="value-toman"></dds-icon></div>
<div><button data-testid="add-to-cart" data-cro-id="pdp-add-to-cart" data-add-to-cart-variant-id="selected">افزودن به سبد خرید</button></div></article>
<article><span data-testid="price-final">۲,۸۵۹,۰۰۰</span><dds-icon name="value-toman"></dds-icon><button data-testid="add-to-cart">افزودن به سبد خرید</button></article>
<p>قسط ماهانه <span>۵۰,۰۰۰ تومان</span></p>`;

try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request',request=>request.isNavigationRequest()?request.respond({status:200,contentType:'text/html',body:fixture}):request.abort());
  await page.goto('https://www.digikala.com/product/dkp-11801878/');
  await page.evaluate(()=>{
    window.detected=[];
    window.chrome={runtime:{sendMessage(message){window.detected.push(message);},getManifest(){return {name:'PIQO DEV'};},getURL(){return 'about:blank';},onMessage:{addListener(){}}},storage:{local:{get(_key,callback){callback({});},set(){}}}};
  });
  await page.addScriptTag({content});
  await page.waitForFunction(()=>window.detected.some(m=>m.type==='PRODUCT_DETECTED'));
  assert.equal(await page.evaluate(()=>window.detected.at(-1).product.price),3_003_100,'read current selling price with toman icon, not insurance, installments or another seller');
  await page.evaluate(()=>{document.querySelector('#selected-offer [data-testid="price-final"]').textContent='۲,۹۲۷,۱۰۰';});
  await page.waitForFunction(()=>window.detected.at(-1).product.price===2_927_100,{timeout:3000});
  console.log('PASS: same-URL selection price updates');
  await page.evaluate(()=>{document.querySelector('#selected-offer [data-testid="price-final"]').remove();});
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: unknown selected price remains unknown despite other prices');
  await page.evaluate(()=>{
    const price=document.createElement('span'); price.dataset.testid='price-final'; price.textContent='۳۰,۰۳۱,۰۰۰';
    const container=document.createElement('div'); container.append(price); container.append(document.createTextNode('ریال'));
    document.querySelector('#selected-offer').prepend(container);
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===3_003_100,{timeout:3000});
  console.log('PASS: explicit rial converted once');
  await page.evaluate(()=>{document.querySelector('[data-cro-id="pdp-add-to-cart"]').disabled=true;});
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: unavailable offer cannot use another seller price');

  await page.evaluate(()=>{
    const offer=document.querySelector('#selected-offer');
    offer.innerHTML=`<div><dds-price-group>
      <dds-price slot="original-price" unit="toman" variant="original">۹,۰۰۰,۰۰۰</dds-price>
      <dds-price slot="price" unit="toman" variant="price">۸,۱۰۰,۰۰۰</dds-price>
    </dds-price-group><div><button data-testid="add-to-cart" data-cro-id="pdp-add-to-cart" data-add-to-cart-variant-id="dds-selected">خرید</button></div></div>
    <section>ارسال <dds-price slot="price" unit="toman" variant="price">۲۷۰,۰۰۰</dds-price></section>`;
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===8_100_000,{timeout:3000});
  assert.equal(await page.evaluate(()=>window.detected.at(-1).product.variantId),'dds-selected');
  console.log('PASS: DDS selected price excludes shipping, original and unrelated prices');
  await page.evaluate(()=>{
    const price=document.querySelector('#selected-offer dds-price[slot="price"]');
    price.setAttribute('unit','rial'); price.textContent='۸۰,۰۰۰,۰۰۰';
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===8_000_000,{timeout:3000});
  await page.evaluate(()=>{document.querySelector('#selected-offer [data-cro-id="pdp-add-to-cart"]').disabled=true;});
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: DDS rial conversion and unavailable selected offer');

  await page.evaluate(()=>{
    const button=document.querySelector('#selected-offer [data-cro-id="pdp-add-to-cart"]');
    button.disabled=false;
    button.setAttribute('data-add-to-cart-variant-id','new-color');
    const price=document.querySelector('#selected-offer dds-price[slot="price"]');
    price.setAttribute('unit','toman'); price.textContent='۲,۷۵۰,۰۰۰';
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===2_750_000 && window.detected.at(-1).product.variantId==='new-color',{timeout:3000});
  console.log('PASS: DDS variant change refreshes price and variant on same URL');
  await page.evaluate(()=>document.querySelector('#selected-offer dds-price[slot="price"]').remove());
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: missing DDS selling price cannot become shipping price');

  // Captured mobile structure from the iPhone 17 buy bar (dkp-20127115).
  await page.setViewport({width:390,height:844});
  await page.evaluate(()=>{
    document.querySelector('#selected-offer').innerHTML=`<div class="w-full flex justify-between gap-3">
      <div><button data-cro-id="pdp-add-to-cart" data-testid="add-to-cart" data-add-to-cart-variant-id="74448669">افزودن به سبد خرید</button></div>
      <div><div class="line-through">۳۶۹,۹۹۹,۰۰۰</div><div class="text-h3-bold-compact"><div class="relative"><div class="flex items-center gap-1">
        <div data-theme-animation="price-container">۳۶۲,۹۹۹,۰۰۰</div><span><dds-icon name="value-toman"></dds-icon></span>
      </div></div></div></div></div>`;
    const insurance=document.createElement('aside');insurance.id='mobile-insurance';
    insurance.innerHTML='<div data-theme-animation="price-container">۶,۱۰۵,۰۰۰</div><dds-icon name="value-toman"></dds-icon><p>بیمه</p>';
    document.body.prepend(insurance);
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===362_999_000&&window.detected.at(-1).product.variantId==='74448669',{timeout:3000});
  console.log('PASS: real mobile price-container reads the selected offer, not insurance or crossed-out price');
  await page.evaluate(()=>{
    document.querySelector('#selected-offer [data-theme-animation="price-container"]').textContent='۳۶۰,۰۰۰,۰۰۰';
    document.querySelector('#selected-offer button').setAttribute('data-add-to-cart-variant-id','mobile-new-color');
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===360_000_000&&window.detected.at(-1).product.variantId==='mobile-new-color',{timeout:3000});
  await page.evaluate(()=>document.querySelector('#selected-offer [data-theme-animation="price-container"]').textContent='');
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: mobile variant updates and an empty price never uses insurance or another seller');
  await page.evaluate(()=>{
    document.querySelector('#selected-offer [data-theme-animation="price-container"]').textContent='۳۶۰,۰۰۰,۰۰۰';
    document.querySelector('#selected-offer button').disabled=true;
  });
  await page.waitForFunction(()=>window.detected.at(-1).product.price===null,{timeout:3000});
  console.log('PASS: unavailable mobile offer stays unknown');

  await page.evaluate(() => {
    document.querySelector('#selected-offer').innerHTML = `<section>
      <dds-price-group>
        <dds-price slot="original-price" unit="toman" variant="original">۲,۷۸۰,۰۰۰</dds-price>
        <dds-price slot="price" unit="toman" variant="price">۲,۶۴۱,۰۰۰</dds-price>
      </dds-price-group>
      <p>ویژه اعضای پلاس</p><div><button>عضویت در پلاس</button></div>
    </section>`;
  });
  await page.waitForFunction(() => window.detected.at(-1).product.plusPrice === 2_641_000, {timeout: 3000});
  assert.equal(await page.evaluate(() => window.detected.at(-1).product.price), null);
  await page.evaluate(() => document.querySelector('#selected-offer dds-price[slot="price"]').textContent = '۲,۶۰۰,۰۰۰');
  await page.waitForFunction(() => window.detected.at(-1).product.plusPrice === 2_600_000, {timeout: 3000});
  await page.evaluate(() => document.querySelector('#selected-offer dds-price[slot="price"]').remove());
  await page.waitForFunction(() => window.detected.at(-1).product.plusPrice === null, {timeout: 3000});
  console.log('PASS: selected Plus-only price refreshes without borrowing original or other prices');

  const panel=await browser.newPage();
  const panelHtml=await readFile(new URL('../sidebar/sidebar.html',import.meta.url),'utf8');
  const panelScript=await readFile(new URL('../sidebar/sidebar.js',import.meta.url),'utf8');
  await panel.setRequestInterception(true);
  panel.on('request',request=>request.abort());
  await panel.setContent(panelHtml.replace(/<script[\s\S]*?<\/script>/g,''));
  await panel.evaluate(()=>{
    window.chrome={runtime:{onMessage:{addListener(listener){window.onPiqoMessage=listener;}},sendMessage(message,callback){
      if(message.type==='GET_TAB_STATE')callback({tabId:1,state:{requestId:1,currentProduct:{name:'R50i',store:'دیجی‌کالا',price:null},searchResults:[]}});
    }}};
  });
  await panel.addScriptTag({content:panelScript});
  assert.equal(await panel.$('#current-product .card-price'), null);
  assert.equal(await panel.$eval('#current-product .card-title',el=>el.textContent),'R50i');
  await panel.evaluate(()=>window.onPiqoMessage({type:'PRODUCT_METADATA_UPDATED',tabId:1,requestId:1,product:{name:'R50i',store:'دیجی‌کالا',price:3003100}}));
  assert.ok((await panel.$eval('#current-product',el=>el.textContent)).includes((3003100).toLocaleString('fa-IR')));
  await panel.evaluate(() => window.onPiqoMessage({type:'PRODUCT_METADATA_UPDATED', tabId:1, requestId:1,
    product:{name:'GS7', source:'digikala', store:'دیجی‌کالا', price:null, plusPrice:2_641_000}}));
  const plusCard = await panel.$eval('#current-product .card-price', element => element.textContent);
  assert.equal(plusCard, `${(2_641_000).toLocaleString('fa-IR')}تومان`);
  await panel.evaluate(() => window.onPiqoMessage({type:'PRODUCT_METADATA_UPDATED', tabId:1, requestId:1,
    product:{name:'GS7', source:'digikala', store:'دیجی‌کالا', price:2_780_000, plusPrice:2_641_000}}));
  const regularCard = await panel.$eval('#current-product .card-price', element => element.textContent);
  assert.ok(regularCard.includes((2_780_000).toLocaleString('fa-IR')));
  assert.ok(!regularCard.includes('اعضای پلاس'));
  await panel.evaluate(()=>window.onPiqoMessage({type:'PRODUCT_METADATA_UPDATED',tabId:1,requestId:1,product:{name:'R50i',store:'دیجی‌کالا',price:null}}));
  assert.equal(await panel.$('#current-product .card-price'), null);
  assert.equal(await panel.$eval('#current-product .card-title',el=>el.textContent),'R50i');
  console.log('PASS: panel shows the updated price and hides only the price row when unavailable');
} finally { await browser.close(); }
