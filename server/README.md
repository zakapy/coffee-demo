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

## Вход, QR-карта и начисление бонусов
- Вход существующего гостя: `POST /api/auth/login/send-code` и `/api/auth/login/verify` (код по SMS, как при регистрации).
- `GET /api/qr` — подписанный одноразовый QR гостя, живёт 90 с, приложение обновляет его само.
- Бариста: `POST /api/staff/login` → `POST /api/staff/lookup {qr}` (данные гостя + билет на 5 мин) →
  `POST /api/staff/accrue {ticket,amount,confirmAmount}` (начисление).
- Защита от ошибок: сумма подтверждается отдельным экраном (прописью), от 3000 ₽ нужно ввести её повторно, потолок 20 000 ₽
  (`MAX_ACCRUAL_AMOUNT`, `BIG_ACCRUAL_AMOUNT`). QR и билет одноразовые, повторное начисление невозможно, все начисления пишутся в таблицу `accruals`.
- Карту нельзя удалить из приложения: номер навсегда привязан к карте, приветственный бонус выдаётся один раз.
- Проценты уровней заданы в `server/server.js` (`LEVELS`) и должны совпадать с настройками приложения.

## Открыть с телефона / GitHub Pages
Камера работает только по https. Самый простой вариант: запустить сервер и открыть его через туннель
(`cloudflared tunnel --url http://localhost:3000`) — сайт, панель `/staff/` и API будут на одном https-адресе.
Если фронтенд лежит на GitHub Pages, впишите адрес сервера в `js/config.js` (`window.BZ_API`) и задайте `ALLOWED_ORIGINS`.
