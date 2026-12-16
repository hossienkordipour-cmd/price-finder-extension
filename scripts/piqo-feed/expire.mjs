import {readFileSync,writeFileSync} from 'node:fs'
import {install,caption} from './message.mjs'
import {pathToFileURL} from 'node:url'
const marker='🔴 کد تخفیف منقضی شد!'
export function ended(html,code){
 const t=html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,600)
 return t.includes('منقضی شده '+code+' کپی')
}
export async function expiredItems(history,get){
 const todo=Object.entries(history||{}).filter(([,v])=>!v.expired&&[v,...(v.extraCoupons||[])].every(c=>(c.source??v.source)==='offch'&&/^\d+$/.test(c.id)))
 const found=[]
 async function check(){
  while(todo.length){
   const [id,v]=todo.shift()
   try{if((await Promise.all([v,...(v.extraCoupons||[])].map(async c=>ended(await get('https://www.offch.com/codes/'+c.id),c.code)))).every(Boolean))found.push([id,v.code])}
   catch{console.warn('Expiry lookup unavailable',id)}
  }
 }
 await Promise.all([check(),check()])
 return found
}
const clean=s=>s.replace(/<i class="emoji"[^>]*><b>(.*?)<\/b><\/i>/gs,'$1').replace(/<br\s*\/?>/g,'\n')
export function edit(html,id,code){
 const part=html.split('data-post="PiqoApp/'+id+'"')[1]?.split('data-post="')[0]||''
 const buttons=[...part.matchAll(/tgme_widget_message_inline_button url_button" href="([^"]+)"[^>]*><span class="tgme_widget_message_inline_button_text"[^>]*>(.*?)<\/span>/gs)]
 if(buttons.length!==1||buttons[0][1]!==install||clean(buttons[0][2])!==caption)throw Error('Button mismatch')
 const text=clean(part.match(/tgme_widget_message_text[^>]*>(.*?)<\/div>/s)?.[1]||'').replace(/<a [^>]+>(.*?)<\/a>/gs,'$1').replace('🔴 این کد تخفیف منقضی شده است.',marker)
 if(!/^[\w-]{2,64}$/.test(code))throw Error('Bad code')
 const warning='<b>'+marker+'</b>'
 if(text.startsWith('#')&&text.endsWith('@PiqoApp')&&text.includes('<b><s>')){
  if(text.includes(code+'</s>\n\n'+warning))return null
  if(text.includes(code+'</s>\n'+warning))return {chat_id:'@PiqoApp',message_id:Number(id),caption:text.replace('\n'+warning,'\n\n'+warning),parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:caption,url:install}]]}}
 }
 if(text.includes(warning)&&text.startsWith('<s>#')&&text.endsWith('<s>@PiqoApp</s>')){
  if(!text.includes(code+'</s>\n'+warning))throw Error('Caption mismatch')
  const updated=text.replace(/^<s>(#[^<>\n]+)<\/s>/,'$1').replace(/<s>@PiqoApp<\/s>$/,'@PiqoApp').replace('\n'+warning,'\n\n'+warning)
  return {chat_id:'@PiqoApp',message_id:Number(id),caption:updated,parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:caption,url:install}]]}}
 }
 const original=text.includes(warning)?'<s>'+code+'</s>':'<code>'+code+'</code>'
 const current=text.replace(warning+'\n','').trimStart()
 if(current.includes(marker)||current.split(original).length!==2||!current.endsWith('@PiqoApp')||/<(?!\/?(?:b|code|s|blockquote)>)/.test(current))throw Error('Caption mismatch')
 const lines=current.split('\n').map(line=>{
  if(line.startsWith('#')||line==='@PiqoApp')return line
  const coupon=line.includes(original)
  const struck=line.replace(original,code).replace(/<code>([\w-]+)<\/code>/g,'$1').split(/(<[^>]+>)/).map(t=>t.trim()&&!t.startsWith('<')?'<s>'+t+'</s>':t).join('')
  return coupon?struck+'\n\n'+warning:struck
 })
 return {chat_id:'@PiqoApp',message_id:Number(id),caption:lines.join('\n'),parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:caption,url:install}]]}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [id,code]=process.argv.slice(2)
 const file=new URL('monitor.json',import.meta.url)
 const state=JSON.parse(readFileSync(file))
 const item=state.history?.[id]
 if(!/^\d+$/.test(id)||!item||item.code!==code||item.expiryFormat===2)throw Error('Unknown or already handled coupon')
 if(!item.expired&&item.source==='offch'&&!ended(await(await fetch('https://www.offch.com/codes/'+item.id,{signal:AbortSignal.timeout(15000)})).text(),code))throw Error('Expiry not confirmed')
 const html=await(await fetch('https://t.me/s/PiqoApp?before='+(Number(id)+1),{signal:AbortSignal.timeout(16000)})).text()
 const body=edit(html,id,code)
 if(!process.argv.includes('--confirmed')) console.log(body?.caption||'Already marked')
 else{
  if(!process.env.PIQO_TOKEN)throw Error('Missing token')
  if(body){
   const r=await fetch('https://api.telegram.org/bot'+process.env.PIQO_TOKEN+'/editMessageCaption',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)}).then(r=>r.json()).catch(()=>null)
   const m=r?.result,b=m?.reply_markup?.inline_keyboard?.[0]?.[0]
   const struck=m?.caption_entities?.some(e=>e.type==='strikethrough'&&m.caption.slice(e.offset,e.offset+e.length).includes(code))
   if(!struck||!m.caption.includes(code+'\n\n'+marker)||b?.url!==install||b.text!==caption)throw Error('Verify edit manually')
  }
  item.expired=true
  item.struck=true
  item.bodyStrike=true
  item.expiryFormat=2
  delete item.fullStrike
  writeFileSync(file,JSON.stringify(state,null,2))
  console.log('https://t.me/PiqoApp/'+id)
 }
}
