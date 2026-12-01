const {chromium}=require(process.argv[2]);
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:420,height:800},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve('docs/PIQO_SURVEY_PREVIEW.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('#results-list .result-card').first().waitFor();
  await page.locator('#piqo-survey:not([hidden])').waitFor();
  const logo=await page.locator('.preview-brand-logo').evaluate(e=>({loaded:e.complete&&e.naturalWidth>0,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}));
  if(!logo.loaded)throw new Error('Brand asset failed to load');
  await page.screenshot({path:'docs/PIQO_SURVEY_BRAND_PREVIEW.png',fullPage:true});
  await page.setViewportSize({width:380,height:800});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  if(overflow)throw new Error('Preview overflows at 380px');
  if(errors.length)throw new Error(errors.join('\n'));
  console.log(JSON.stringify({logo,overflow,errors}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
