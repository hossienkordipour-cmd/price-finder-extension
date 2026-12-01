const puppeteer = require('puppeteer-core');
const fs = require('node:fs');
const path = require('node:path');
const dir=path.resolve(__dirname,'../qa');fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-gpu','--no-proxy-server']});
 try {
 const page=await browser.newPage();const fonts=new Set();const errors=[];
 page.on('response',r=>{if(/woff|\.ttf/.test(r.url()))fonts.add(r.url())});page.on('pageerror',e=>errors.push(e.message));
 for(const [name,width,height] of [['desktop',1920,945],['mobile',390,844]]){
 await page.setViewport({width,height,deviceScaleFactor:1});await page.goto('https://shop.com/',{waitUntil:'domcontentloaded',timeout:60000});await new Promise(r=>setTimeout(r,8000));
 for(let i=0;i<8;i++){await page.evaluate(()=>scrollBy(0,700));await new Promise(r=>setTimeout(r,500));}await page.evaluate(()=>scrollTo(0,0));await new Promise(r=>setTimeout(r,1000));
 await page.screenshot({path:path.join(dir,'live-'+name+'.png'),fullPage:true});await page.screenshot({path:path.join(dir,'live-'+name+'-top.png')});
 const data=await page.evaluate(()=>({url:location.href,title:document.title,text:document.body.innerText,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,fonts:[...document.fonts].map(f=>({family:f.family,weight:f.weight,status:f.status})),links:[...document.querySelectorAll('a')].map(e=>({label:e.getAttribute('aria-label')||e.innerText,title:e.title,href:e.href})),buttons:[...document.querySelectorAll('button')].map(e=>({text:e.innerText,label:e.getAttribute('aria-label')})),styles:[...document.styleSheets].map(s=>s.href),headings:[...document.querySelectorAll('h1,h2,h3')].map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,text:e.textContent,font:s.fontFamily,weight:s.fontWeight,size:s.fontSize,line:s.lineHeight,letter:s.letterSpacing,x:r.x,y:r.y,width:r.width,height:r.height}}),inputs:[...document.querySelectorAll('input,textarea')].map(e=>({tag:e.tagName,placeholder:e.placeholder,label:e.getAttribute('aria-label')}))}));
 fs.writeFileSync(path.join(dir,'live-'+name+'.json'),JSON.stringify(data,null,2));console.log(name,JSON.stringify({title:data.title,height:data.height,headings:data.headings.map(h=>h.text).slice(0,15),inputs:data.inputs}));
 if(name==='desktop') {await page.$eval('textarea,input[placeholder]',e=>e.focus()).catch(()=>{});await new Promise(r=>setTimeout(r,600));await page.screenshot({path:path.join(dir,'live-search.png')});}
 }
 fs.writeFileSync(path.join(dir,'live-font-urls.json'),JSON.stringify([...fonts],null,2));console.log('Font URLs:',[...fonts]);console.log('Page errors:',errors.slice(0,8));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
