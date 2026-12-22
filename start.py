"""
Единая точка запуска KHL IQ:
1) Поднимает асинхронный сервер Mini App + живой API КХЛ + SSE-поток обновлений.
2) Если в .env указан TELEGRAM_BOT_TOKEN — одновременно запускает Telegram-бота (aiogram 3).

Запуск: python start.py
"""

from __future__ import annotations

import asyncio
import logging
import os

from aiohttp import web
from dotenv import load_dotenv

from bot.bot import run_bot
from server.khl_live import KhlLiveClient
from server.server import create_app


async def main() -> None:
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
    logger = logging.getLogger("khl_iq")

    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    webapp_url = os.environ.get("WEBAPP_URL", "").strip()

    khl = KhlLiveClient()
    app = create_app(khl)

    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, host=host, port=port)
    await site.start()

    logger.info("KHL IQ Mini App + Live API запущены: http://127.0.0.1:%s", port)
    if webapp_url:
        logger.info("Публичный URL Mini App: %s", webapp_url)

    try:
        if token:
            await run_bot(token, webapp_url, khl)
        else:
            logger.warning(
                "TELEGRAM_BOT_TOKEN не задан в .env — запущен только веб-сервер и живой API. "
                "Скопируйте .env.example в .env и добавьте токен от @BotFather для запуска бота."
            )
            await asyncio.Event().wait()
    finally:
        await runner.cleanup()
        await khl.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nKHL IQ остановлен.")
