const ink='#1b1d1b', paper='#fff6df'
const path=(d,c='none')=>`<path d="${d}" fill="${c}"/>`
const box=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const group=(x,y,a,s,d)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${d}</g>`
const face=(y,s=0.8)=>group(0,y,0,s,'<use href="#face"/>'+path('M-16 0Q0 24 16 0'))
const star=(x,y)=>group(x,y,0,.7,path('M0 -25Q3 -3 23 0Q3 3 0 25Q-3 3 -23 0Q-3 -3 0 -25','#ffd354'))
function theme(color,bg,top,mid,base){
 return {color,bg,art:group(513,345,-8,1,base)+group(526,192,7,1,mid)+group(512,39,-7,1,top)+star(370,113)+star(386,249)}
}
const parcel=box(-109,-72,218,156,20,'#ffc079')+path('M-108 -31H108M-24 -72V-9L0 -22L24 -9V-72',paper)+face(28)
const bag=path('M-92 -41H92L104 57Q104 81 80 81H-80Q-104 81 -104 57Z','#ff6d79')+path('M-45 -21V-43A45 45 0 0 1 45 -43V-21')+face(24)
const tag=path('M-114 -14L-58 -61Q-49 -68 -31 -68H89Q110 -68 110 -46V46Q110 68 89 68H-37Q-50 68 -60 59L-114 14Z','#ffdc69')+dot(-76,0,10,paper)+group(19,0,0,1,path('M-33 35L33 -35')+dot(-28,-20,14,paper)+dot(28,20,14,paper))
const pad=path('M-106 49L-89 -35Q-76 -82 -29 -55H29Q76 -82 89 -35L106 49Q108 94 67 70L34 38H-34L-67 70Q-108 94 -106 49Z','#ad96ff')+path('M-68 -12H-38M-53 -27V3')+dot(48,-6,8,'#ff8591')+dot(69,-23,8,'#ffdc69')+face(11,.43)
const phones=path('M-90 25V-6A90 90 0 0 1 90 -6V25H69V-6A69 69 0 0 0 -69 -6V25Z','#77bbff')+[-104,50].map(x=>box(x,-13,54,86,22,'#6f91ee')+box(x+12,-14,30,87,14,'#badfff')).join('')
const camera=box(-99,-63,198,134,24,'#7ae0d5')+box(-68,-46,48,20,8,paper)+dot(28,10,49,ink)+dot(28,10,35,'#698ceb')+dot(16,-1,10,paper)
const apple=path('M0 -45C-128 -111 -92 109 0 74C92 109 128 -111 0 -45Z','#ff7365')+path('M0 -44Q-2 -67 -14 -77M-2 -57Q8 -98 52 -86Q43 -52 -2 -57Z','#94d859')+face(10)
const basket=path('M-105 -23H105L86 67Q82 82 65 82H-65Q-82 82 -86 67Z','#87d791')+box(-114,-42,228,27,12,'#bcf596')+path('M-67 -29L-22 -80M67 -29L22 -80')+face(20)
const bread=box(-99,-64,198,132,62,'#ffc867')+path('M-45 -60L-56 -33M0 -63L-11 -36M45 -60L34 -33')+face(12)
const book=(y,c)=>group(0,y,0,1,path('M91 -30H-70A30 30 0 0 0 -70 30H91V17H-70A17 17 0 0 1 -70 -17H91Z',c)+path('M81 -17H-70A17 17 0 0 0 -70 17H81Q72 0 81 -17Z',paper)+path('M27 -16V32L39 23L51 32V-16','#ff8469'))
const open=path('M0 -42Q-54 -77 -107 -53V64Q-44 42 0 76Q44 42 107 64V-53Q54 -77 0 -42Z','#8de5cc')+path('M0 -30Q-45 -63 -94 -43V46Q-40 30 0 63Q40 30 94 46V-43Q45 -63 0 -30V63',paper)+group(-47,0,0,.5,face(0))+group(47,0,0,.5,face(0))
const reader=box(-82,-76,164,152,16,'#44b9ad')+box(-70,-64,140,109,8,paper)+path('M-46 -24H46M-46 -4H46M0 16H46')+dot(0,60,6,paper)
const film=box(-97,-62,194,132,16,'#424055')+box(-78,-43,156,94,10,'#ffb341')+path('M-16 -23V31L30 4Z',paper)+[-52,61].map(y=>[-70,-35,0,35,70].map(x=>box(x-8,y-4,16,8,2,paper)).join('')).join('')
const clap=box(-98,-32,196,110,14,'#ff995f')+group(-99,-52,-9,1,box(0,0,200,25,5,ink)+[12,63,114,165].map(x=>path('M'+x+' 0h24l-12 25h-24Z',paper)).join(''))+box(-99,-34,198,23,5,paper)+face(24)
const corn=Array.from({length:6},(_,i)=>dot(i*32-80,-29-(i%2)*16,25,'#ffde84')).join('')+path('M-102 -21H102L82 98H-82Z',paper)+path('M-64 -21L-53 96H-27L-34 -21ZM64 -21L53 96H27L34 -21Z','#ff725a')+face(14,.6)
const car=box(-99,5,37,60,14,ink)+box(62,5,37,60,14,ink)+path('M-93 -8L-73 -52Q-67 -68 -50 -68H50Q67 -68 73 -52L93 -8Z','#54dc96')+path('M-72 -9L-54 -50H54L72 -9Z',paper)+box(-110,-12,220,60,20,'#55d997')+dot(-79,15,12,'#ffeb90')+dot(79,15,12,'#ffeb90')+face(16,.64)
const pin=path('M0 81C-128 -25 -60 -79 0 -79C60 -79 128 -25 0 81Z','#50df96')+dot(0,-18,33,paper)
const map=path('M-96 -55L-32 -76L32 -55L96 -76V57L32 78L-32 57L-96 78Z','#95dbc9')+path('M-96 -21L32 21L96 -21V12L32 53L-96 11Z',paper)+path('M-32 -76V57M32 -55V78')
const audioBook=box(-77,-74,154,149,18,'#c7a6ff')+
 path('M-54 -72V73M36 -73V-31L49 -42L62 -31V-73','#ffbe65')+
 group(7,22,0,.7,face(0))
const listening=audioBook+group(0,-5,0,1.08,phones)
const player=box(-99,-67,198,144,24,'#ffb888')+
 [-3,-2,-1,0,1,2,3].map((x,i)=>{const h=[10,19,12,26,14,21,9][i];return path('M'+x*19+' '+(-26-h)+'v'+2*h)}).join('')+
 dot(0,32,28,paper)+path('M-6 20L11 32L-6 44Z',ink)+path('M-46 22L-61 32L-46 42ZM46 22L61 32L46 42Z',ink)
const credit=box(-107,-62,214,124,19,'#ffb075')+box(-84,-40,36,23,6,paper)+path('M48 -28H84')+face(22)
const server=y=>group(0,y,0,1,box(-93,-32,186,64,16,'#90c7ff')+dot(-68,0,8,'#75efa5')+path('M-42 0H-20')+group(34,0,0,.53,face(0)))
const cloud=path('M-68 57A39 39 0 0 1 -76 -21A51 51 0 0 1 19 -43Q66 -56 72 -14A36 36 0 0 1 68 57Z','#d4edff')+face(16)
const fast=dot(0,0,67,'#ff7789')+path('M14 -49L-30 6H-5L-14 49L31 -9H6Z','#ffde58')+path('M-109 -22H-80M-120 0H-86M-107 22H-79')
export const themes={
 namava:theme('#82d7ff','#132844',clap,player,corn),
 achareh:theme('#76dedc','#163649',parcel,path('M-96 -5L0 -86L96 -5V72H-96Z','#ff9869')+face(20),box(-42,-84,84,42,12,paper)+box(-105,-58,210,130,18,'#8dcfff')+path('M-103 -15H103')+face(18)),
 snappshop:theme('#71eeb0','#173831',bag,credit,parcel),
 digistyle:theme('#ffa0bb','#382235',tag,bag,parcel),
 asanpardakht:theme('#ff836b','#421f30',tag,credit,car),
 digipay:theme('#97aaff','#141c50',tag,credit,bag),
 parspack:theme('#65e0ef','#142f48',cloud,server(-33)+server(33),reader),
 rojashop:theme('#ff9bb4','#381924',bag,box(-39,-83,78,38,10,'#ffc86b')+box(-84,-44,168,122,34,'#ffa8b9')+face(12),parcel),
 janome:theme('#e6a3cf','#382342',parcel,path('M-100 -60H70Q95 -60 95 -35V64H43V-8H-65V10H-100Z','#c6a5ff')+path('M-82 10V42')+box(-109,53,218,25,9,'#ffb888')+group(0,-34,0,.52,face(0)),bag),
 ipooshstore:theme('#ffafcc','#42213c',parcel,path('M-34 -73Q0 -24 34 -73L81 -57L116 -6L76 18L60 1V80H-60V1L-76 18L-116 -6L-81 -57Z','#faa7cc')+face(17),bag),
 basalam:theme('#ffce78','#493124',bag,parcel,basket),
 snappfood:theme('#ff92cf','#451635',apple,box(-100,-15,200,83,40,'#ffb661')+box(-108,-28,216,40,20,'#a86238')+box(-108,-39,216,20,10,'#93d260')+path('M-100 -37C-94 -111 94 -111 100 -37Z','#ffcb71')+face(28),fast),
 atawich:theme('#ffce46','#451927',fast,box(-100,-15,200,83,40,'#ffb661')+box(-108,-28,216,40,20,'#a86238')+box(-108,-39,216,20,10,'#93d260')+path('M-100 -37C-94 -111 94 -111 100 -37Z','#ffcb71')+face(28),bread),
 tapsifood:theme('#ff986a','#392039',bread,box(-100,-15,200,83,40,'#ffb661')+box(-108,-28,216,40,20,'#a86238')+box(-108,-39,216,20,10,'#93d260')+path('M-100 -37C-94 -111 94 -111 100 -37Z','#ffcb71')+face(28),fast),
 snapppay:theme('#82d7ff','#132e54',bag,credit,tag),
 dartil:theme('#ff9966','#422235',parcel,credit,bag),
 netafraz:theme('#75cdff','#192941',server(-29)+server(36),cloud,reader),
 digikalajet:theme('#ff96bc','#421c3c',apple,fast,basket),
 filimomadrese:theme('#ffcd45','#183c55',film,listening,open),
 fidibo:theme('#c6a5ff','#302141',player,listening,open.replace('#8de5cc','#ff967f')),
 digikala:theme('#ff8794','#371f2b',parcel,bag,tag),
 masterkala:theme('#ffbe73','#23304a',phones,camera,parcel),
 technolife:theme('#99b7ff','#1d2748',camera,pad,phones),
 hyperstar:theme('#7fe3cc','#163d36',bag,apple,basket),
 okala:theme('#c6e963','#243520',bread,apple,basket),
 taaghche:theme('#72dfd1','#13383d',reader,open,book(-34,'#f88579')+book(26,'#61cdbf')),
 filimo:theme('#ffbf56','#402920',film,clap,corn),
 snapptrip:theme('#ff879e','#32223d',pin,box(-40,-89,80,40,12,paper)+box(-103,-65,206,142,24,'#ffb34e')+path('M-71 -65V77M71 -65V77')+face(5),map),
 maktabkhooneh:theme('#89bcff','#182948',player,open,book(-34,'#ffb74c')+book(26,'#849bfa')),
 tapsigarage:theme('#ffa56c','#273142',dot(0,0,80,ink)+dot(0,0,52,'#bcd7e2')+dot(0,0,18,paper),car.replace('#54dc96','#ff8948').replace('#55d997','#ff8948'),box(-40,-83,80,40,10,paper)+box(-104,-60,208,130,16,'#7bd2dd')+path('M-104 -18H104')+box(-16,-32,32,28,5,'#ffcc58')+face(28)),
 darukade:theme('#90caff','#16304e',box(-96,-57,192,114,52,'#98e4bd')+path('M0 -57V57')+face(7),box(-38,-86,76,45,12,paper)+box(-104,-63,208,139,25,'#88ded7')+path('M-12 -49H12V-33H28V-9H12V7H-12V-9H-28V-33H-12Z',paper)+face(38),box(-80,-75,160,150,22,paper)+box(-42,-84,84,28,8,'#ffc471')+path('M-48 -24H48M-48 0H12')+face(36)),
 tapsidoctor:theme('#76e3cd','#143645',box(-96,-57,192,114,52,'#ff977d')+path('M0 -57V57')+face(7),box(-38,-86,76,45,12,paper)+box(-104,-63,208,139,25,'#88ded7')+path('M-12 -49H12V-33H28V-9H12V7H-12V-9H-28V-33H-12Z',paper)+face(38),box(-80,-75,160,150,22,paper)+box(-42,-84,84,28,8,'#ffc471')+path('M-48 -24H48M-48 0H12')+face(36)),
 tavazo:theme('#c6da87','#283927',bag,path('M0 -88Q110 -25 83 44Q63 91 0 84Q-63 91 -83 44Q-110 -25 0 -88Z','#edb576')+path('M-28 -44L-46 -18M0 -58V-30M28 -44L46 -18')+face(20),basket),
 snappbox:theme('#48e5c1','#123539',map,parcel,pin),
 hamrah:theme('#65dbef','#103747',cloud,path('M-76 -82H33L81 -34V68Q81 82 66 82H-66Q-81 82 -81 68V-67Q-81 -82 -76 -82Z','#ffb451')+box(-53,-59,77,49,10,'#ffe599')+path('M-28 -59V-10M-2 -59V-10M-53 -35H-28M-2 -35H24')+face(34),phones),
 limoohost:theme('#fee348','#212643',cloud,server(-33)+server(36),fast),
 kermany:theme('#97e6a4','#183b35',bread,apple,basket),
 snappmarket:theme('#77eeaa','#143833',apple,basket,bread),
 snapp:theme('#65ea9b','#133529',map,car,pin)
}
