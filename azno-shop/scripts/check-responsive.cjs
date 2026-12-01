const assert=require('node:assert/strict');const p=require('puppeteer-core');const fs=require('node:fs');const path=require('node:path');
const out=path.resolve(__dirname,'../qa');fs.mkdirSync(out,{recursive:true});
const baseURL=process.env.SHOP_PREVIEW_URL||'http://127.0.0.1:5174';
(async()=>{const browser=await p.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-proxy-server']});try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().startsWith(baseURL+'/assets/')&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
 const report=[];
 for(const width of [1920,1280,768,390,320]){
  await page.setViewport({width,height:945,deviceScaleFactor:1});await page.goto(baseURL,{waitUntil:'networkidle0'});await page.evaluate(()=>document.fonts.ready);
  await page.click('[aria-label="Go to slide 2"]');
  const prompt=await page.$('[aria-label="Dismiss app download prompt"]');if(prompt)await prompt.click();
  // Load every image before checking its slot and intrinsic dimensions.
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{})}))});
  const metrics=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,font:getComputedStyle(document.querySelector('.hero h1')).fontFamily,fontLoaded:document.fonts.check('800 64px "GT Standard Web"'),broken:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src),hero:document.querySelector('.hero').getBoundingClientRect().toJSON(),categoryColumns:getComputedStyle(document.querySelector('.category-grid')).gridTemplateColumns,footerFont:getComputedStyle(document.querySelector('.footer-links a')).fontSize}));
  assert.equal(metrics.scrollWidth,width,'Horizontal page overflow at '+width);assert.equal(metrics.broken.length,0,'Broken image at '+width);assert(metrics.fontLoaded);report.push(metrics);
  await page.screenshot({path:path.join(out,'updated-'+width+'.png'),fullPage:true});await page.screenshot({path:path.join(out,'updated-'+width+'-top.png')});
  const tabGeometry=await page.evaluate(()=>{const parent=document.querySelector('.product-tabs').getBoundingClientRect(),selected=document.querySelector('[aria-selected=true]').getBoundingClientRect();return {center:selected.x+selected.width/2,target:parent.x+parent.width/2}});assert(Math.abs(tabGeometry.center-tabGeometry.target)<3,'Active category not centered at '+width);
  const productsBox=await page.$eval('#products',e=>({y:e.getBoundingClientRect().top+scrollY,height:e.getBoundingClientRect().height}));await page.screenshot({path:path.join(out,'updated-'+width+'-products.png'),clip:{x:0,y:Math.floor(productsBox.y),width,height:Math.ceil(productsBox.height)}});
 }
 await page.setViewport({width:1280,height:900});await page.goto(baseURL,{waitUntil:'networkidle0'});await page.click('[aria-label="Go to slide 2"]');
 await page.focus('[aria-label="Search products and stores"]');await page.waitForSelector('#search-suggestions');assert.equal(await page.$$eval('#search-suggestions [role=option]',e=>e.length),5);
 await page.locator('[aria-label="Search products and stores"]').fill('boot');await page.keyboard.press('Enter');await page.waitForSelector('.search-results');assert(await page.$('.results-grid .product-card'));
 await page.click('.results-grid .product-card-image>button');await page.waitForSelector('dialog[open]');assert.match(await page.$eval('.product-price',e=>e.textContent),/401/);await page.click('dialog .primary-button');await page.click('.close-button');
 await page.click('[aria-label="View Cart"]');await page.waitForSelector('.cart-item');assert.match(await page.$eval('.cart-product',e=>e.textContent),/401/);await page.click('.quantity-control button:last-child');assert.equal(await page.$eval('[aria-label="Quantity"]',e=>e.textContent),'2');await page.click('.close-button');
 await page.reload({waitUntil:'networkidle0'});await page.click('[aria-label="View Cart"]');await page.waitForSelector('.cart-item');assert.equal(await page.$eval('[aria-label="Quantity"]',e=>e.textContent),'2');await page.click('.close-button');
 await page.click('#trending .save-button');await page.click('[aria-label="View saved items"]');await page.waitForSelector('.cart-item');await page.click('.close-button');
 await page.click('[role="tab"]#category-tab-8');await page.waitForFunction(()=>document.querySelector('#category-products').textContent.includes(''));assert.equal(await page.$eval('[role="tab"][aria-selected="true"]',e=>e.textContent),'Home');assert(await page.$$eval('#category-products .product-card',e=>e.length)>0);
 const before=await page.$eval('#trending .carousel-track',e=>e.scrollLeft);await page.click('[aria-label="Next trending stores"]');await new Promise(r=>setTimeout(r,500));assert((await page.$eval('#trending .carousel-track',e=>e.scrollLeft))>before);await page.click('[aria-label="Previous trending stores"]');await new Promise(r=>setTimeout(r,500));assert((await page.$eval('#trending .carousel-track',e=>e.scrollLeft))<2);
 for(let i=1;i<=3;i++){await page.click(`[aria-label="Go to slide ${i}"]`);assert(await page.$eval('.hero h1',e=>Boolean(e.textContent)));}await page.click('[aria-label="Go to slide 2"]');
 await page.evaluate(()=>scrollTo(0,1600));assert((await page.$eval('.search-header',e=>e.getBoundingClientRect().top))<100);
 assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync(path.join(out,'responsive-report.json'),JSON.stringify({metrics:report,errors,checks:['fonts','all images','responsive widths','search suggestions','search result price','cart quantities','reload persistence','saved items','category tab','carousel next/previous','all hero slides','sticky search']},null,2));console.log(JSON.stringify({widths:report.map(x=>x.width),checks:13,errors},null,2));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
