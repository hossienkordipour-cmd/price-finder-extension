export const install = 'https://chromewebstore.google.com/detail/%D9%BE%DB%8C%DA%A9%D9%88-piqo-%E2%80%94-%D9%85%D9%82%D8%A7%DB%8C%D8%B3%D9%87-%D9%82%DB%8C%D9%85%D8%AA/kdgpgfdmcobfnklpbkmjbphoebnlgkki'
export const caption = '🖥️ افزونه کروم پیکو | ارزان‌تر بخر'
export function layout(tag,title,code,description='',notes=[]) {
  const info=(title+'\n'+description).replace(/<[^>]+>/g,' ').replace(/‌/g,' ')
  const min=info.match(/حداقل (?:مبلغ )?(?:خرید|سفارش|سبد)\s*[:：]?\s*([\d۰-۹,.٬]+(?:\s*(?:هزار|میلیون))?)\s*توم[ان]+/)
  const cap=info.match(/سقف(?: تخفیف)?(?: حداکثر)?\s*[:：]?\s*([\d۰-۹,.٬]+(?:\s*(?:هزار|میلیون))?)\s*توم[ان]+/)
  const audience=/غیر ?اول|خریدهای بعدی/.test(info)?'خریدهای بعدی':
    /اولین (خرید|سفارش)|(خرید|سفارش) اول(?=\s|$)|کاربران جدید/u.test(info)?'خرید اول':
    /همه (کاربران|مشتریان)/.test(info)?'همه کاربران':''
  const fa=s=>s.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d])
  const heading=fa(title.replace(/^[^\p{L}\p{N}]+/u,''))
    .replace(/^کد تخفیف (\d*[۰-۹]+)\s*(?:درصدی?|[%٪])\s+/,'$1٪ تخفیف ')
    .replace(/^کد تخفیف ([۰-۹]+(?: هزار| میلیون)?) تومانی /,'$1 تومان تخفیف ')
    .replace(/([۰-۹])\s*%/g,'$1٪')
  const lines=[tag,'','🔹 '+heading,'']
  if(min) lines.push('📤 حداقل خرید: '+fa(min[1])+' تومان')
  if(cap) lines.push('📥 سقف تخفیف: '+fa(cap[1])+' تومان')
  if(audience) lines.push('📌 مخصوص: '+audience)
  lines.push('🏷 کد تخفیف: '+code)
  const tips=new Set([...notes.map(n=>n.replace(/^[•\s-]+/,'').trim()).filter(Boolean),'قبل از پرداخت، مبلغ نهایی رو چک کن.'])
  lines.push('','📎 نکته:',...[...tips].map(n=>'> • '+n),'','@PiqoApp')
  return lines.join('\n')
}

export function payload(channel, post) {
  const lines = post.split('\n')
  const prose=lines.filter(line=>!/^🏷 کد تخفیف: [\w-]{2,64}$/.test(line)).join(' ').normalize('NFKC').replace(/[\u200b-\u200fـ]/g,'')
  if (/[آا]ف\s*چ|استور\s*کد|offch|store\s*code|https?:\/\/|t\.me\/|@(?!PiqoApp\b)|منبع\s*[:：]|طبق اعلام (سایت|کانال)/i.test(prose)) throw Error('Rewrite caption without source mentions or external links')
  const index = lines.findIndex(line=>/^🏷 کد تخفیف: [\w-]{2,64}$/.test(line))
  if (index<0) throw Error('Missing coupon')
  const text = lines.map((line,i)=>{
    const safe = line.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    if(/^🏷 کد تخفیف: [\w-]{2,64}$/.test(line)) return safe.replace(/[\w-]+$/,'<code>$&</code>')
    if(line.startsWith('> ')) return (lines[i-1]?.startsWith('> ')?'':'<blockquote>')+safe.slice(5)+(lines[i+1]?.startsWith('> ')?'':'</blockquote>')
    return i===2 ? '<b>'+safe+'</b>' : safe
  }).join('\n')
  return {chat_id:channel,text,parse_mode:'HTML',link_preview_options:{is_disabled:true},
    reply_markup:{inline_keyboard:[[{text:caption,url:install}]]}}
}
const brands = new Map(Object.entries({
  snapppay:'اسنپ پی',
  digikala:'دیجی کالا',digipay:'دیجی پی',digikalajet:'دیجی کالا جت',fidibo:'فیدیبو',
  snappshop:'اسنپ شاپ',dartil:'تپسی شاپ',accessorystore:'اکسسوری استور',technolife:'تکنولایف',
  'kian-trade':'کیان تریدر',blubank:'بلوبانک',charisma:'کاریزما',bankino:'بانکینو',
  snappmarket:'اسنپ مارکت',twox:'توایکس',snapp:'اسنپ',shonizplus:'شونیز',
  tala724:'طلا ۷۲۴',shopino:'شاپینو',shatel:'شاتل',brookliapp:'بروکلی',
  '1vakil':'یک وکیل',ipooshstore:'آیپوش','positron-shop':'پوزیترون',betakala:'بتاکالا',
  netafraz:'نت افراز',mioshop:'میوگلد',okala:'اکالا',snappfood:'اسنپ فود',khanoumi:'خانومی',taaghche:'طاقچه',filimo:'فیلیمو'
}))
export function hashtag(store='') {
  const name = brands.get(store.toLowerCase()) ?? store
  const tag = name.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_|_$/g,'')
  return tag ? '#'+tag : ''
}
