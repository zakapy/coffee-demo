'use strict';
// Бэкенд бонусной системы: вход/регистрация по SMS-коду, QR-карта, начисление баристой.
// Запуск: node server/server.js  (Node >= 22.13, настройки — .env, см. .env.example)
require('./env');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');
const sms = require('./smsaero');

const PORT = +process.env.PORT || 3000;
const WELCOME_BONUS = +process.env.WELCOME_BONUS || 100;
const SECRET = process.env.APP_SECRET || 'dev-secret-change-me';
const CODE_TTL = 5 * 60e3, RESEND_GAP = 60e3, MAX_ATTEMPTS = 5;
const PHONE_HOURLY = 5, IP_HOURLY = 20;
const DRY_RUN = process.env.SMS_DRY_RUN === '1'; // код возвращается в ответе, SMS не уходит (только разработка)
const MOBILE_ID = process.env.SMSAERO_MODE === 'mobile-id'; // код создаёт SMS Aero (метод mobile-id)
const CALLBACK_URL = process.env.SMSAERO_CALLBACK_URL || (process.env.PUBLIC_URL || 'http://localhost:' + PORT) + '/api/sms/callback';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
// бонусная программа (должна совпадать с настройками в приложении)
const LEVELS = { names: ['Зерно', 'Эспрессо', 'Мокко'], thresholds: [0, 3000, 8000], rates: [5, 7, 10] };
const QR_TTL = 90e3, TICKET_TTL = 5 * 60e3, STAFF_TTL = 12 * 3600e3;
const MAX_AMOUNT = +process.env.MAX_ACCRUAL_AMOUNT || 20000;     // жёсткий потолок суммы заказа
const BIG_AMOUNT = +process.env.BIG_ACCRUAL_AMOUNT || 3000;      // от этой суммы нужен повторный ввод
const ROOT = path.join(__dirname, '..');

const now = () => Date.now();
const hmac = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
class HttpError extends Error { constructor(s, m, extra) { super(m); this.status = s; this.extra = extra; } }

function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return /^7\d{10}$/.test(d) ? d : null;
}
const validBirth = b => /^\d{4}-\d{2}-\d{2}$/.test(b) && b >= '1920-01-01' && new Date(b) <= new Date() && !isNaN(new Date(b));
const levelOf = total => { let k = 0; LEVELS.thresholds.forEach((t, i) => { if (total >= t) k = i; }); return k; };
const userDto = u => ({ id: u.id, phone: '+' + u.phone, name: u.name, birth: u.birth, bonus: u.bonus, total: u.total, since: u.created_at, level: levelOf(u.total), last: u.last_buy || u.created_at });
const DECAY_MS = 30 * 864e5;
const getSetting = (k, d) => { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); return r ? r.v : d; };
const birthdayBonus = () => Math.max(0, parseInt(getSetting('birthday_bonus', process.env.BIRTHDAY_BONUS || '100'), 10) || 0);
/* Правила по времени: 30 дней без покупок → уровень на первый (бонусы целы); в день рождения — подарок раз в год */
function refresh(u) {
  if (!u) return u;
  const t = now(), d = new Date(t), hist = (delta, text) => db.prepare('INSERT INTO bonus_history(user_id,delta,text,created_at) VALUES(?,?,?,?)').run(u.id, delta, text, t);
  if (u.total > 0 && t - (u.last_buy || u.created_at) > DECAY_MS) {
    if (levelOf(u.total) > 0) hist(0, `Уровень сброшен до «${LEVELS.names[0]}»: 30 дней без заказов. Бонусы сохранены`);
    db.prepare('UPDATE users SET total=0 WHERE id=?').run(u.id);
  }
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, bb = birthdayBonus();
  if (u.birth.slice(5) === md && u.bd_year !== d.getFullYear() && bb > 0) {
    db.prepare('UPDATE users SET bonus=bonus+?, bd_year=? WHERE id=?').run(bb, d.getFullYear(), u.id);
    hist(bb, 'Подарок на день рождения');
  }
  return db.prepare('SELECT * FROM users WHERE id=?').get(u.id);
}
const maskPhone = p => `+7 (${p.slice(1, 4)}) ***-${p.slice(7, 9)}-${p.slice(9, 11)}`;

/* ---------- SMS-коды: регистрация и вход ---------- */
async function sendCode(mode, body, ip) {
  const phone = normPhone(body.phone);
  if (!phone) throw new HttpError(400, 'Введите номер полностью');
  const exists = !!db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone);
  let payload = {};
  if (mode === 'register') {
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 30) throw new HttpError(400, 'Введите имя');
    if (!validBirth(body.birth)) throw new HttpError(400, 'Укажите дату рождения');
    if (body.agree !== true) throw new HttpError(400, 'Нужно согласие на обработку данных');
    if (exists) throw new HttpError(409, 'Этот номер уже зарегистрирован. Войдите по коду из SMS', { code: 'exists' });
    payload = { mode, name, birth: body.birth };
  } else {
    if (!exists) throw new HttpError(404, 'Карта с этим номером не найдена. Создайте её', { code: 'not_found' });
    payload = { mode };
  }

  const t = now(), hour = t - 3600e3;
  const last = db.prepare('SELECT created_at FROM sms_codes WHERE phone=? ORDER BY id DESC LIMIT 1').get(phone);
  if (last && t - last.created_at < RESEND_GAP) {
    const wait = Math.ceil((RESEND_GAP - (t - last.created_at)) / 1000);
    throw new HttpError(429, `Повторная отправка через ${wait} с`, { retryAfter: wait });
  }
  if (db.prepare('SELECT COUNT(*) c FROM sms_codes WHERE phone=? AND created_at>?').get(phone, hour).c >= PHONE_HOURLY ||
      db.prepare('SELECT COUNT(*) c FROM sms_codes WHERE ip=? AND created_at>?').get(ip, hour).c >= IP_HOURLY)
    throw new HttpError(429, 'Слишком много запросов, попробуйте позже');

  const code = MOBILE_ID ? '' : String(crypto.randomInt(0, 10000)).padStart(4, '0');
  db.prepare('UPDATE sms_codes SET used=1 WHERE phone=? AND used=0').run(phone);
  const id = db.prepare('INSERT INTO sms_codes(phone,code_hash,payload,ip,created_at,expires_at) VALUES(?,?,?,?,?,?)')
    .run(phone, hmac(phone + ':' + code), JSON.stringify(payload), ip, t, t + CODE_TTL).lastInsertRowid;
  const ok = { ok: true, expiresIn: CODE_TTL / 1000, resendIn: RESEND_GAP / 1000 };

  if (DRY_RUN) return { ...ok, devCode: code };
  try {
    if (MOBILE_ID) {
      const d = await sms.mobileSend(phone, CALLBACK_URL);
      const pid = d && (d.id || d.requestId || d.request_id);
      if (!pid) throw new Error('нет id в ответе: ' + JSON.stringify(d));
      db.prepare('UPDATE sms_codes SET provider_id=? WHERE id=?').run(String(pid), id);
    } else {
      await sms.sendSms(phone, `Безповода: код ${code}. Никому его не сообщайте.`);
    }
  } catch (e) {
    console.error('[sms]', e.message);
    db.prepare('DELETE FROM sms_codes WHERE id=?').run(id); // сбой провайдера не блокирует повторную попытку
    throw new HttpError(502, 'Не удалось отправить SMS, попробуйте позже');
  }
  return ok;
}

async function verifyCode(mode, body) {
  const phone = normPhone(body.phone), code = String(body.code || '').trim();
  if (!phone || !/^\d{4,8}$/.test(code)) throw new HttpError(400, 'Введите код из SMS');
  const row = db.prepare('SELECT * FROM sms_codes WHERE phone=? AND used=0 ORDER BY id DESC LIMIT 1').get(phone);
  if (!row || row.expires_at < now()) throw new HttpError(400, 'Код истёк, запросите новый');
  const p = JSON.parse(row.payload);
  if (p.mode !== mode) throw new HttpError(400, 'Код истёк, запросите новый');
  if (row.attempts >= MAX_ATTEMPTS) throw new HttpError(429, 'Слишком много попыток, запросите новый код');
  let ok;
  if (row.provider_id) {
    try { await sms.mobileVerify(row.provider_id, code); ok = true; }
    catch (e) { ok = false; if (e.status >= 500 || !e.status) { console.error('[mobile-id verify]', e.message); throw new HttpError(502, 'Не удалось проверить код, попробуйте позже'); } }
  } else ok = eq(row.code_hash, hmac(phone + ':' + code));
  if (!ok) {
    db.prepare('UPDATE sms_codes SET attempts=attempts+1 WHERE id=?').run(row.id);
    throw new HttpError(400, 'Неверный код, попробуйте ещё раз');
  }
  const t = now(), token = crypto.randomBytes(32).toString('hex');
  let user;
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE sms_codes SET used=1 WHERE id=?').run(row.id);
    user = db.prepare('SELECT * FROM users WHERE phone=?').get(phone);
    if (mode === 'register') {
      if (user) throw new HttpError(409, 'Этот номер уже зарегистрирован', { code: 'exists' });
      const uid = db.prepare('INSERT INTO users(phone,name,birth,bonus,total,consent_at,created_at) VALUES(?,?,?,?,0,?,?)')
        .run(phone, p.name, p.birth, WELCOME_BONUS, row.created_at, t).lastInsertRowid;
      db.prepare('INSERT INTO bonus_history(user_id,delta,text,created_at) VALUES(?,?,?,?)').run(uid, WELCOME_BONUS, 'Приветственный бонус', t);
      user = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
    } else if (!user) throw new HttpError(404, 'Карта не найдена', { code: 'not_found' });
    db.prepare('INSERT INTO sessions(token_hash,user_id,created_at) VALUES(?,?,?)').run(hmac(token), user.id, t);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  user = refresh(user);
  return { token, user: userDto(user), hist: histOf(user.id) };
}

/* ---------- сессии гостя ---------- */
const bearer = req => (/^Bearer (\w{64})$/.exec(req.headers.authorization || '') || [])[1];
function authUser(req) {
  const tk = bearer(req);
  const u = tk && db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(hmac(tk));
  if (!u) throw new HttpError(401, 'Требуется вход', { code: 'auth' });
  return refresh(u);
}
const histOf = uid => db.prepare('SELECT created_at t, text, delta d FROM bonus_history WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid);
const me = req => { const u = authUser(req); return { user: userDto(u), hist: histOf(u.id) }; };
function logout(req) { const tk = bearer(req); if (tk) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hmac(tk)); return { ok: true }; }

/* ---------- QR-карта: подписанный короткоживущий одноразовый токен ---------- */
const qrSig = p => hmac('qr:' + p).slice(0, 24);
function issueQr(req) {
  const u = authUser(req), exp = now() + QR_TTL, nonce = crypto.randomBytes(6).toString('hex');
  const p = `${u.id}.${exp}.${nonce}`;
  return { qr: `BZ1.${p}.${qrSig(p)}`, expiresIn: QR_TTL / 1000 };
}
function parseQr(qr) {
  const m = /^BZ1\.(\d+)\.(\d+)\.([0-9a-f]{12})\.([0-9a-f]{24})$/.exec(String(qr || '').trim());
  if (!m || !eq(m[4], qrSig(`${m[1]}.${m[2]}.${m[3]}`))) throw new HttpError(400, 'Это не QR-код карты «Безповода»');
  if (+m[2] < now()) throw new HttpError(410, 'QR-код устарел. Пусть гость обновит экран карты', { code: 'qr_expired' });
  return { uid: +m[1], nonce: m[3] };
}

/* ---------- сотрудники ---------- */
const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function setupStaff() {
  const pw = process.env.STAFF_PASSWORD, login = (process.env.STAFF_LOGIN || 'anya').toLowerCase();
  if (!pw) return console.warn('[staff] STAFF_PASSWORD не задан: начисление баристой отключено');
  const salt = crypto.randomBytes(16).toString('hex'), h = salt + ':' + scrypt(pw, salt);
  const cur = db.prepare('SELECT * FROM staff WHERE login=?').get(login);
  if (!cur) db.prepare('INSERT INTO staff(login,name,role,pass_hash) VALUES(?,?,?,?)').run(login, process.env.STAFF_NAME || 'Аня', 'Бариста', h);
  else { const [s, x] = cur.pass_hash.split(':'); if (!eq(x, scrypt(pw, s))) db.prepare('UPDATE staff SET pass_hash=? WHERE id=?').run(h, cur.id); }
}
setupStaff();
(function setupOwner() { // владелец для серверной части админки: OWNER_LOGIN + OWNER_PASSWORD
  const pw = process.env.OWNER_PASSWORD, login = (process.env.OWNER_LOGIN || 'owner').toLowerCase();
  if (!pw) return;
  const salt = crypto.randomBytes(16).toString('hex'), h = salt + ':' + scrypt(pw, salt), cur = db.prepare('SELECT * FROM staff WHERE login=?').get(login);
  if (!cur) db.prepare('INSERT INTO staff(login,name,role,pass_hash) VALUES(?,?,?,?)').run(login, 'Владелец', 'Владелец', h);
  else { const [s0, x] = cur.pass_hash.split(':'); if (!eq(x, scrypt(pw, s0))) db.prepare('UPDATE staff SET pass_hash=? WHERE id=?').run(h, cur.id); }
})();
const fails = new Map(); // ip|login → {n, until}
function staffLogin(body, ip) {
  const login = String(body.login || '').trim().toLowerCase(), key = ip + '|' + login, f = fails.get(key) || { n: 0, until: 0 };
  if (f.until > now()) throw new HttpError(429, 'Слишком много попыток, подождите', { retryAfter: Math.ceil((f.until - now()) / 1000) });
  const s = db.prepare('SELECT * FROM staff WHERE login=? AND active=1').get(login);
  const [salt, hash] = (s ? s.pass_hash : 'x:' + '0'.repeat(64)).split(':');
  const good = eq(hash, scrypt(String(body.password || ''), salt)) && !!s;
  if (!good) { f.n++; if (f.n >= 5) f.until = now() + Math.min(900e3, 60e3 * 2 ** (f.n - 5)); fails.set(key, f); throw new HttpError(401, 'Неверный логин или пароль'); }
  fails.delete(key);
  const token = crypto.randomBytes(32).toString('hex'), t = now();
  db.prepare('INSERT INTO staff_sessions(token_hash,staff_id,created_at,last_seen) VALUES(?,?,?,?)').run(hmac('s:' + token), s.id, t, t);
  return { token, staff: { id: s.id, name: s.name, role: s.role } };
}
function authStaff(req) {
  const tk = bearer(req);
  const s = tk && db.prepare('SELECT st.*, ss.last_seen, ss.created_at sc FROM staff_sessions ss JOIN staff st ON st.id=ss.staff_id WHERE ss.token_hash=? AND st.active=1').get(hmac('s:' + tk));
  if (!s || now() - s.sc > STAFF_TTL) throw new HttpError(401, 'Войдите заново', { code: 'auth' });
  return s;
}

/* ---------- начисление: поиск по QR → билет → подтверждение суммы ---------- */
const tkSig = p => hmac('tk:' + p).slice(0, 24);
function lookup(req, body) {
  const st = authStaff(req), { uid, nonce } = parseQr(body.qr);
  const u = refresh(db.prepare('SELECT * FROM users WHERE id=?').get(uid));
  if (!u || u.phone.startsWith('deleted-')) throw new HttpError(404, 'Карта не найдена');
  // QR одноразовый: после считывания повторно не сработает (скриншот бесполезен)
  if (db.prepare('INSERT OR IGNORE INTO qr_used(nonce,used_at) VALUES(?,?)').run(nonce, now()).changes === 0)
    throw new HttpError(409, 'Этот QR уже считан. Пусть гость обновит экран карты', { code: 'qr_used' });
  db.prepare('DELETE FROM qr_used WHERE used_at<?').run(now() - 3600e3);
  const k = levelOf(u.total), exp = now() + TICKET_TTL, tn = crypto.randomBytes(6).toString('hex');
  const p = `${st.id}.${u.id}.${exp}.${tn}`;
  const last = db.prepare('SELECT amount, earn, created_at t FROM accruals WHERE user_id=? ORDER BY id DESC LIMIT 1').get(u.id);
  const visits = db.prepare('SELECT COUNT(*) c FROM accruals WHERE user_id=?').get(u.id).c;
  const d = new Date(), bd = u.birth.slice(5) === `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    ticket: `${p}.${tkSig(p)}`, expiresIn: TICKET_TTL / 1000, bigAmount: BIG_AMOUNT, maxAmount: MAX_AMOUNT,
    user: { name: u.name, phone: maskPhone(u.phone), level: LEVELS.names[k], rate: LEVELS.rates[k], bonus: u.bonus, total: u.total,
      visits, since: u.created_at, birthdayToday: bd, last: last || null },
  };
}
function accrue(req, body) {
  const st = authStaff(req);
  const m = /^(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{12})\.([0-9a-f]{24})$/.exec(String(body.ticket || ''));
  if (!m || !eq(m[5], tkSig(`${m[1]}.${m[2]}.${m[3]}.${m[4]}`)) || +m[1] !== st.id) throw new HttpError(400, 'Недействительный билет, отсканируйте QR заново');
  if (+m[3] < now()) throw new HttpError(410, 'Время подтверждения вышло, отсканируйте QR заново', { code: 'ticket_expired' });
  const amount = body.amount, confirm = body.confirmAmount;
  if (!Number.isInteger(amount) || amount < 1) throw new HttpError(400, 'Введите сумму целым числом рублей');
  if (amount > MAX_AMOUNT) throw new HttpError(400, `Сумма больше допустимой (${MAX_AMOUNT} ₽). Проверьте ввод`);
  // подтверждение суммы: клиент присылает сумму повторно, она должна совпасть; для крупных чеков — набрана заново
  if (confirm !== amount) throw new HttpError(400, 'Сумма подтверждения не совпала. Проверьте ввод');
  const uid = +m[2], t = now();
  db.exec('BEGIN');
  try {
    const u = refresh(db.prepare('SELECT * FROM users WHERE id=?').get(uid));
    if (!u) throw new HttpError(404, 'Карта не найдена');
    const k = levelOf(u.total), rate = LEVELS.rates[k], earn = Math.floor(amount * rate / 100);
    try { db.prepare('INSERT INTO accruals(ticket,user_id,staff_id,amount,earn,rate,created_at) VALUES(?,?,?,?,?,?,?)').run(m[0], uid, st.id, amount, earn, rate, t); }
    catch (e) { throw new HttpError(409, 'Это начисление уже выполнено', { code: 'done' }); }
    db.prepare('UPDATE users SET bonus=bonus+?, total=total+?, last_buy=? WHERE id=?').run(earn, amount, t, uid);
    db.prepare('INSERT INTO bonus_history(user_id,delta,text,created_at) VALUES(?,?,?,?)').run(uid, earn, `Заказ на ${amount} ₽`, t);
    const nu = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
    db.exec('COMMIT');
    console.log(`[accrual] staff=${st.login} user=${uid} amount=${amount} earn=${earn}`);
    return { ok: true, earn, rate, amount, bonus: nu.bonus, total: nu.total, level: LEVELS.names[levelOf(nu.total)], name: nu.name };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ---------- владелец: клиенты и настройки ---------- */
function authOwner(req) { const s = authStaff(req); if (s.role !== 'Владелец') throw new HttpError(403, 'Только для владельца'); return s; }
function adminClients(req) {
  authOwner(req);
  const rows = db.prepare("SELECT * FROM users WHERE phone NOT LIKE 'deleted-%' ORDER BY created_at DESC").all(), t = now();
  const clients = rows.map(u => { const last = u.last_buy || u.created_at, k = t - last > DECAY_MS ? 0 : levelOf(u.total);
    return { name: u.name, phone: '+' + u.phone, bonus: u.bonus, level: LEVELS.names[k], since: u.created_at, last: u.last_buy || null, birth: u.birth }; });
  return { clients, count: clients.length, totalBonus: clients.reduce((a, c) => a + c.bonus, 0), birthdayBonus: birthdayBonus() };
}
function adminSettings(req, body) {
  authOwner(req);
  const v = Math.round(+body.birthdayBonus);
  if (!Number.isFinite(v) || v < 0 || v > 100000) throw new HttpError(400, 'Укажите число от 0 до 100000');
  db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run('birthday_bonus', String(v));
  return { ok: true, birthdayBonus: v };
}

/* ---------- HTTP ---------- */
const routes = {
  'POST /api/auth/send-code': (r, b, ip) => sendCode('register', b, ip),
  'POST /api/auth/verify': (r, b) => verifyCode('register', b),
  'POST /api/auth/login/send-code': (r, b, ip) => sendCode('login', b, ip),
  'POST /api/auth/login/verify': (r, b) => verifyCode('login', b),
  'POST /api/auth/logout': r => logout(r),
  'GET /api/me': r => me(r),
  'GET /api/qr': r => issueQr(r),
  'POST /api/staff/login': (r, b, ip) => staffLogin(b, ip),
  'POST /api/staff/lookup': (r, b) => lookup(r, b),
  'POST /api/staff/accrue': (r, b) => accrue(r, b),
  'POST /api/admin/clients': r => adminClients(r),
  'POST /api/admin/settings': (r, b) => adminSettings(r, b),
  'POST /api/sms/callback': (r, b) => { console.log('[sms callback]', JSON.stringify(b)); return { ok: true }; },
  'GET /api/sms/callback': r => { console.log('[sms callback]', r.url); return { ok: true }; },
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.ttf': 'font/ttf' };
function readBody(req) {
  return new Promise((res, rej) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 10e3) { rej(new HttpError(413, 'Слишком большой запрос')); req.destroy(); } });
    req.on('end', () => { try { res(s ? JSON.parse(s) : {}); } catch (e) { rej(new HttpError(400, 'Некорректный JSON')); } });
  });
}
function cors(req, res) {
  const o = req.headers.origin;
  if (o && (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(o))) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS.includes('*') ? '*' : o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}
const json = (res, s, o, h) => { res.writeHead(s, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(JSON.stringify(o)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
  if (url.pathname.startsWith('/api/')) {
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const h = routes[req.method + ' ' + url.pathname];
    if (!h) return json(res, 404, { ok: false, error: 'Не найдено' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      json(res, 200, await h(req, body, ip));
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Ошибка сервера', ...(e.extra || {}) }, e.extra && e.extra.retryAfter ? { 'Retry-After': e.extra.retryAfter } : {});
    }
    return;
  }
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[\/\\])+/, '');
  if (p.endsWith(path.sep)) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || /(^|[\/\\])(server|\.|node_modules)/.test(path.relative(ROOT, f))) { res.writeHead(404); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(data);
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Безповода: http://localhost:${PORT}  (SMS ${DRY_RUN ? 'DRY-RUN' : MOBILE_ID ? 'mobile-id' : 'live'})`));
}
module.exports = server;
