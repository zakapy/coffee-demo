'use strict';
// Использование: SECRET_PASS=<фраза> node server/encrypt-secret.js <значение>  → строка enc:v1:... для SMSAERO_API_KEY
const { encrypt } = require('./secret');
if (!process.env.SECRET_PASS || !process.argv[2]) { console.error('SECRET_PASS=<фраза> node server/encrypt-secret.js <значение>'); process.exit(1); }
console.log(encrypt(process.argv[2], process.env.SECRET_PASS));
