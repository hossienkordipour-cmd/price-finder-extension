import puppeteer from 'puppeteer-core'
import {themes} from './themes.mjs'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const [id='fidibo',name='فیدیبو']=process.argv.slice(2)
if(!/^[a-z0-9-]+$/.test(id)) throw Error('Use store-id and display name')
const local=s=>new URL(s,import.meta.url)
const data=s=>readFileSync(local(s)).toString('base64')
const logo=data('banners/piqo-wordmark.svg')
const ext=['kermany','basalam','tapsifood','janome'].includes(id)?'webp':['atawich','namava','achareh','masterkala','hyperstar','tavazo','maktabkhooneh','snapptrip','snapp','filimo','taaghche','netafraz','digikalajet','dartil','snapppay','ipooshstore','rojashop','parspack','asanpardakht','snappshop','digistyle'].includes(id)?'png':'svg'
const storeLogo=Object.hasOwn(themes,id)?data('banners/'+id+'.'+ext):null
const font=data('../../azno-shop/public/fonts/Ravi-ExtraBold.ttf')
const theme=themes[id]
if(!theme && !name.trim()) throw Error('Missing store display name')
if(!theme && process.argv.length<4) throw Error('Provide the correct store name or add its theme and logo first')
const browser=await puppeteer.launch({channel:'chrome',headless:true})
try {
 const page=await browser.newPage()
 await page.setViewport({width:1000,height:460,deviceScaleFactor:1.6})
 await page.setContent(`<meta charset=utf-8><style>
 @font-face{font-family:y;src:url(data:font/ttf;base64,${font}) format('truetype')}
 body{margin:0;background:#1c1e1d;color:#191c1b;font-family:y}
 main{position:absolute;inset:40px 42px;border-radius:26px;overflow:hidden}
 .panel{position:absolute;inset:0 auto 0 0;width:659px;background:#fff6df;border-radius:26px}
 body{background:linear-gradient(120deg,#162324,#283735,#162324)}
 main{clip-path:path('M0 0 H916 V143.17 A47 47 0 0 0 916 236.83 V380 H0 V236.83 A47 47 0 0 0 0 143.17 Z')}
 .panel{background-image:radial-gradient(#9c713621 .85px,transparent 1px);background-size:9px 9px}
 .stub{left:659px;width:257px;background:repeating-linear-gradient(135deg,#ffffff12 0 7px,transparent 7px 16px),linear-gradient(155deg,#d9f763,#c2e83b)}
 section{position:absolute;inset:23px 278px 23px 24px;border:2px dashed #dccba6;border-radius:18px}
 aside{position:absolute;inset:23px 22px 23px 680px;border:2px dashed #f2ffa2;border-radius:18px}
 .brand{position:absolute;inset:0 0 0 659px;display:grid;place-items:center}
 .brand img{width:205px;height:205px;filter:brightness(.12)}
 header{position:absolute;left:52px;width:320px;top:25px;height:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;direction:rtl}
 .store{width:155px;height:171px;margin:0 0 20px;filter:brightness(0.18)}
 .store.other{width:248px;height:auto;max-height:165px;object-fit:contain;filter:none;mix-blend-mode:multiply;margin-bottom:26px}
 .store.snapp{transform:scale(1.55) translateY(14px);margin-bottom:0}
 .store.taaghche{width:165px;border-radius:32px}
 .store.dartil,.store.digikalajet{width:165px;border-radius:18px;mix-blend-mode:normal}
 small{font:800 16px Arial;letter-spacing:2px}
 h1,footer{transform:translateY(14px)}
 h1{font:48px/1.35 y;white-space:nowrap;margin:9px 0 0;-webkit-text-stroke:1px}
 footer{font:34px/1.4 y;white-space:nowrap;margin-top:7px;width:100%}
 svg{position:absolute;inset:0}
 ${theme?'.stub{background-color:'+theme.color+';background-image:repeating-linear-gradient(135deg,#ffffff1a 0 7px,transparent 7px 16px)}body{background:'+theme.bg+'}aside{border-color:#ffffff88}':''}
 </style>
 <svg width="100%" height="100%">
 <defs><pattern id="doodles" width="172" height="96" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
 <g fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".32">
 <g stroke="#bce655" transform="translate(22 18)"><path d="M-7 7L7 -7"/><circle cx="-6" cy="-6" r="3"/><circle cx="6" cy="6" r="3"/></g>
 <path stroke="#78d8c6" d="M93 8h12l12 12-12 12-12-12z"/><circle stroke="#78d8c6" cx="99" cy="14" r="1.6"/>
 <path stroke="#ffa585" d="M57 47l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
 <g stroke="#fff6df" transform="translate(141 68) rotate(34)"><rect x="-10" y="-7" width="20" height="17" rx="3"/><path d="M-5 -4v-4a5 5 0 0 1 10 0v4"/></g>
 <path stroke="#ffaf88" d="M148 24h7m-3.5-3.5v7M14 66h5m-2.5-2.5v5"/>
 <circle stroke="#a1cfc7" cx="71" cy="18" r="2"/><circle stroke="#d8f56a" cx="94" cy="76" r="2"/>
 </g></pattern></defs><rect width="100%" height="100%" fill="url(#doodles)"/></svg>
 <main><div class="panel"></div><div class="panel stub"></div><section></section><aside></aside>
 <header>${storeLogo?'<img class="store '+(id==='fidibo'?'':'other '+id)+'" src="data:image/'+(ext==='svg'?'svg+xml':ext)+';base64,'+storeLogo+'">':''}<small>DISCOUNT COUPON</small>${storeLogo?'':'<h1>کد تخفیف</h1><footer></footer>'}</header>
 <div class="brand"><img src="data:image/svg+xml;base64,${logo}"></div>
 <svg width="916" height="380" viewBox="0 0 916 380" stroke="#1b1d1b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
 <path d="M659 26V354" stroke-dasharray="10 12" stroke-width="3"/>
 <defs>
 <g id="face" fill="#191c1b" stroke="none">
 <ellipse cx="-63" cy="12" rx="14" ry="9" fill="#ff594c"/><ellipse cx="63" cy="12" rx="14" ry="9" fill="#ff594c"/>
 <circle cx="-42" cy="-2" r="9"/><circle cx="42" cy="-2" r="9"/>
 </g></defs>
 ${theme?.art??''}
 <g visibility="${theme?'hidden':'visible'}">
 <g transform="translate(514 350) rotate(-8)">
 <rect x="-113" y="-81" width="226" height="165" rx="39" fill="#ff9072"/>
 <path d="M-112 -42H112M-30 -80v59l15 -10 15 10 15 -10 15 10v-59" fill="#ffe5ab"/>
 <g transform="translate(0 13)"><use href="#face"/><path d="M-18 0H18Q15 34 0 29Q-16 29 -18 0" fill="#fff6df"/></g></g>
 <g transform="translate(525 200) rotate(9)">
 <path d="M-92 -78H92Q118 -78 118 -52V-23C87 -23 87 23 118 23V52Q118 78 92 78H-92Q-118 78 -118 52V23C-87 23 -87 -23 -118 -23V-52Q-118 -78 -92 -78Z" fill="#64c8bc"/>
 <path d="M-97 -51H97M-97 51H97" stroke-dasharray="7 10" stroke-width="3"/>
 <g fill="none"><path d="M-54 -12L-33 -3 -54 6M54 -12L33 -3 54 6M-14 3Q0 24 14 3"/></g>
 <g stroke="none" fill="#ff6256"><ellipse cx="-63" cy="15" rx="12" ry="8"/><ellipse cx="63" cy="15" rx="12" ry="8"/></g></g>
 <g transform="translate(509 55) rotate(-7)">
 <rect x="-108" y="-101" width="216" height="183" rx="40" fill="#cced48"/>
 <path d="M-48 -81V-67Q-48 -25 0 -25T48 -67V-81" fill="none" stroke-width="9"/>
 <g transform="translate(0 24)"><use href="#face"/><path d="M-22 0Q-11 20 0 0Q11 20 22 0" fill="none"/></g></g>
 <path d="M367 97q0 20 18 20q-18 0 -18 20q0 -20 -18 -20q18 0 18 -20M385 222q0 16 15 16q-15 0 -15 16q0 -16 -15 -16q15 0 15 -16" fill="#ffc747" stroke-width="3"/>
 </g></svg></main>`)
 await page.evaluate(async n=>{
   const el=document.querySelector('footer')
   if(!el) return document.images[0].decode()
   el.textContent=n
   await Promise.all([document.fonts.load('48px y','کد تخفیف'),...Array.from(document.images,img=>img.decode())])
   for(let size=34;el.scrollWidth>320 && size>16;) el.style.fontSize=--size+'px'
 },name)
 await page.screenshot({path:fileURLToPath(local('banners/'+id+'-coupon.png'))})
} finally {await browser.close()}
