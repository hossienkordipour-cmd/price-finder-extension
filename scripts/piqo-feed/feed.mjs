import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'
import {payload,install,caption,hashtag,layout} from './message.mjs'

const local = name => new URL(name, import.meta.url)
const normalize = s => s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌]/g,'')
const label = /(?:کد(?:\s*تخفیف)?|کوپن)\s*[:：\-]?\s*([a-z0-9][a-z0-9_-]{2,39})(?![a-z0-9_-])/gi

export function extract(raw, stores, fixed) {
  if (raw.title) {
    if (raw.is_expired !== false || !/^\/codes\/\d+\//.test(raw.url) || !raw.title.includes('تخفیف')) return
    if (!raw.coupon) return
    const tag = hashtag(raw.shop?.name)
    if (!tag) return
    return {key:'offch:'+raw.id,code:raw.coupon,post:layout(tag,raw.title,raw.coupon,raw.description)}
  }
  const link = raw.link
  raw = raw.text ?? raw
  const text = raw.replace(/[ي]/g,'ی').replace(/ك/g,'ک').replace(/[‌\u200e\u200f]/g,' ').trim()
  if (/منقضی|نامعتبر|اتمام|تمامشد|پایانیافت|غیرفعال|لغوشد/.test(normalize(text))) return
  const hits = stores.filter(s => normalize(text).includes(normalize(s)))
  if (!hits.length && fixed && stores.includes(fixed)) hits.push(fixed)
  if (hits.length !== 1 || (fixed && hits[0] !== fixed)) return
  const codes = [...text.matchAll(label)].filter(m=>/[a-z]/i.test(m[1]))
  if (codes.length > 1 || (!codes.length && !link)) return
  const code = codes[0]?.[1]
  const lines = text.split(/\n/).map(s=>s.trim()).filter(Boolean)
  const benefits = lines.filter(s => !/سقف/.test(s) && /تخفیف/.test(s) && /[۰-۹0-9]/.test(s) && /درصد|٪|%|تومان|تومن/.test(s))
  if (benefits.length !== 1) return
  const details = lines.filter(s => s !== benefits[0] && /حداقل|سقف|ویژه|مخصوص|خرید اول|کاربر|اعتبار|تا تاریخ|مهلت|فقط|شرط|حداکثر/.test(s))
  const body = [benefits[0], ...details].map(s=>s.replace(label,(match,value)=>value===code?'':match).trim()).filter(Boolean).join('\n')
  if (body.length > 500 || /@|https?:|www\.|t\.me|[a-z0-9]\.[a-z]{2}/i.test(body)) return
  if (!code) return
  return {key: normalize(hits[0])+'|'+code.toLowerCase(), code,
    post: layout(hashtag(hits[0]),body.split('\n')[0],code,body,details.filter(s=>!/حداقل|سقف|مخصوص/.test(s)))}
}

export function cards(html, selector) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.querySelectorAll(selector), el => {
    el.querySelectorAll('script,style,noscript').forEach(n=>n.remove())
    el.querySelectorAll('br,div,p,li').forEach(n=>n.after('\n'))
    const link = [...el.querySelectorAll('a[href]')].map(a=>a.href).find(h=>/^https:\/\/(www\.)?storecode\.ir\/.+/i.test(h))
    return {text:el.textContent.trim(),link}
  }).filter(r=>r.text)
}

export function offch(html) {
  const rows = []
  for (const [,payload] of html.matchAll(/<script>self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)) {
    const data = JSON.parse(payload)[1]
    for (const [,json] of data.matchAll(/(\{"id":\d+,"pretty_expire_datetime":.*?,"shop":\{[^{}]*\}\})/gs)) {
      try { rows.push(JSON.parse(json)) } catch {}
    }
  }
  return rows
}

export function processSource(db, source, rows, config, live) {
  const initialized = db.prepare('SELECT 1 FROM sources WHERE url=?').get(source.url)
  const unique = new Map()
  for (const row of rows) {
    const item = extract(row,config.stores,source.store)
    if (item) unique.set(item.key,item)
  }
  console.log(source.url, rows.length, 'cards,', unique.size, 'offers')
  if (live) db.prepare("DELETE FROM offers WHERE source=? AND status='queued'").run(source.url)
  for (const item of unique.values()) {
    if (!live) console.log('\n'+item.post)
    else db.prepare('INSERT OR IGNORE INTO offers VALUES(?,?,?,?)')
      .run(item.key,item.post,initialized?'queued':'old',source.url)
  }
  if (live) db.prepare('INSERT OR IGNORE INTO sources VALUES(?)').run(source.url)
  return [...unique.values()]
}

export function setup(db) {
  db.exec('CREATE TABLE IF NOT EXISTS sources(url TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS offers(id TEXT PRIMARY KEY, post TEXT, status TEXT, source TEXT)')
}

export async function resolveCodes(rows,browser) {
  const pending = rows.filter(r=>r.title ? r.is_expired===false && /^\/codes\/\d+\//.test(r.url) && !r.is_one_customer_only : /^https:\/\/(www\.)?storecode\.ir\/\?code=\d+$/.test(r.link))
  async function worker() {
    while (pending.length) {
      const row = pending.shift()
      try {
        if (row.title) {
          const response = await fetch('https://www.offch.com'+row.url,{signal:AbortSignal.timeout(12000),redirect:'error'})
          if (!response.ok) continue
          const matches = [...(await response.text()).matchAll(/<div[^>]*class="[^"]*font-mono[^"]*"[^>]*>\s*([\w-]{2,64})\s*<\/div>/g)]
          if (matches.length===1) row.coupon=matches[0][1]
        } else {
          const tab = await browser.newPage()
          try {
            await tab.goto(row.link,{waitUntil:'domcontentloaded',timeout:18000})
            await tab.waitForFunction(()=>/^[\w-]{2,64}$/.test(document.querySelector('#offcode-input')?.value || ''),{timeout:8000})
            const value=await tab.$eval('#offcode-input',el=>el.value)
            if (/^[\w-]{2,64}$/.test(value) && tab.url()===row.link) row.text+='\nکد: '+value
          } finally { await tab.close() }
        }
      } catch { console.warn('Skipped unavailable coupon',row.id ?? row.link) }
    }
  }
  await Promise.all([worker(),worker()])
}

async function cycle(config, db, live) {
  const sections = []
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  function render() {
    if (live) return
    writeFileSync(local('preview.html'), `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="900"><title>پیش‌نمایش پیکو</title>
    <style>body{background:#edf5f2;color:#12382e;font:16px/2 Tahoma;margin:4% auto;width:92%;max-width:980px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px}article{padding:22px;border-radius:20px;background:white;white-space:pre-line;overflow-wrap:anywhere}a{color:#006950}small{color:#426558}h2{margin-bottom:8px;font-size:19px}</style>
    <h1>پیش‌نمایش پیکو · <bdi>${escape(config.channel)}</bdi></h1>
    <small>انتشار خاموش است · بررسی هر ۱۵ دقیقه · آخرین بررسی ${new Date().toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</small>
    ${sections.join('').replaceAll('</article>','<br><a style="display:block;text-align:center;background:#e4f6ed;border-radius:10px" href="'+install+'">'+caption+'</a></article>')}</html>`)
  }
  const active = []
  const proxy = process.env.HTTPS_PROXY
  const browser = await puppeteer.launch({channel:'chrome',headless:true,args:proxy && /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(proxy)?['--proxy-server='+proxy]:[]})
  try {
    const page = await browser.newPage()
    await page.setRequestInterception(true)
    page.on('request',req=>req.abort())
    for (const source of config.sources) {
      try {
        const url = new URL(source.url)
        if (url.protocol !== 'https:') throw Error('HTTPS required')
        const response = await fetch(url,{signal:AbortSignal.timeout(20000)})
        if (!response.ok) throw Error('HTTP '+response.status)
        const selector = source.selector || (url.hostname==='t.me' ? '.tgme_widget_message_text' : '')
        const html = await response.text()
        const rows = url.hostname==='www.offch.com' ? offch(html) : await page.evaluate(cards,html,selector)
        if (!rows.length) throw Error('No matching cards')
        await resolveCodes(rows,browser)
        const items = processSource(db,source,rows,config,live)
        if (!live) sections.push('<h2>'+escape(url.hostname)+' · '+items.length+' پیشنهاد</h2><section>'+items.map(({post})=>'<article>'+payload(config.channel,post).text.replaceAll('<blockquote>','<blockquote style="margin:0;padding:6px;border-right:3px solid #4898d9;background:#edf5fc">')+'</article>').join('')+'</section>')
        active.push(source.url)
      } catch(e) {
        console.error(source.url,e.message)
        sections.push('<h2>'+escape(source.url)+'</h2>دریافت اطلاعات ناموفق بود')
      }
      render()
    }
  } finally { await browser.close() }
  if (!live) return
  const next = db.prepare("UPDATE offers SET status='sending' WHERE id=(SELECT id FROM offers WHERE status='queued' AND source IN (SELECT value FROM json_each(?)) ORDER BY rowid LIMIT 1) RETURNING *").get(JSON.stringify(active))
  if (!next) return
  // Leave ambiguous deliveries pending for manual reconciliation to avoid duplicates.
  const result = await fetch('https://api.telegram.org/bot'+process.env.PIQO_TOKEN+'/sendMessage',{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),
    body:JSON.stringify(payload(config.channel,next.post))
  }).then(r=>r.json()).catch(()=>null)
  if (!result?.ok) throw Error('Check Telegram delivery for '+next.id)
  db.prepare("UPDATE offers SET status='sent' WHERE id=?").run(next.id)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const config = JSON.parse(readFileSync(local('local.json'),'utf8').replace(/^\uFEFF/,''))
  const live = process.argv.includes('--publish')
  if (live && (!config.channel || !process.env.PIQO_TOKEN)) throw Error('Missing channel or PIQO_TOKEN')
  const db = new DatabaseSync(live ? local('feed.sqlite') : ':memory:')
  setup(db)
  do {
    try { await cycle(config,db,live) } catch(e) { console.error(e.message) }
    if (!process.argv.includes('--watch')) break
    await new Promise(resolve=>setTimeout(resolve,15*60*1000))
  } while (true)
}
