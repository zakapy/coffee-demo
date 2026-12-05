/* Общее ядро: данные кофейни, пароли, TOTP, QR. Подключается в гостевом приложении и в обеих панелях. */
const SHOP_KEY='bezpovoda_shop_v3',GUEST_KEY='bezpovoda_guest_v2';
const SHOP_FIELDS=['groups','cats','items','mods','bonus','banner','orders','nextId','staff','breaks','brk','log','admin','base','week','live','demoStaff','kitchen','pause','pauses','clients'];
const GUEST_FIELDS=['favs','cart','user','mine'];

const ML=(ms,ps,alts)=>ms.map((m,i)=>({l:m+' мл',p:ps[i],...(alts?{alt:alts[i]}:{})}));
const V1=(p,l)=>[{l:l||'',p}];
function seedShop(){
  const I=[];let id=0;
  const add=(c,n,img,d,vs,x={})=>I.push({id:++id,img:'img/'+img+'.jpg',c,n,a:'croissant',d,vs,on:1,ch:[],...x});
  /* Кофе */
  add('Кофе','Эспрессо','esp','Короткий, плотный, с золотистой кремой',ML([30],[130]),{a:'espresso'});
  add('Кофе','Доппио','esp2','Двойная порция эспрессо',ML([60],[180]),{a:'espresso'});
  add('Кофе','Американо','amer','Эспрессо, разведённый горячей водой',ML([180,250,350],[180,220,280]),{a:'americano'});
  add('Кофе','Латте','latte','Мягкий кофе с большим количеством молока',ML([250,350,450],[230,300,370],[250,350,420]),{a:'latte',alt:1});
  add('Кофе','Капучино','cap','Плотная молочная пена и насыщенный эспрессо',ML([250,350,450],[230,300,370],[250,350,420]),{a:'cap',alt:1});
  add('Кофе','Флэт Уайт','flat','Двойной эспрессо и бархатное молоко',ML([250,350],[250,300],[270,370]),{a:'latte',alt:1});
  add('Кофе','Раф','raf','Нежный кофе со сливками и ванилью',ML([250,350,450],[280,370,450]),{a:'raf'});
  add('Кофе','Мокачино','mocha','Эспрессо, шоколад и молоко',ML([250,350],[220,270]),{a:'cocoa'});
  /* Авторский кофе */
  add('Авторский кофе','Карамельный маккиато','macch','Эспрессо, молоко и карамельный соус',ML([350],[400]),{a:'raf'});
  add('Авторский кофе','Латте вишневый взрыв','cherry','Латте с вишнёвым сиропом',ML([350],[400]),{a:'iced'});
  add('Авторский кофе','Кленовый капучино','maple','Капучино с кленовым сиропом',ML([350],[420]),{a:'cap'});
  add('Авторский кофе','Сырный латте','cheese','Латте с нежной сырной пенкой',ML([350],[400]),{a:'latte'});
  add('Авторский кофе','Раф Орео','oreo','Раф со сливками и печеньем Орео',ML([350],[480]),{a:'raf'});
  add('Авторский кофе','Кокосовый раф','coconut','Раф на кокосовых сливках',ML([350],[480]),{a:'raf'});
  /* Матча латте */
  add('Матча латте','Матча латте классическая','matcha','Японская матча и молоко',ML([250,350],[250,320]),{a:'matcha'});
  add('Матча латте','Матча латте розовая сакура','matcha2','Матча со вкусом сакуры',ML([250,350],[270,340]),{a:'matcha'});
  add('Матча латте','Матча латте зелёная фисташка','matcha3','Матча с фисташкой',ML([250,350],[270,340]),{a:'matcha'});
  /* Чай */
  add('Чай','Листовой чай','sen','Листовой чай в ассортименте',ML([450],[250]),{a:'sencha',hint:'Какой сорт чая вы хотите?'});
  add('Чай','Облепиховый','tea','Чай с облепихой',ML([450],[350]),{a:'tea'});
  add('Чай','Ягодный','teaberry','Чай с ягодами',ML([450],[380]),{a:'tea'});
  add('Чай','Имбирно-медовый','apple','Чай с имбирём и мёдом',ML([450],[350]),{a:'tea'});
  add('Чай','Брусничный','tealingon','Чай с брусникой',ML([450],[400]),{a:'tea'});
  /* Горячие напитки */
  add('Горячие напитки','Пунш апельсин-маракуйя','punch','Горячий пунш из апельсина и маракуйи',ML([450],[380]),{a:'tea'});
  add('Горячие напитки','Глинтвейн','mulled','Согревающий напиток со специями',ML([450],[350]),{a:'tea'});
  add('Горячие напитки','Горячий шоколад','cocoa','Густой горячий шоколад',ML([250,350],[250,340],[270,370]),{a:'cocoa',alt:1});
  add('Горячие напитки','Какао','cocoa2','Классическое какао',ML([250,350],[230,300]),{a:'cocoa'});
  add('Горячие напитки','Детский латте','kids','Мягкий молочный латте для детей',ML([250,350],[150,200]),{a:'latte'});
  /* Новогоднее предложение */
  add('Новогоднее','Капучино «Ромовая бабка»','ny_rum','Эспрессо, молоко, тёмный б/а ром, сироп бейлиз, миндальные лепестки',V1(450),{a:'cap'});
  add('Новогоднее','Латте «Медовик»','ny_honey','Эспрессо, молоко, сироп мёд, сырная шапочка, медовая крошка',V1(480),{a:'latte'});
  add('Новогоднее','Раф «Чёрный лес»','ny_blackf','Эспрессо, сливки, сироп вишня, топпинг шоколад, тёмный какао',V1(480),{a:'raf'});
  add('Новогоднее','Клюквенный чай','ny_cran','Клюква, чай чёрный, пюре клюквы',V1(400),{a:'tea'});
  add('Новогоднее','Яблочный чай','ny_apple','Зелёное яблоко, чай чёрный, мёд',V1(400),{a:'tea'});
  add('Новогоднее','Чай смородина-черника','ny_currant','Пюре смородина, сироп черника, лимон, чай чёрный',V1(400),{a:'tea'});
  /* Завтраки */
  add('Завтраки','Домашний завтрак','food_home','Глазунья, омлет или скрэмбл из 2 яиц на выбор, бекон, сосиски, черри, салат, тосты',V1(550),{ch:[{k:'egg',t:'Яйца',v:['Глазунья','Омлет','Скрэмбл']}]});
  add('Завтраки','Шакшука','food_shakshuka','Глазунья из 3 яиц, перец, томаты, специи, сулугуни, тосты',V1(570));
  add('Завтраки','Омлет со сливочным сыром и ветчиной','food_omelet','Омлет из 2 яиц, творожный сыр, ветчина, черри, салат, тосты',V1(570));
  add('Завтраки','Омлет со слабосолёной форелью','omel2','Омлет из 2 яиц, слабосолёная форель, крем-чиз, авокадо, черри, салат, тосты',V1(600));
  add('Завтраки','Горячий сэндвич','food_hot_sandwich','Яичница, тосты, курица или ветчина, томаты, маринованные огурчики, сыр, соус горчичный',V1(520),{ch:[{k:'meat',t:'Начинка',v:['Курица','Ветчина']}]});
  add('Завтраки','Творожные сырники','food_syrniki','Порция из 3 сырников со сметаной и топпингом на выбор',V1(350),{hint:'Какой топпинг вы хотите?'});
  /* Паста */
  add('Паста','Том Ям с красной рыбой','tom','Спагетти, форель, соус Том Ям, черри, сливки, сыр',V1(600));
  add('Паста','Болоньезе','food_bolognese','Спагетти, куриный фарш, томатный соус болоньезе, сыр',V1(480));
  add('Паста','С креветками в сливочном соусе','food_shrimp','Спагетти, креветки, томаты, сливочный соус, сыр',V1(530));
  add('Паста','Карбонара','carb','Спагетти, бекон, сливки, желток, сыр',V1(450));
  /* Боулы и салаты */
  add('Боулы и салаты','Боул с курицей или креветкой','bowl1','Куриная грудка или креветки, брокколи, черри, кускус, айсберг, огурец, ореховый соус',V1(460),{ch:[{k:'prot',t:'Белок',v:['Курица','Креветки']}]});
  add('Боулы и салаты','Боул с рыбой','bowl2','Слабосолёная форель, болгарский перец, черри, кускус, айсберг, огурец, ореховый соус',V1(500));
  add('Боулы и салаты','Цезарь с курицей','cae1','Куриная грудка (или с беконом), черри, салат, яйцо варёное, сухарики, соус Цезарь',[{l:'С курицей',p:450},{l:'С курицей и беконом',p:470}],{vt:'Вариант'});
  add('Боулы и салаты','Цезарь с креветками','cae2','Обжаренные креветки, черри, салат, яйцо варёное, сухарики, соус Цезарь',V1(480));
  /* Венские вафли */
  add('Венские вафли','Вафля с курицей и беконом','wf1','Венская вафля, куриная грудка, бекон, ялтинский лук, томаты, салат, сыр, соус Цезарь',V1(540));
  add('Венские вафли','Вафля с форелью','wf2','Венская вафля, слабосолёная форель, яйцо пашот, огурец, салат, сыр, соус ореховый',V1(590));
  add('Венские вафли','Вафля с карамельным соусом и мороженым','wf3','Венская вафля, мороженое, карамельный соус',V1(430));
  /* Сэндвичи и десерты: фото есть, цены пока не заданы, разделы скрыты у гостей (включаются в админке) */
  add('Сэндвичи','Сэндвич с ветчиной','sw_ham','',V1(0),{a:'croissant'});
  add('Сэндвичи','Сэндвич с курицей','sw_chicken','',V1(0),{a:'croissant'});
  add('Сэндвичи','Сэндвич с тунцом','sw_tuna','',V1(0),{a:'croissant'});
  add('Сэндвичи','Клаб сэндвич','sw_club','',V1(0),{a:'croissant'});
  add('Сэндвичи','Чиабатта','sw_ciabatta','',V1(0),{a:'croissant'});
  add('Сэндвичи','Ролл с рыбой','sw_roll','',V1(0),{a:'croissant'});
  add('Сэндвичи','Круассан с омлетом и беконом','sw_croissant','',V1(0),{a:'croissant'});
  add('Десерты','Кейк бокс «Дубайский»','cake_dubai','',V1(0),{a:'cake'});
  add('Десерты','Кейк бокс «Красный бархат»','cake_velvet','',V1(0),{a:'cake'});
  add('Десерты','Кейк бокс «Фисташка-малина»','cake_pistachio','',V1(0),{a:'cake'});
  add('Десерты','Кейк бокс «Чёрный лес»','cake_blackforest','',V1(0),{a:'cake'});
  return {
    groups:['Напитки','Еда','Новогоднее'],
    cats:[
      {n:'Кофе',g:'Напитки',o:['var','milk','syrup','sugar','extra'],on:1},
      {n:'Авторский кофе',g:'Напитки',o:['var','syrup','sugar','extra'],on:1},
      {n:'Матча латте',g:'Напитки',o:['var','syrup','sugar','extra'],on:1},
      {n:'Чай',g:'Напитки',o:['var','syrup','sugar','extra'],on:1},
      {n:'Горячие напитки',g:'Напитки',o:['var','milk','syrup','sugar','extra'],on:1},
      {n:'Завтраки',g:'Еда',o:['var','extra'],on:1,kitchen:1},
      {n:'Паста',g:'Еда',o:['var'],on:1,kitchen:1},
      {n:'Боулы и салаты',g:'Еда',o:['var'],on:1,kitchen:1},
      {n:'Венские вафли',g:'Еда',o:['var'],on:1,kitchen:1},
      {n:'Сэндвичи',g:'Еда',o:['var'],on:0},
      {n:'Десерты',g:'Еда',o:['var'],on:0},
      {n:'Новогоднее',g:'Новогоднее',o:['var','sugar','extra'],on:1,season:1}
    ],
    items:I,
    mods:{
      altMilks:['Овсяное','Миндальное','Кокосовое'],
      syrups:['Карамель','Ваниль','Фундук','Солёная карамель','Лаванда','Кокос'],syrupP:50,
      extras:[
        {id:'honey',n:'Мёд',p:50,cats:['Кофе','Авторский кофе','Матча латте','Чай','Горячие напитки','Новогоднее']},
        {id:'lemon',n:'Лимон',p:30,cats:['Чай','Горячие напитки','Новогоднее']},
        {id:'marsh',n:'Маршмеллоу',p:30,only:[25,26,27]},
        {id:'egg',n:'Яйцо',p:60,only:[34,35,36,37,38]},
        {id:'bacon',n:'Бекон',p:180,only:[34,35,36,37,38]},
        {id:'sausage',n:'Сосиски',p:150,only:[34,35,36,37,38]},
        {id:'trout',n:'Форель с/с',p:250,only:[34,35,36,37,38]},
        {id:'shrimp',n:'Креветки',p:200,only:[34,35,36,37,38]},
        {id:'cheese',n:'Сыр',p:50,only:[34,35,36,37,38]},
        {id:'toast',n:'Тост',p:30,only:[34,35,36,37,38]}
      ]
    },
    kitchen:{limit:true,from:9,to:17},
    bonus:{rates:[5,7,10],thresholds:[0,3000,8000],names:['Зерно','Эспрессо','Мокко'],maxPay:50,welcome:100,birthday:100},
    banner:{t:'Новогоднее предложение',s:'Ромовая бабка, медовик и чай с клюквой',item:29},
    orders:[],nextId:101,
    staff:[],breaks:[],brk:{count:2,minutes:30},log:[],admin:null,pause:null,pauses:[],clients:{},
    base:{'Капучино':560,'Латте':450,'Американо':120,'Раф':210,'Флэт Уайт':140,'Мокачино':95,'Карамельный маккиато':80,'Матча латте классическая':70,'Облепиховый':85,'Глинтвейн':60,'Домашний завтрак':90,'Шакшука':75,'Карбонара':65,'Цезарь с курицей':55,'Вафля с карамельным соусом и мороженым':40},
    week:[41200,38500,45100,52300,61800,74200,0],
    live:0
  };
}
/* ---------- расчёт цен: общий для приложения гостя и панелей ---------- */
const catOf=(S,n)=>S.cats.find(c=>c.n==n)||{o:[]};
const itemOf=(S,id)=>S.items.find(i=>i.id==id);
const varOf=(it,l)=>it.vs[l.vi]||it.vs[0];
const minPrice=it=>Math.min(...it.vs.map(v=>v.p));
function extrasFor(S,it){if(!catOf(S,it.c).o.includes('extra'))return [];return S.mods.extras.filter(e=>e.only?e.only.includes(it.id):(e.cats||[]).includes(it.c))}
function altDelta(it,l){const v=varOf(it,l);return it.alt&&v.alt!=null?v.alt-v.p:0}
function newLine(it){const ch={};(it.ch||[]).forEach(g=>ch[g.k]=0);return {iid:it.id,vi:0,milk:-1,syr:[],sugar:0,ex:[],ch,note:'',qty:1}}
function lineOpts(S,l){
  const it=itemOf(S,l.iid);if(!it)return null;
  const o=catOf(S,it.c).o,v=varOf(it,l),r=[];
  if(v.l)r.push({t:v.l,p:v.p-it.vs[0].p});
  if(o.includes('milk')&&it.alt&&l.milk>=0&&S.mods.altMilks[l.milk])r.push({t:'Молоко: '+S.mods.altMilks[l.milk].toLowerCase(),p:altDelta(it,l)});
  (it.ch||[]).forEach(g=>r.push({t:g.t+': '+g.v[l.ch[g.k]||0].toLowerCase(),p:0}));
  if(o.includes('syrup'))l.syr.forEach(i=>{if(S.mods.syrups[i])r.push({t:'Сироп: '+S.mods.syrups[i].toLowerCase(),p:S.mods.syrupP})});
  if(o.includes('sugar')&&l.sugar>0)r.push({t:'Сахар: '+l.sugar+' '+(l.sugar==1?'ложка':'ложки'),p:0});
  const ex=extrasFor(S,it);
  l.ex.forEach(id=>{const e=ex.find(x=>x.id==id);if(e)r.push({t:e.n,p:e.p})});
  return r;
}
function unitPrice(S,l){const it=itemOf(S,l.iid);return it?it.vs[0].p+(lineOpts(S,l)||[]).reduce((a,x)=>a+x.p,0):0}
function kitchenOpen(S,now){const k=S.kitchen;if(!k||!k.limit)return true;const d=now?new Date(now):new Date();const h=d.getHours()+d.getMinutes()/60;return h>=k.from&&h<k.to}
const groupOf=(S,n)=>(S.cats.find(c=>c.n==n)||{}).g;
const catClosed=(S,n)=>!!catOf(S,n).kitchen&&!kitchenOpen(S);
const seedGuest=()=>({favs:[],cart:[],user:null,mine:[]});
function pick(o,keys){const r={};keys.forEach(k=>{if(o[k]!==undefined)r[k]=o[k]});return r}
function readJSON(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function loadShop(){const s=readJSON(SHOP_KEY),d=seedShop();return s?{...d,...s}:d}
function saveShop(S){try{localStorage.setItem(SHOP_KEY,JSON.stringify(pick(S,SHOP_FIELDS)))}catch(e){}}
function loadGuest(){return {...seedGuest(),...(readJSON(GUEST_KEY)||{})}}
function saveGuest(S){try{localStorage.setItem(GUEST_KEY,JSON.stringify(pick(S,GUEST_FIELDS)))}catch(e){}}
/* изменить общие данные: перечитать, применить, записать */
function shopMut(fn){const S=loadShop();const r=fn(S);saveShop(S);return r}
/* приостановка приёма заказов: S.pause = текущая остановка (или null), S.pauses = история для владельца */
const PAUSE_REASONS=['Авария или поломка оборудования','Нет электричества или воды','Чрезвычайная ситуация','Срочная уборка','Другое'];
function setPause(on,by,reason,note){
  return shopMut(x=>{
    x.pauses=x.pauses||[];const t=Date.now();
    if(on){
      if(x.pause)return false;
      const e={id:t,t,by,reason,note:note||'',end:null,endBy:''};
      x.pauses.unshift(e);x.pauses=x.pauses.slice(0,100);x.pause={id:t,t,by,reason,note:e.note};
      logAct(x,by,'Приём заказов приостановлен: '+reason+(note?' ('+note+')':''));return true;
    }
    if(!x.pause)return false;
    const e=x.pauses.find(p=>p.id==x.pause.id);if(e){e.end=t;e.endBy=by}
    x.pause=null;logAct(x,by,'Приём заказов возобновлён');return true;
  });
}
const fmtDur=ms=>{const m=Math.max(1,Math.round(ms/60000));return m<60?m+' мин':Math.floor(m/60)+' ч '+(m%60?m%60+' мин':'')};
function logAct(S,who,text){S.log.unshift({t:Date.now(),who,text});S.log=S.log.slice(0,80)}

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rub=n=>Math.round(n).toLocaleString('ru-RU')+' ₽';
const hm=t=>new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const ago=t=>{const m=Math.floor((Date.now()-t)/60000);return m<1?'только что':m+' мин назад'};
const dayKey=()=>new Date().toLocaleDateString('sv');

/* ---------- пароли и 2FA (WebCrypto) ---------- */
const b64e=u=>btoa(String.fromCharCode(...u));
const b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const newSalt=()=>b64e(rnd(16));
async function hashPw(pw,salt){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:b64d(salt),iterations:150000,hash:'SHA-256'},k,256);
  return b64e(new Uint8Array(bits));
}
async function makeCred(pw){const salt=newSalt();return {salt,hash:await hashPw(pw,salt)}}
async function checkPw(pw,cred){return !!cred&&(await hashPw(pw,cred.salt))===cred.hash}
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(bytes){let bits=0,val=0,out='';for(const b of bytes){val=(val<<8)|b;bits+=8;while(bits>=5){out+=B32[(val>>>(bits-5))&31];bits-=5}}if(bits>0)out+=B32[(val<<(5-bits))&31];return out}
function b32dec(s){s=s.replace(/[\s=]/g,'').toUpperCase();let bits=0,val=0;const out=[];for(const ch of s){const i=B32.indexOf(ch);if(i<0)continue;val=(val<<5)|i;bits+=5;if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8}}return new Uint8Array(out)}
const newTotpSecret=()=>b32enc(rnd(20));
async function hotp(key,counter){
  const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-1'},false,['sign']);
  const buf=new ArrayBuffer(8),dv=new DataView(buf);dv.setUint32(0,Math.floor(counter/4294967296));dv.setUint32(4,counter>>>0);
  const h=new Uint8Array(await crypto.subtle.sign('HMAC',k,buf)),o=h[19]&15;
  const n=((h[o]&127)<<24)|(h[o+1]<<16)|(h[o+2]<<8)|h[o+3];
  return String(n%1000000).padStart(6,'0');
}
async function totpAt(secret,ms){return hotp(b32dec(secret),Math.floor(ms/30000))}
async function totpMatch(secret,code,now){
  code=String(code||'').replace(/\s/g,'');if(!/^\d{6}$/.test(code))return -1;
  const c=Math.floor((now||Date.now())/30000),key=b32dec(secret);
  for(const d of [-1,0,1])if(await hotp(key,c+d)===code)return c+d;
  return -1;
}
const verifyTotp=async(secret,code,now)=>(await totpMatch(secret,code,now))>=0;
const otpUri=(login,secret,issuer)=>`otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(login)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
function qrSvgOf(text,cell){const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:cell||5,margin:2,scalable:true})}
function genPassword(){const a='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';return Array.from(rnd(12),b=>a[b%a.length]).join('')}
function backupCodes(){return Array.from({length:8},()=>Array.from(rnd(8),b=>'0123456789'[b%10]).join(''))}

/* ---------- защита от подбора: блокировка после неудачных попыток ---------- */
function lockState(name){const s=readJSON('bz_lock_'+name)||{n:0,until:0};return s}
function lockLeft(name){const s=lockState(name);return Math.max(0,Math.ceil((s.until-Date.now())/1000))}
function lockFail(name){const s=lockState(name);s.n++;if(s.n>=5){s.until=Date.now()+Math.min(900000,60000*Math.pow(2,s.n-5));}try{localStorage.setItem('bz_lock_'+name,JSON.stringify(s))}catch(e){}}
function lockReset(name){try{localStorage.removeItem('bz_lock_'+name)}catch(e){}}
