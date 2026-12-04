# Регистрация по телефону (SMS Aero)

Режим `SMSAERO_MODE=mobile-id` использует методы «Мобильной авторизации» SMS Aero (`mobile-id/send|verify|status`) — это единственное, что доступно тестовому ключу. Нужен `PUBLIC_URL` (callback `/api/sms/callback`).

Запуск (Node ≥ 22.13, зависимостей нет, БД — SQLite `server/data/bezpovoda.db`):

    export SMSAERO_EMAIL=<логин-email в SMS Aero> SMSAERO_API_KEY=<ключ> APP_SECRET=<случайная строка>
    node server/server.js

Сервер также раздаёт фронтенд. Переменные — в `.env.example`. Для проверки без расходов: `SMSAERO_TEST=1`
(`/sms/testsend`) или `SMS_DRY_RUN=1` (код в ответе, только dev).

## API
- `POST /api/auth/send-code` `{phone,name,birth,agree}` → отправляет 4-значный код. 409 — номер уже есть, 429 — лимиты.
- `POST /api/auth/verify` `{phone,code}` → создаёт пользователя (+приветственный бонус), отдаёт `{token,user}`.
- `GET /api/me` (`Authorization: Bearer <token>`) → профиль и история бонусов.

## Защита
Код хранится как HMAC, живёт 5 мин, 5 попыток, повтор не чаще 1/мин, лимиты 5/час на номер и 20/час на IP, код одноразовый,
токен сессии хранится хешем. Если сервер недоступен, фронтенд падает в прежний демо-режим.

## Дальше
Для боевого режима нужна подпись отправителя, одобренная в SMS Aero (по умолчанию тестовая «SMS Aero»), и HTTPS.

## Боевой запуск и секреты
API-ключ хранится зашифрованным (`.env.live.example`, AES-256-GCM, scrypt). Расшифровывается парольной фразой `APP_SECRET`,
которую нельзя коммитить.

    cp .env.live.example .env     # вписать SMSAERO_EMAIL и APP_SECRET
    node server/server.js         # открыть http://localhost:3000

Зашифровать другой ключ: `SECRET_PASS=<фраза> node server/encrypt-secret.js <ключ>`.
`.env` в `.gitignore`. Каждая регистрация отправляет реальное SMS (тариф SMS Aero).
