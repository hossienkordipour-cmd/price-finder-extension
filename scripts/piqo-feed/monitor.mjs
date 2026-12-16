import {offch} from './feed.mjs'
import {payload} from './message.mjs'
import {extra,offers,vendors} from './sources.mjs'
import {expiredItems} from './expire.mjs'
import {readFileSync,existsSync,writeFileSync} from 'node:fs'
const local=n=>new URL(n,import.meta.url)
const stores=JSON.parse(readFileSync(local('stores.json')))
const categories=JSON.parse(readFileSync(local('categories.json')))
const gold=new Set(categories['طلا و جواهر'])
const normalize=s=>s.toLowerCase().replace(/[\s‌_-]/g,'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
const names=new Map()
for(const [id,name] of Object.entries(stores)){
 for(const alias of [id,name]){
  const key=normalize(alias)
  if(names.has(key)&&names.get(key)!==id)throw Error('Ambiguous store '+id)
  names.set(key,id)
 }
}
const goldOffer=(store,post)=>!gold.has(store)||(/تخفیف/.test(post)&&/خرید|کارمزد|اجرت/.test(post)&&!/دعوت|معرفی دوستان|زیرمجموعه|سود|سرمایه.گذاری|هدیه ثبت/.test(post))
const allowed=(store,post)=>Object.hasOwn(stores,store)&&post.split('\n')[0].trim()==='#'+stores[store]
if(process.argv.includes('--check-stores')){
 const ids=Object.values(categories).flat()
 if(!gold.size||ids.length!==new Set(ids).size||ids.length!==Object.keys(stores).length||ids.some(id=>!stores[id]||!/^[a-z0-9-]+$/.test(id))||goldOffer('daric','تخفیف کد دعوت خرید')||names.get(normalize('دیجی‌کالا'))!=='digikala')throw Error('Category check failed')
 console.log(Object.keys(categories).length,'categories',gold.size,'gold brands')
 if([...gold].some(id=>!stores[id])||new Set(Object.values(stores)).size!==Object.keys(stores).length||!goldOffer('milli','تخفیف کارمزد خرید')||goldOffer('milli','کد دعوت تخفیف خرید'))throw Error('Gold check failed')
 if(!allowed('digikala','#دیجی_کالا\n')||allowed('ipooshstore','#آیپوش')||allowed('snapp','#آیپوش'))throw Error('Store check failed')
 console.log(Object.keys(stores).length,'stores OK')
 process.exit(0)
}
const file=local('monitor.json')
const state=existsSync(file)?JSON.parse(readFileSync(file)):{seen:{},sent:{}}
const save=()=>writeFileSync(file,JSON.stringify(state,null,2))
const get=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(18000)})
 if(!r.ok) throw Error('HTTP '+r.status)
 return r.text()
}
const channel='@PiqoApp'
console.log('کپشن را با بیان مستقل بنویس. نام، آیدی و لینک منابع گردآوری را ذکر نکن. کد واقعی را تغییر نده و ادعای تست یا اختصاصی بودن نکن.')
console.log('طلا: فقط تخفیف واقعی خرید، اجرت یا کارمزد با تأیید شرایط در منبع رسمی برند. بدون کد دعوت، وعده سود یا توصیه سرمایه‌گذاری.')
const html=await get('https://t.me/s/PiqoApp').catch(e=>{if(process.argv.includes('--send'))throw e;console.warn('Channel unavailable, no publishing');return ''})
if(html && !html.includes('data-post="PiqoApp/'))throw Error('Channel history unavailable')
for(const m of html.matchAll(/data-post="PiqoApp\/(\d+)"([^]*?)(?=data-post="|$)/g)){
 const code=m[2].match(/<code>([\w-]+)<\/code>/)?.[1]
 if(code)(state.history??={})[m[1]]??={code}
}
for(const m of html.matchAll(/<code>([\w-]+)<\/code>/g))state.sent[m[1].toLowerCase()]='published'
save()
if(process.argv.includes('--send')){
 const {source,id,code,store,post,extraCoupons=[]}=JSON.parse(readFileSync(local('draft.json')))
 const coupons=[{source,id,code},...extraCoupons]
 const lines=post.split('\n').filter(l=>l.startsWith('🏷 کد تخفیف: '))
 if(lines.length!==coupons.length||new Set(coupons.map(c=>c.code.toLowerCase())).size!==coupons.length)throw Error('Coupon count or duplicate')
 for(const c of coupons){
  c.source??=source
  const seen=state.seen[c.source]
  if(!Array.isArray(seen)||!String(c.id??'').trim()||seen.includes(String(c.id))||state.sent[c.code.toLowerCase()]||!/^[-\w]{2,64}$/.test(c.code)||!lines.includes('🏷 کد تخفیف: '+c.code))throw Error('Invalid coupon')
 }
 if(!allowed(store,post))throw Error('Store or hashtag outside approved list')
 if(!goldOffer(store,post))throw Error('Not a gold purchase discount')
 const key=code.toLowerCase()
 if(!process.env.PIQO_TOKEN||!state.seen[source]||state.seen[source].includes(String(id))||state.sent[key]||!post.includes('🏷 کد تخفیف: '+code+'\n')||!/^[-a-z0-9]+$/.test(store))throw Error('Blocked duplicate or invalid draft')
 const p=payload(channel,post)
 const form=new FormData()
 for(const [k,v] of Object.entries({chat_id:channel,caption:p.text,parse_mode:'HTML',reply_markup:JSON.stringify(p.reply_markup)}))form.set(k,v)
 form.set('photo',new Blob([readFileSync(local('banners/'+store+'-coupon.png'))],{type:'image/png'}),'coupon.png')
 state.sent[key]='pending'
 for(const c of extraCoupons)state.sent[c.code.toLowerCase()]='pending'
 save()
 const result=await fetch('https://api.telegram.org/bot'+process.env.PIQO_TOKEN+'/sendPhoto',{method:'POST',body:form,signal:AbortSignal.timeout(25000),redirect:'error'}).then(r=>r.json()).catch(()=>null)
 if(!result?.ok)throw Error('Check delivery before retrying')
 state.sent[key]=result.result.message_id
 ;(state.history??={})[result.result.message_id]={code,source,id,extraCoupons}
 for(const c of extraCoupons){
  state.sent[c.code.toLowerCase()]=result.result.message_id
  if(!state.seen[c.source].includes(String(c.id)))state.seen[c.source].push(String(c.id))
 }
 if(!state.seen[source].includes(String(id)))state.seen[source].push(String(id))
 save()
 console.log('https://t.me/PiqoApp/'+result.result.message_id)
}else{
 console.log('Confirmed expired',await expiredItems(state.history,get))
 console.log('Review expiry',JSON.stringify(Object.entries(state.history||{}).filter(([,v])=>!v.expired&&(v.source!=='offch'||v.extraCoupons?.some(c=>c.source&&c.source!=='offch')))))
 const pages=await vendors(get,stores).catch(e=>{console.warn('takhfifan',e.message);return {}})
 const queue=Object.entries({...extra,...pages})
 async function worker(){
  while(queue.length){
   const [src,url]=queue.shift()
   try{
    const items=offers(src,await get(url))
    if(!items.length){console.warn(src,'no readable offers');continue}
    const baseline=!state.seen[src]||(src==='offchiz'&&!state.offchizInitialized)
    if(baseline)state.seen[src]=[...new Set([...(state.seen[src]||[]),...items.map(x=>x[0])])]
    if(src==='offchiz')state.offchizInitialized=true
    save()
    console.log(src,items.length,baseline?'baseline':'new',items.filter(x=>!state.seen[src].includes(x[0])))
   }catch(e){console.warn(src,e.message)}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 for(const [src,url] of Object.entries({offch:'https://www.offch.com/',storecode:'https://t.me/s/StoreCode'})){
  try{
   const s=await get(url)
   const items=src==='offch'?offch(s).map(x=>[String(x.id),x.title,x.url,x.is_expired]):s.split('data-post="StoreCode/').slice(1).map(x=>[x.split('"')[0],x.match(/https:\/\/storecode\.ir\/\?code=\d+/)?.[0],x.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,350)])
   if(!items.length)throw Error('Empty source')
   state.seen[src]??=items.map(x=>x[0])
   save()
   const shops=src==='offch'?new Map(offch(s).map(x=>[String(x.id),x.shop?.name])):new Map()
   console.log(src,items.length,'new',items.filter(x=>!state.seen[src].includes(x[0])).map(x=>{
    const raw=shops.get(x[0])||x[2]?.match(/#([\p{L}\p{N}_‌]+)/u)?.[1]||''
    return [...x,names.get(normalize(raw))||'بررسی نام برند در stores.json']
   }))
  }catch(e){console.error(src,e.message);process.exitCode=1}
 }
 console.log('Known codes',Object.keys(state.sent))
}
