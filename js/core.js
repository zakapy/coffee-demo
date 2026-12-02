/* Общее ядро: данные кофейни, пароли, TOTP, QR. Подключается в гостевом приложении и в обеих панелях. */
const SHOP_KEY='bezpovoda_shop_v1',GUEST_KEY='bezpovoda_guest_v1';
const SHOP_FIELDS=['cats','items','mods','bonus','banner','orders','nextId','staff','breaks','brk','log','admin','base','week','live','demoStaff'];
const GUEST_FIELDS=['favs','cart','user','mine'];

function seedShop(){return {
  cats:[{n:'Кофе',o:['size','milk','syrup','sugar','shot']},{n:'Не кофе',o:['size','milk','syrup']},{n:'Чай',o:['size','syrup','sugar','extra']},{n:'Десерты',o:['extra']}],
  items:[
    {id:1,img:'img/cap.jpg',c:'Кофе',n:'Капучино',a:'cap',d:'Плотная молочная пена и насыщенный эспрессо',p:290,on:1},
    {id:2,img:'img/iced.jpg',c:'Кофе',n:'Айс латте',a:'iced',d:'Холодный кофе со льдом и мягким молоком',p:340,on:1},
    {id:3,img:'img/raf.jpg',c:'Кофе',n:'Раф ванильный',a:'raf',d:'Нежный кофе с ванилью и воздушными сливками',p:360,on:1},
    {id:4,img:'img/amer.jpg',c:'Кофе',n:'Американо',a:'americano',d:'Эспрессо, разведённый горячей водой',p:230,on:1},
    {id:5,img:'img/latte.jpg',c:'Кофе',n:'Латте',a:'latte',d:'Много молока и бархатная текстура',p:310,on:1},
    {id:6,img:'img/esp.jpg',c:'Кофе',n:'Эспрессо',a:'espresso',d:'Короткий, плотный, с золотистой кремой',p:160,on:1},
    {id:7,img:'img/cocoa.jpg',c:'Не кофе',n:'Какао с маршмеллоу',a:'cocoa',d:'Густое какао из бельгийского шоколада',p:280,on:1},
    {id:8,img:'img/matcha.jpg',c:'Не кофе',n:'Матча латте',a:'matcha',d:'Японский чай матча и молоко',p:340,on:1},
    {id:9,img:'img/lem.jpg',c:'Не кофе',n:'Цитрусовый лимонад',a:'lemonade',d:'Освежающий, со льдом и свежими фруктами',p:260,on:1},
    {id:10,img:'img/tea.jpg',c:'Чай',n:'Облепиховый',a:'tea',d:'Облепиха, имбирь и мёд',p:240,on:1},
    {id:11,img:'img/sen.jpg',c:'Чай',n:'Сенча',a:'sencha',d:'Классический японский зелёный чай',p:190,on:1},
    {id:12,img:'img/chz.jpg',c:'Десерты',n:'Чизкейк',a:'cake',d:'Нью-Йорк с ягодным соусом',p:310,on:1},
    {id:13,img:'img/cro.jpg',c:'Десерты',n:'Круассан',a:'croissant',d:'Слоёный, со сливочным кремом',p:180,on:1}
  ],
  mods:{
    sizes:[{id:'s',ml:300,p:0},{id:'m',ml:400,p:40},{id:'l',ml:500,p:80}],
    milks:[{id:'std',n:'Обычное',p:0},{id:'lf',n:'Безлактозное',p:40},{id:'oat',n:'Овсяное',p:60},{id:'alm',n:'Миндальное',p:70},{id:'coc',n:'Кокосовое',p:70}],
    syrups:['Карамель','Ваниль','Фундук','Солёная карамель','Лаванда','Кокос'],syrupP:40,shotP:60,
    extras:[{id:'lemon',n:'Лимон',p:0,cats:['Чай']},{id:'honey',n:'Мёд',p:30,cats:['Чай']},{id:'mint',n:'Мята',p:0,cats:['Чай']},{id:'warm',n:'Подогреть',p:0,cats:['Десерты']},{id:'ice',n:'Шарик мороженого',p:70,cats:['Десерты']}]
  },
  bonus:{rates:[5,7,10],thresholds:[0,3000,8000],names:['Зерно','Эспрессо','Мокко'],maxPay:50,welcome:100},
  banner:{t:'Сезонные новинки',s:'Зимние напитки уже в меню',item:3},
  orders:[],nextId:101,
  staff:[],breaks:[],brk:{count:2,minutes:30},log:[],admin:null,
  base:{'Капучино':560,'Латте':450,'Американо':120,'Раф ванильный':210,'Айс латте':140,'Круассан':180,'Чизкейк':95,'Сенча':60,'Облепиховый':85},
  week:[41200,38500,45100,52300,61800,74200,0],
  live:0
}}
const seedGuest=()=>({favs:[],cart:[],user:null,mine:[]});
function pick(o,keys){const r={};keys.forEach(k=>{if(o[k]!==undefined)r[k]=o[k]});return r}
function readJSON(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function loadShop(){const s=readJSON(SHOP_KEY),d=seedShop();return s?{...d,...s}:d}
function saveShop(S){try{localStorage.setItem(SHOP_KEY,JSON.stringify(pick(S,SHOP_FIELDS)))}catch(e){}}
function loadGuest(){return {...seedGuest(),...(readJSON(GUEST_KEY)||{})}}
function saveGuest(S){try{localStorage.setItem(GUEST_KEY,JSON.stringify(pick(S,GUEST_FIELDS)))}catch(e){}}
/* изменить общие данные: перечитать, применить, записать */
function shopMut(fn){const S=loadShop();const r=fn(S);saveShop(S);return r}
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
