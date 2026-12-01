const {chromium}=require(process.argv[2]);
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{const browser=await chromium.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});try{const page=await browser.newPage({viewport:{width:336,height:271}});await page.goto(pathToFileURL(path.resolve('docs/piqo-ring-logo/piqo-ring-logo.svg')).href);await page.screenshot({path:'docs/piqo-ring-logo/piqo-ring-logo-preview.png'});}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
