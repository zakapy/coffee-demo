'use strict';
// Бэкенд регистрации по номеру телефона (SMS-код через SMS Aero).
// Запуск: SMSAERO_EMAIL=... SMSAERO_API_KEY=... node server/server.js  (Node >= 22.13)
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
const DRY_RUN = process.env.SMS_DRY_RUN === '1'; // код возвращается в ответе, SMS не уходит (только для разработки)
const MOBILE_ID = process.env.SMSAERO_MODE === 'mobile-id'; // код создаёт SMS Aero (метод mobile-id)
const CALLBACK_URL = process.env.SMSAERO_CALLBACK_URL || (process.env.PUBLIC_URL || 'http://localhost:' + PORT) + '/api/sms/callback';
const ROOT = path.join(__dirname, '..');

const now = () => Date.now();
const hmac = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return /^7\d{10}$/.test(d) ? d : null;
}
const validBirth = b => /^\d{4}-\d{2}-\d{2}$/.test(b) && b >= '1920-01-01' && new Date(b) <= new Date() && !isNaN(new Date(b));
const userDto = u => ({ id: u.id, phone: '+' + u.phone, name: u.name, birth: u.birth, bonus: u.bonus, total: u.total, since: u.created_at });

class HttpError extends Error { constructor(s, m, extra) { super(m); this.status = s; this.extra = extra; } }

async function sendCode(req, body, ip) {
  const phone = normPhone(body.phone);
  const name = String(body.name || '').trim();
  if (!phone) throw new HttpError(400, 'Введите номер полностью');
  if (name.length < 2 || name.length > 30) throw new HttpError(400, 'Введите имя');
  if (!validBirth(body.birth)) throw new HttpError(400, 'Укажите дату рождения');
  if (body.agree !== true) throw new HttpError(400, 'Нужно согласие на обработку данных');
  if (db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone))
    throw new HttpError(409, 'Этот номер уже зарегистрирован');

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
    .run(phone, hmac(phone + ':' + code), JSON.stringify({ name, birth: body.birth }), ip, t, t + CODE_TTL).lastInsertRowid;

  if (MOBILE_ID && !DRY_RUN) {
    try {
      const d = await sms.mobileSend(phone, CALLBACK_URL);
      const pid = d && (d.id || d.requestId || d.request_id);
      if (!pid) throw new Error('нет id в ответе: ' + JSON.stringify(d));
      db.prepare('UPDATE sms_codes SET provider_id=? WHERE id=?').run(String(pid), id);
    } catch (e) {
      console.error('[mobile-id]', e.message);
      db.prepare('DELETE FROM sms_codes WHERE id=?').run(id);
      throw new HttpError(502, 'Не удалось отправить код, попробуйте позже');
    }
    return { ok: true, expiresIn: CODE_TTL / 1000, resendIn: RESEND_GAP / 1000 };
  }
  if (DRY_RUN) return { ok: true, expiresIn: CODE_TTL / 1000, resendIn: RESEND_GAP / 1000, devCode: code };
  try {
    await sms.sendSms(phone, `Безповода: код подтверждения ${code}. Никому его не сообщайте.`);
  } catch (e) {
    console.error('[sms]', e.message);
    db.prepare('DELETE FROM sms_codes WHERE id=?').run(id); // не блокируем повтор из-за сбоя провайдера
    throw new HttpError(502, 'Не удалось отправить SMS, попробуйте позже');
  }
  return { ok: true, expiresIn: CODE_TTL / 1000, resendIn: RESEND_GAP / 1000 };
}

async function verify(body) {
  const phone = normPhone(body.phone), code = String(body.code || '').trim();
  if (!phone || !/^\d{4,8}$/.test(code)) throw new HttpError(400, 'Введите код из SMS');
  const row = db.prepare('SELECT * FROM sms_codes WHERE phone=? AND used=0 ORDER BY id DESC LIMIT 1').get(phone);
  if (!row || row.expires_at < now()) throw new HttpError(400, 'Код истёк, запросите новый');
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
  const p = JSON.parse(row.payload), t = now();
  const token = crypto.randomBytes(32).toString('hex');
  let user;
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE sms_codes SET used=1 WHERE id=?').run(row.id);
    if (db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone)) throw new HttpError(409, 'Этот номер уже зарегистрирован');
    const uid = db.prepare('INSERT INTO users(phone,name,birth,bonus,total,consent_at,created_at) VALUES(?,?,?,?,0,?,?)')
      .run(phone, p.name, p.birth, WELCOME_BONUS, row.created_at, t).lastInsertRowid;
    db.prepare('INSERT INTO bonus_history(user_id,delta,text,created_at) VALUES(?,?,?,?)').run(uid, WELCOME_BONUS, 'Приветственный бонус', t);
    db.prepare('INSERT INTO sessions(token_hash,user_id,created_at) VALUES(?,?,?)').run(hmac(token), uid, t);
    user = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { token, user: userDto(user) };
}

function me(req) {
  const m = /^Bearer (\w{64})$/.exec(req.headers.authorization || '');
  if (!m) throw new HttpError(401, 'Требуется вход');
  const u = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(hmac(m[1]));
  if (!u) throw new HttpError(401, 'Сессия недействительна');
  const hist = db.prepare('SELECT created_at t, text, delta d FROM bonus_history WHERE user_id=? ORDER BY id DESC LIMIT 50').all(u.id);
  return { user: userDto(u), hist };
}

const routes = {
  'POST /api/auth/send-code': (req, body, ip) => sendCode(req, body, ip),
  'POST /api/auth/verify': (req, body) => verify(body),
  'POST /api/sms/callback': (req, body) => { console.log('[sms callback]', JSON.stringify(body)); return { ok: true }; },
  'GET /api/sms/callback': req => { console.log('[sms callback]', req.url); return { ok: true }; },
  'GET /api/me': req => me(req),
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.ttf': 'font/ttf' };

function readBody(req) {
  return new Promise((res, rej) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 10e3) { rej(new HttpError(413, 'Слишком большой запрос')); req.destroy(); } });
    req.on('end', () => { try { res(s ? JSON.parse(s) : {}); } catch (e) { rej(new HttpError(400, 'Некорректный JSON')); } });
  });
}
const json = (res, s, o, h) => { res.writeHead(s, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(JSON.stringify(o)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
  if (url.pathname.startsWith('/api/')) {
    const h = routes[req.method + ' ' + url.pathname];
    if (!h) return json(res, 404, { ok: false, error: 'Не найдено' });
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      json(res, 200, await h(req, body, ip));
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      const s = e.status || 500;
      json(res, s, { ok: false, error: e.status ? e.message : 'Ошибка сервера', ...(e.extra || {}) }, e.extra && e.extra.retryAfter ? { 'Retry-After': e.extra.retryAfter } : {});
    }
    return;
  }
  // статика фронтенда (без server/ и dotfiles)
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
  server.listen(PORT, () => console.log(`Безповода: http://localhost:${PORT}  (SMS ${DRY_RUN ? 'DRY-RUN' : process.env.SMSAERO_TEST === '1' ? 'testsend' : 'live'})`));
}
module.exports = server;
