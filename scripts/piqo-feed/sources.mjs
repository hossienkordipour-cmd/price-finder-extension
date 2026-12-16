const plain=s=>s.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim()
export function offers(src,s){
 if(src==='mopon')return [...s.matchAll(/<button\b[^>]*data-coupon-id="(\d+)"[^>]*>/g)].map(([tag,id])=>{
  const field=k=>tag.match(new RegExp('data-'+k+'="([^"]*)"'))?.[1]
  return [id,field('title'),field('brand-name'),field('id')]
 })
 if(src==='offchiz')return s.split('data-post="offchiz/').slice(1).map(part=>{
  const id=part.split('"')[0]
  return [id,plain(part.match(/tgme_widget_message_text[^>]*>(.*?)<\/div>/s)?.[1]||'').slice(0,600),'https://t.me/offchiz/'+id]
 })
 const data=[...s.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)].map(m=>{try{return JSON.parse(m[1])[1]}catch{return ''}}).join('')
 const result=new Map()
 for(const m of data.matchAll(/"type":"offer","attributes":\{"id":(\d+),"title":("(?:[^"\\]|\\.)*"),.{0,3000}?"offer_type":"([^"]+)","expires_at":("[^"]*"|null)/gs)){
  if(!['cashpon','coupon'].includes(m[3]))continue
  result.set(m[1],[m[1],JSON.parse(m[2]),JSON.parse(m[4]),src])
 }
 return [...result.values()]
}
export const extra={mopon:'https://www.mopon.ir/',offchiz:'https://t.me/s/offchiz'}
export async function vendors(get,stores){
 const s=await get('https://takhfifan.com/offers')
 const urls=[...new Set(s.match(/\/offers\/vendors\/[a-z0-9-]+/g))]
 if(!urls.length)throw Error('Missing vendor links')
 return Object.fromEntries(urls.flatMap(path=>{
  const slug=path.split('/').pop()
  const key=slug==='modise'?'modiseh':slug.replaceAll('-','')
  return Object.hasOwn(stores,key)?[['takhfifan-'+slug,'https://takhfifan.com'+path]]:[]
 }))
}
