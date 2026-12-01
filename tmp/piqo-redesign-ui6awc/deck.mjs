import {Presentation,PresentationFile} from "file:///C:/Program%20Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs";
import {makeSpeakerNotesParagraphs} from "file:///C:/Users/User/.codex/plugins/cache/openai-primary-runtime/presentations/26.1130.10127/skills/presentations/container_tools/artifact_tool_utils.mjs";

import fs from 'node:fs/promises';
const dir=process.argv[2], root=process.argv[3], dest=process.argv[4];
const W=1280,H=720;
const p=Presentation.create({slideSize:{width:W,height:H}});
const C={ink:'#101D17',dark:'#0B2118',deep:'#163B2D',green:'#28F898',forest:'#116746',mint:'#D3FAE6',soft:'#EBFAF0',paper:'#F6F8F5',white:'#FFFFFF',line:'#DFE9E1',body:'#375249',muted:'#547064'};
const font='Ravi';
const clean=value=>value.replace(/[\u064B-\u065F\u0670]/g,"").replace(/ۀ/g,"ه");
const fontPolicy={basis:'user_request',families:[font]};
const logo=await img(root+'icons/icon128.png'), demo=await img(dir+'/demo.jpg');
const pin={};
for(const name of ['stair','lounge','rails','window']) {try{pin[name]=await img(dir+'/'+name+'.jpg');}catch{}}
const refs={"stair":"https://newsroom.pinterest.com/pdf/impact/pinterest-2026-impact-report/?filters=ads&up_id=5096edd#page=21","lounge":"https://newsroom.pinterest.com/pdf/impact/pinterest-2026-impact-report/?filters=ads&up_id=5096edd#page=12","window":"https://newsroom.pinterest.com/pdf/impact/pinterest-2026-impact-report/?filters=ads&up_id=5096edd#page=67","rails":"https://newsroom.pinterest.com/pdf/impact/pinterest-2026-impact-report/?filters=ads&up_id=5096edd#page=1"};
const kb='پایگاه دانش پیکو، ۱۰ آذر ۱۴۰۵';
const store='https://chromewebstore.google.com/detail/%D9%BE%DB%8C%DA%A9%D9%88-piqo-%E2%80%94-%D9%85%D9%82%D8%A7%DB%8C%D8%B3%D9%87-%D9%82%DB%8C%D9%85%D8%AA/kdgpgfdmcobfnklpbkmjbphoebnlgkki';
const market='https://eghtesaddigital.com/20933/%D8%AD%D8%AC%D9%85-%D8%AA%D8%AC%D8%A7%D8%B1%D8%AA-%D8%A7%D9%84%DA%A9%D8%AA%D8%B1%D9%88%D9%86%DB%8C%DA%A9%DB%8C-%D8%A8%D9%87-%DB%B8%DB%B2%DB%B0%DB%B4-%D9%87%D9%85%D8%AA-%D8%B1%D8%B3%DB%8C%D8%AF%D8%9B/';
const noLine={fill:'none',width:0};
function rect(s,x,y,w,h,fill,{radius=0,name='Panel',outline=null}={}){
  return s.shapes.add({name,geometry:radius?'roundRect':'rect',position:{left:x,top:y,width:w,height:h},fill,line:outline?{fill:outline,width:1}:noLine,...(radius?{borderRadius:radius}:{})});
}
function text(s,str,x,y,w,h,o={}){
  const q=s.shapes.add({name:o.name??'Copy',geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:noLine});
  q.text=clean(str);
  q.text.style={typeface:font,fontFamily:font,fontSize:(o.size??19)+'pt',bold:!!o.bold,color:o.color??C.ink,alignment:o.align??'right',verticalAlignment:o.valign??'middle',wrap:'none',insets:{left:0,right:0,top:0,bottom:0}};
  return q;
}
function lines(s,arr,x,y,w,{size=19,step=34,color=C.body,align='right',bold=false,name='Copy'}={}){
  arr.forEach((v,i)=>text(s,v,x,y+i*step,w,step,{size,color,align,bold,name}));
}
async function img(path){const b=await fs.readFile(path);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
function pic(s,bytes,x,y,w,h,{alt='',fit='cover',radius=0,png=false}={}){
 if(!bytes)return;
 return s.images.add({blob:bytes,contentType:png?'image/png':'image/jpeg',alt,fit,position:{left:x,top:y,width:w,height:h},...(radius?{geometry:'roundRect',borderRadius:radius}:{})});
}
function art(s,key,x,y,w,h){return pic(s,pin[key],x,y,w,h,{radius:22,alt:'تصویر نمونه از پینترست'})}
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
function body(label,title,subtitle=''){
  const s=p.slides.add(); s.background.fill=C.white;
  rect(s,0,0,15,720,C.soft);
  rect(s,1151,59,48,4,C.green,{radius:2});
  text(s,label,78,73,1122,29,{size:15,color:C.forest,bold:true,name:'Section'});
  text(s,title,75,111,1130,72,{size:37,bold:true,name:'Title'});
  if(subtitle)text(s,subtitle,75,184,1130,36,{size:17,color:C.muted,name:'Subtitle'});
  rect(s,79,632,1122,1,C.line);
  pic(s,logo,79,650,26,26,{png:true,fit:'contain',alt:'پیکو'});
  text(s,'piqoo.ir',118,650,100,26,{size:11,color:C.muted,align:'left'});
  text(s,fa(p.slides.items.length),1155,646,45,33,{size:12,color:C.muted});
  return s;
}
function notes(s,cues,sources=[kb]){
 s.speakerNotes.text=makeSpeakerNotesParagraphs({cues:cues.map(clean),sources:sources.map(clean)});
}
function cards(s,items,{x=80,y=255,w=1120,h=291,gap=20,accent=0}={}){
  const cw=(w-gap*(items.length-1))/items.length;
  items.forEach((item,i)=>{
    const xx=x+w-cw-i*(cw+gap), fill=i===accent?C.soft:C.paper;
    rect(s,xx,y,cw,h,fill,{radius:22});
    rect(s,xx+cw-57,y+27,33,5,i===accent?C.green:C.line,{radius:2});
    text(s,item[0],xx+20,y+59,cw-40,46,{size:23,bold:true,name:'Panel heading'});
    lines(s,item.slice(1),xx+20,y+123,cw-40,{size:17,step:34});
  });
}

function bands(s,items,{top=245,yGap=100,photo=false}={}){
  items.forEach((v,i)=>{
    const y=top+i*yGap;
    rect(s,83,y,1114,81,i===0?C.soft:C.white,{radius:15});
    rect(s,1182,y+18,5,45,i===0?C.forest:C.line,{radius:2});
    text(s,v[0],850,y+5,308,70,{size:23,bold:true,name:'Panel heading'});
    text(s,v.slice(1).join(' '),110,y+8,692,63,{size:18,color:C.body});
    if(i>0)rect(s,102,y+81,1070,1,C.line);
  });
}
function timeline(s,items){
  rect(s,205,296,870,4,C.line,{radius:2});
  const centers=[1020,640,260];
  items.forEach((v,i)=>{
    const x=centers[i];
    rect(s,x-40,258,80,80,i===0?C.dark:C.soft,{radius:40});
    text(s,String(i+1).replace(/[1-3]/,d=>'۰۱۲۳'[d]),x-24,273,48,48,{size:29,bold:true,color:i===0?C.green:C.forest,align:'center'});
    text(s,v[0],x-160,363,320,48,{size:25,bold:true,align:'center',name:'Panel heading'});
    lines(s,v.slice(1),x-169,425,338,{size:17,step:34,align:'center'});
  });
}
function stacked(s,items,{x=661,y=254,w=539,h=66,gap=46}={}){
  items.forEach((r,i)=>{
   let yy=y+i*(h+gap);
   text(s,r[0],x,yy,w,34,{size:23,bold:true,name:'Panel heading'});
   lines(s,r.slice(1),x,yy+40,w,{size:17,step:30});
  });
}
function boldMetric(s,number,label,x,y,w,active=false){
 rect(s,x,y,w,240,active?C.soft:C.paper,{radius:24});
 text(s,number,x+19,y+36,w-38,96,{size:62,bold:true,color:active?C.forest:C.ink,align:'center'});
 text(s,label,x+18,y+147,w-36,46,{size:18,color:C.body,align:'center'});
}
function newHero(){
 const s=p.slides.add(); s.background.fill=C.dark;
 return s;
}
function heroArt(s,key){
 rect(s,0,0,608,720,C.deep);
 if(pin[key])pic(s,pin[key],0,0,608,720,{alt:'عکس نمونه پینترست'});
}
{
const s=newHero(); heroArt(s,'stair');
pic(s,logo,1116,83,77,77,{png:true,fit:'contain',alt:'نشان پیکو'});
text(s,'ارائهٔ معرفی به سرمایه‌گذاران',642,188,548,39,{size:16,color:C.mint});
text(s,'پیکو',642,228,548,142,{size:94,bold:true,color:C.white,name:'Title'});
lines(s,['مقایسهٔ قیمت','در همان صفحهٔ خرید'],642,381,548,{size:35,step:64,bold:true,color:C.mint,name:'Subtitle'});
text(s,'افزونهٔ رایگان کروم برای خریداران آنلاین در ایران',641,544,549,43,{size:16,color:C.white});
rect(s,1135,596,55,4,C.green,{radius:2});
text(s,'piqoo.ir',645,625,545,31,{size:14,color:C.mint});
notes(s,['یک خرید با مدل مشخص را تصور کنید. خریدار کالا را پیدا کرده و حالا می‌خواهد همان مدل را با شرایط مناسب پیدا کند.'],[kb,...(pin.stair?['تصویر نمونهٔ جلد، پینترست: '+refs.stair]:[])]);
}
{
const s=body('مسئله','بعد از انتخاب کالا، جست‌وجو ادامه دارد','خریدار باید پیشنهادها را پیدا کند و مطمئن شود شرایط خرید قابل‌مقایسه‌اند');
bands(s,[['جست‌وجوی تکراری','نام یا مدل کالا را در چند سایت','دوباره وارد می‌کند.'],['تفاوت در مشخصات','رنگ، ظرفیت یا گارانتی','می‌تواند نتیجه را تغییر دهد.'],['بررسی صفحهٔ فروشنده','قیمت، موجودی و شرایط نهایی','در مقصد مشخص می‌شود.']]);
notes(s,['مثال هدفون با ظرفیت یا نسخهٔ متفاوت نشان می‌دهد که اختلاف قیمت همیشه به معنی پیشنهاد بهتر نیست.']);
}
{
const s=body('راهکار و محصول','مقایسه کنار همان کالا باز می‌شود');
rect(s,80,213,566,379,C.deep,{radius:24});
rect(s,97,229,532,347,C.white,{radius:13});
pic(s,demo,107,237,512,330,{fit:'contain',alt:'نمای واقعی پنل پیکو در مرورگر'});
stacked(s,[['باز کردن پنل','در صفحات قابل‌شناسایی، از کنار محصول'],['مرور پیشنهادها','مرتب‌سازی با قیمت یا شباهت و فیلتر وضعیت کالا'],['بررسی و خرید','جزئیات و پرداخت در سایت فروشنده']],{x:655,y:230,w:545,h:55,gap:51});
text(s,'جست‌وجوی دستی نام یا مدل کالا هم در دسترس است',655,555,545,36,{size:15,color:C.forest,bold:true});
notes(s,['پوشش اعلام‌شدهٔ صفحات قابل‌شناسایی: دیجی‌کالا، اسنپ‌شاپ، خانومی، گوشی‌شاپ، باسلام و تکنولایف. نتیجه ممکن است همان مدل، مدل مشابه یا لوازم جانبی باشد.'],[kb,store,'اسکرین‌شات محصول از ارائهٔ مرجع PIQO-Investor-Pitch-Mint-Arial-FA.pptx']);
}
{
const s=body('دموی ثبت‌شده','قیمت کارت و صفحهٔ فروشنده یکسان بود','هدفون انکر آر۵۰آی از فروشنده فونسرا در دیجی‌کالا');
boldMetric(s,'۲٬۷۵۰٬۰۰۰','تومان در کارت پیکو',690,251,510,true);
boldMetric(s,'۲٬۷۵۰٬۰۰۰','تومان در صفحه فروشنده',80,251,510);
text(s,'=',599,321,82,72,{size:42,bold:true,align:'center',color:C.forest});
text(s,'بازتست نسخهٔ توسعه در ۲۴ مهر ۱۴۰۵، برای همین پیشنهاد',80,547,1120,36,{size:16,color:C.muted});
notes(s,['در بازتست نهایی، کلیک روی کارت از مسیر همکاری در فروش به دیجی‌کالا رفت. مدل دقیق هدفون Anker R50i A3949 است. نتیجه به همان نمونه و زمان محدود است.'],['گزارش داخلی DIGIKALA_RESULT_PRICE_RETEST_2026-10-16_FA.md']);
}
{
const s=body('بازار','نقطهٔ شروع، خریدار کالاهای مدل‌دار است','آزمون اولیه روی خریدارانی انجام می‌شود که قبل از خرید چند فروشنده را بررسی می‌کنند');
rect(s,80,245,565,320,C.deep,{radius:25});
text(s,'۸٬۲۰۴',113,310,500,118,{size:83,bold:true,color:C.green,align:'center'});
text(s,'هزار میلیارد تومان',100,437,525,47,{size:23,bold:true,color:C.white,align:'center'});
text(s,'ارزش کل معاملات تجارت الکترونیکی ایران در سال ۱۴۰۴',102,494,519,31,{size:14,color:C.mint,align:'center'});
stacked(s,[['دسترسی فعلی','خریداران آنلاین در کروم دسکتاپ'],['دستهٔ پیشنهادی برای آزمون','کالاهای دیجیتال و لوازم جانبی مدل‌دار'],['مبنای برآورد بازار پیکو','تعداد خریدار مرتبط، سهم دسکتاپ و پوشش']],{x:660,y:249,w:540,h:55,gap:47});
notes(s,['رقم ۸٬۲۰۴ هزار میلیارد تومان زمینهٔ کلان تجارت الکترونیکی ایران است. بازار قابل‌خدمت و سهم قابل‌دستیابی پیکو به دادهٔ دسته، پوشش و رفتار خرید نیاز دارند.'],[kb,'بازنشر گزارش تجارت الکترونیکی ۱۴۰۴، ۲۸ مهر ۱۴۰۵: '+market]);
}
{
const s=body('شواهد اولیه','نسخهٔ عمومی نخستین امتیازها را گرفت','نسخهٔ ۱٫۱٫۰ در فروشگاه کروم، بازبینی ۱۰ آذر ۱۴۰۵');
rect(s,654,248,546,278,C.dark,{radius:24});
text(s,'۱۷',680,271,494,132,{size:94,bold:true,color:C.green,align:'center'});
text(s,'کاربر در شمارنده عمومی',678,423,498,49,{size:19,color:C.white,align:'center'});
boldMetric(s,'۶','امتیاز ثبت‌شده',372,266,260);
boldMetric(s,'۵٫۰','میانگین امتیاز از ۵',80,266,270);
text(s,'گام بعدی، اندازه‌گیری اولین مقایسه و بازگشت در فرصت خرید بعدی است',80,547,1120,44,{size:18,color:C.body});
notes(s,['شمارندهٔ عمومی فروشگاه، شمار کاربران فعال یا سفارش نیست. تاریخ مشاهده در دانشنامه ۱۰ آذر و در ارائهٔ قبلی ۹ آذر ثبت شده است.'],[kb,store]);
}
{
const s=body('مدل درآمدی','پیکو از خرید ارجاعیِ تأییدشده کمیسیون می‌گیرد','مقایسه برای خریدار رایگان است و خرید در سایت فروشنده انجام می‌شود');
cards(s,[['خریدار','پیشنهادها را رایگان می‌بیند','و فروشنده را انتخاب می‌کند.'],['فروشنده','بازدید خریدارِ در حال بررسی','یک کالای مشخص را دریافت می‌کند.'],['پیکو','از سفارش ارجاعیِ واجد شرایط','پس از تأیید کمیسیون می‌گیرد.']],{accent:2,h:260});
text(s,'معیار سنجش، نرخ تأیید سفارش، کمیسیون خالص و هزینهٔ خدمت‌رسانی است',80,547,1120,44,{size:17,color:C.body});
notes(s,['رقم سفارش، کمیسیون محقق‌شده و سودآوری هنوز مستند نیست. کلیک، سفارش ثبت‌شده و تأیید نهایی را جدا بسنجید.'],[kb,store]);
}
{
const s=body('رقابت','تمایز پیکو با اعتبار پیشنهاد سنجیده می‌شود','معیار مشترک، زمان تا پیشنهاد معتبر، تطبیق مدل و همخوانی قیمت مقصد است');
const data=[['ترب و ایمالز','جست‌وجوی کالا و مرور پیشنهادهای فروشندگان'],['تربچه','مقایسه در صفحهٔ محصول و پیگیری قیمت'],['پرایزو','سنجش قیمت فعلی در برابر سابقهٔ قیمت'],['پیکو','مقایسه در صفحهٔ خرید و ارجاع به پیشنهاد فروشنده']];
const t=s.tables.add({rows:5,columns:2,left:80,top:246,width:1120,height:316,columnWidths:[810,310],values:[['تجربهٔ اصلی خریدار','گزینه'],...data.map(([a,b])=>[b,a])]});
for(let i=0;i<5;i++){
 t.rows[i].height=i===0?54:64;
 for(let j=0;j<2;j++){
  const cell=t.getCell(i,j);
  cell.fill=i===0?C.deep:i===4?C.soft:(i%2?C.paper:C.white);
  cell.text.style={typeface:font,fontFamily:font,fontSize:'18pt',bold:i===0||j===1,color:i===0?C.white:C.ink,alignment:'right',verticalAlignment:'middle'};
 }
}
notes(s,['برتری پیکو در آزمون هم‌زمان هنوز سنجیده نشده است. کالا، زمان و شرایط فروش را در آزمون ثابت نگه داریم.'],['https://torob.com/','https://emalls.ir/','https://torobcheapp.ir/articles/torobche-0-3-9','https://prizoai.ir/']);
}
{
const s=body('ورود به بازار','جذب اولیه از یک مقایسهٔ واقعی شروع می‌شود','معیار اولیهٔ هر کانال، رسیدن خریدار به اولین مقایسهٔ مستقل است');
bands(s,[['فروشگاه کروم','تبدیل بازدید صفحهٔ معرفی','به نصب افزونه را بسنجیم.'],['محتوای دمو','از یک کالای مشخص شروع کنیم','و مسیر تا فروشنده را نشان دهیم.'],['جامعه‌های خرید','خریدارانی را دعوت کنیم','که در آستانهٔ خرید واقعی‌اند.']],{top:236,yGap:90});
text(s,'مسیر سنجش از نصب تا بررسی یک پیشنهاد در سایت فروشنده ادامه دارد',80,547,1120,44,{size:17,color:C.body});
notes(s,['برای هر نرخ، بازه، اندازهٔ نمونه و مخرج را ثبت کنید. کلیک، سفارش تأییدشده و بازگشت سه رفتار جداگانه‌اند.']);
}
{
const s=body('نقشهٔ راه سه‌ماهه','کیفیت مقایسه پیش از جذب گسترده سنجیده می‌شود','برنامهٔ پیشنهادی برای سنجش محصول، استفادهٔ مستقل و کانال‌های توزیع');
timeline(s,[['ماه اول','خط مبنای دقت مدل، قیمت','و لینک را ثبت کنیم.'],['ماه دوم','مسیر استفادهٔ مستقل را ببینیم','و موانع پرتکرار را رفع کنیم.'],['ماه سوم','کانال‌ها را مقایسه کنیم و','ارجاع و بازگشت را بسنجیم.']]);
notes(s,['آستانه‌ها پس از ثبت خط مبنا تعیین می‌شوند. در ماه سوم، سفارش تأییدشده را در حد دادهٔ قابل‌دسترسی دنبال می‌کنیم.']);
}
{
const s=body('چشم‌انداز رشد','پیکو می‌خواهد مرجع بررسی قیمت پیش از خرید شود');
rect(s,80,217,522,377,C.soft,{radius:24});
art(s,'lounge',80,217,522,377);
stacked(s,[['پیش از خرید','تاریخچهٔ قیمت مدل و هشدار افت'],['هنگام پرداخت','آزمودن کد تخفیف با اجازهٔ خریدار'],['پس از خرید','کش‌بک برای خریدهای واجد شرایط']],{x:625,y:222,w:575,h:60,gap:48});
text(s,'مسیر گسترش دسترسی، وب، اپ و مرورگرهای دیگر',624,547,576,31,{size:15,color:C.forest,bold:true});
notes(s,['قابلیت‌های اسلاید در نقشهٔ راه قرار دارند. زمان عرضه و مدل اجرایی کش‌بک هنوز تعیین نشده‌اند.'],[kb,...(pin.lounge?['تصویر نمونه: '+refs.lounge]:[])]);
}
{
const s=body('تیم','پیکو در این مرحله یک بنیان‌گذار دارد');
rect(s,80,214,520,378,C.soft,{radius:24});
art(s,'window',80,214,520,378);
stacked(s,[['راهبری و توسعه','بنیان‌گذار محصول، توسعه و انتشار را پیش می‌برد.'],['شناخت تجربهٔ کاربر','چند تست‌کننده در بررسی اولیه همراهی کردند.'],['همکاری در فاز بعد','نقش‌ها براساس نیازهای تطبیق و سنجش تعیین می‌شوند.']],{x:620,y:228,w:580,h:62,gap:47});
notes(s,['تصویر اسلاید نمونهٔ طراحی است. افراد تیم را معرفی نمی‌کند.'],[kb,...(pin.window?['تصویر نمونه: '+refs.window]:[])]);
}
{
const s=body('برنامهٔ سرمایه‌گذاری','بودجه به هزینهٔ اجرای فاز سه‌ماهه گره می‌خورد','سه اولویت پیشنهادی برای هزینه‌گذاری');
rect(s,80,237,366,337,C.soft,{radius:24});
art(s,'rails',80,237,366,337);
stacked(s,[['محصول','بهبود تطبیق مدل، قیمت و مقصد فروشنده'],['سنجش و زیرساخت','ثبت مسیر نصب تا اولین مقایسه و سفارش تأییدشده'],['توزیع','آزمایش جذب و هزینهٔ رسیدن کاربر به اولین مقایسه']],{x:470,y:244,w:730,h:54,gap:44});
text(s,'مبلغ، شیوهٔ تأمین مالی و مدت پوشش هزینه‌ها پس از بودجه‌بندی مشخص می‌شوند',470,552,730,31,{size:13,color:C.muted});
notes(s,['مبلغ یا شرایط سرمایه‌گذاری هنوز تعیین نشده است. برای جلسهٔ دوم، تخمین هزینه و خروجی تحویل هر فعالیت مرور می‌شود.'],[kb,...(pin.rails?['تصویر نمونه: '+refs.rails]:[])]);
}
{
const s=newHero();
rect(s,56,53,1168,614,C.deep,{radius:35});
rect(s,80,77,1120,566,C.dark,{radius:29});
rect(s,580,207,120,4,C.green,{radius:2});
pic(s,logo,600,108,80,80,{png:true,fit:'contain',alt:'نشان پیکو'});
text(s,'جلسهٔ دوم',185,226,910,104,{size:63,bold:true,color:C.white,align:'center',name:'Title'});
text(s,'دموی پیکو و مرور برنامه و بودجهٔ سه‌ماهه',153,345,974,60,{size:25,color:C.mint,align:'center',name:'Subtitle'});
rect(s,535,462,210,2,C.forest);
text(s,'piqoo.ir',210,492,860,48,{size:20,bold:true,color:C.white,align:'center'});
text(s,'hossienkordipour@gmail.com',210,552,860,42,{size:16,color:C.mint,align:'center'});
notes(s,['در جلسهٔ بعد، یک مسیر خرید را به شکل زنده نشان می‌دهیم و دربارهٔ هزینهٔ فاز بعد و معیارهای عبور از اعتبارسنجی صحبت می‌کنیم.'],[kb,'https://piqoo.ir/']);
}
const draft=dir+'/candidate.pptx';
await (await PresentationFile.exportPptx(p)).save(draft);
console.log(JSON.stringify({draft,slides:p.slides.items.length,pins:Object.keys(pin),fontPolicy}));
for(const [i,s] of p.slides.items.entries()){
 try{
  const png=await p.export({slide:s,format:'png',scale:0.66});
  await fs.writeFile(dir+'/slide-'+String(i+1).padStart(2,'0')+'.png',new Uint8Array(await png.arrayBuffer()));
 }catch(e){console.warn('Preview '+(i+1)+': '+e.message)}
}
