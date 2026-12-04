'use strict';
// Шифрование секретов в покое: AES-256-GCM, ключ из парольной фразы через scrypt.
// Формат: enc:v1:<salt>:<iv>:<tag>:<ciphertext> (base64url)
const crypto = require('node:crypto');
const b = x => Buffer.from(x).toString('base64url');
const k = (pass, salt) => crypto.scryptSync(pass, salt, 32);
function encrypt(plain, pass) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k(pass, salt), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['enc', 'v1', b(salt), b(iv), b(c.getAuthTag()), b(ct)].join(':');
}
function decrypt(str, pass) {
  const [, , salt, iv, tag, ct] = str.split(':').map((x, i) => i < 2 ? x : Buffer.from(x, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', k(pass, salt), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}
const isEnc = s => typeof s === 'string' && s.startsWith('enc:v1:');
module.exports = { encrypt, decrypt, isEnc };
