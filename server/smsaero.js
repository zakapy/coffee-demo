'use strict';
// Клиент SMS Aero API v2 (https://smsaero.ru/integration/documentation/api/)
// Авторизация: HTTP Basic, логин = email аккаунта, пароль = API-ключ.
require('./env');
const { decrypt, isEnc } = require('./secret');
const GATE = process.env.SMSAERO_GATE || 'https://gate.smsaero.ru/v2';

// SMSAERO_API_KEY может быть открытым или зашифрованным (enc:v1:..., парольная фраза в APP_SECRET)
function apiKey() {
  const v = process.env.SMSAERO_API_KEY;
  if (!isEnc(v)) return v;
  if (!process.env.APP_SECRET) throw new Error('APP_SECRET нужен для расшифровки SMSAERO_API_KEY');
  try { return decrypt(v, process.env.APP_SECRET); } catch (e) { throw new Error('не удалось расшифровать SMSAERO_API_KEY (неверный APP_SECRET)'); }
}

async function call(path, params) {
  const email = process.env.SMSAERO_EMAIL, key = apiKey();
  if (!email || !key) throw new Error('SMSAERO_EMAIL / SMSAERO_API_KEY не заданы');
  const url = new URL(GATE + path);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: { Authorization: 'Basic ' + Buffer.from(email + ':' + key).toString('base64'), Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  let body = null;
  try { body = await res.json(); } catch (e) {}
  if (!res.ok || !body || body.success !== true) {
    const err = new Error('SMS Aero: ' + ((body && body.message) || 'HTTP ' + res.status));
    err.status = res.status; throw err;
  }
  return body.data;
}

// number — только цифры, формат 79001234567
async function sendSms(number, text) {
  const path = process.env.SMSAERO_TEST === '1' ? '/sms/testsend' : '/sms/send';
  return call(path, { number, text, sign: process.env.SMSAERO_SIGN || 'SMS Aero' });
}
// «Мобильная авторизация» (единственные методы, доступные тестовому ключу).
// Код генерирует и доставляет SMS Aero; мы храним id и проверяем код через verify.
const SIGN = () => process.env.SMSAERO_SIGN || 'SMS Aero';
const mobileSend = (number, callbackUrl) => call('/mobile-id/send', { number, sign: SIGN(), callbackUrl });
const mobileVerify = (id, code) => call('/mobile-id/verify', { id, code, sign: SIGN() });
const mobileStatus = id => call('/mobile-id/status', { id, sign: SIGN() });
const checkAuth = () => call('/auth');
const balance = () => call('/balance');
module.exports = { sendSms, mobileSend, mobileVerify, mobileStatus, checkAuth, balance };
