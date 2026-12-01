const {spawn}=require('node:child_process');
const path=require('node:path');
const assert=require('node:assert/strict');
const app=path.resolve(__dirname,'../azno-shop');
const server=spawn(process.execPath,[path.join(app,'scripts/serve-dist.mjs')],{env:{...process.env,PORT:'4181'},stdio:['ignore','pipe','pipe']});
server.stdout.once('data',async()=>{try{
 const html=await (await fetch('http://127.0.0.1:4181/')).text();assert(html.includes('dir="rtl"'));
 const js=html.match(/src="([^"]+\.js)"/)[1];assert.equal((await fetch('http://127.0.0.1:4181'+js)).status,200);
 for(const face of ['Thin','Light','Regular','Medium','SemiBold','Bold','ExtraBold','Black']){const r=await fetch('http://127.0.0.1:4181/fonts/Ravi-'+face+'.ttf');assert.equal(r.status,200);assert((await r.arrayBuffer()).byteLength>80000);}
 console.log('Portable server verified: HTML, production JavaScript and all 8 Ravi fonts.');
 }catch(e){console.error(e);process.exitCode=1;}finally{server.kill();}});
server.on('error',e=>{console.error(e);process.exitCode=1;});
