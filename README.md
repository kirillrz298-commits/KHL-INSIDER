# KHL IQ — Telegram Bot & Mini App (Live КХЛ)

Полноценный Telegram-бот (`aiogram 3`) и **Telegram Mini App** с **реальными данными КХЛ в реальном времени** (`https://khl.api.webcaster.pro/api/khl_mobile/`).

> **Никаких фальшивых матчей:** если прямо сейчас матчи КХЛ не идут, приложение и бот честно показывают `LIVE сейчас нет` и время ближайшей реальной игры по МСК. Как только матч начинается — счёт, период, время, голы, удаления, броски и статистика автоматически обновляются через фоновый опрос и **SSE-поток (`/api/stream`)**.

---

## Быстрый запуск за 3 шага

### 1. Настройте `.env`
Скопируйте `.env.example` в `.env`:

```powershell
Copy-Item .env.example .env
```

Заполните:
- `TELEGRAM_BOT_TOKEN` — токен бота от [@BotFather](https://t.me/BotFather)
- `WEBAPP_URL` — публичный `https://`-адрес вашего приложения (обязательно HTTPS для Telegram Mini App!)

### 2. Получите HTTPS-адрес для локального теста (выберите любой вариант)
- **Cloudflare Tunnel** (бесплатно, без регистрации):
  ```powershell
  cloudflared tunnel --url http://127.0.0.1:8080
  ```
- **ngrok**:
  ```powershell
  ngrok http 8080
  ```
- Или задеплойте проект на VPS / Render / Railway / Fly.io с HTTPS.

Скопируйте полученный `https://...` URL в `WEBAPP_URL` внутри `.env`.

### 3. Запустите сервер + Telegram-бота одной командой

```powershell
python start.py
```

Что произойдёт автоматически:
1. Запустится `aiohttp`-сервер Mini App и живого API КХЛ на `http://127.0.0.1:8080`.
2. Поднимется SSE-поток `/api/stream` (обновление LIVE-матчей каждые 10 секунд во время игр, каждые 30 секунд в простое).
3. Если указан `TELEGRAM_BOT_TOKEN` — запустится Telegram-бот с командами `/start`, `/live`, `/today`, `/standings`, `/help` и кнопкой запуска Mini App в меню чата.

---

## Команды Telegram-бота

- `/start` — главное меню и кнопка **«🏒 Открыть приложение KHL IQ»**
- `/live` — матчи, идущие **прямо сейчас** (если их нет — честно сообщает и показывает ближайший матч)
- `/today` — реальное расписание и результаты на сегодня (МСК)
- `/standings` — актуальная таблица КХЛ 2026/2027 (Запад / Восток)
- `/help` — справка

---

## Реальные API-эндпоинты сервера KHL IQ

| Эндпоинт | Назначение |
| --- | --- |
| `GET /api/health` | Статус сервера, текущий сезон и количество LIVE-матчей |
| `GET /api/teams` | 22 клуба КХЛ с официальными логотипами PNG |
| `GET /api/live` | ТОЛЬКО реально идущие прямо сейчас матчи |
| `GET /api/stream` | SSE-поток онлайн-обновлений счёта, периодов и времени |
| `GET /api/matches?date=YYYY-MM-DD` | Матчи за любую дату (или окно вчера/сегодня/завтра без параметра) |
| `GET /api/matches/:id` | Полная статистика, периоды, голы, удаления, текстовый онлайн, составы с трекингом скорости/дистанции и H2H |
| `GET /api/standings?season=2026-2027` | Реальные турнирные таблицы (Западная / Восточная конференции) |
| `GET /api/players` | Реальные лидеры сезона (полевые игроки и вратари) |
| `GET /api/news` | Реальные новости КХЛ |
| `GET /api/teams/:id?season=2026-2027` | Профиль клуба, тренер, состав и матчи |
| `GET /api/h2h?teamA=:id&teamB=:id` | История очных встреч |

---

## Структура проекта

```
├── start.py                 # Единый запуск: веб-сервер + живой API + SSE + Telegram-бот
├── .env.example             # Шаблон настроек TELEGRAM_BOT_TOKEN и WEBAPP_URL
├── requirements.txt         # aiogram, aiohttp, python-dotenv, tzdata
├── bot/bot.py               # Telegram-бот (aiogram 3 + WebAppInfo + MenuButton)
├── server/
│   ├── khl_live.py          # Асинхронный клиент реального API КХЛ (без фальша)
│   └── server.py            # aiohttp веб-сервер + REST API + /api/stream (SSE)
├── index.html
├── styles/
└── src/                     # Telegram Mini App (подключается к реальному API и SSE)
```
