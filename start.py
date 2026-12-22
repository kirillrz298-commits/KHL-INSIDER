"""
Единая точка запуска NHL IQ:
1) Поднимает асинхронный сервер Mini App + многоисточниковый API НХЛ + SSE-поток обновлений.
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
from server.nhl_live import NhlLiveClient
from server.server import create_app


async def main() -> None:
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
    logger = logging.getLogger("nhl_iq")

    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    webapp_url = os.environ.get("WEBAPP_URL", "").strip()

    nhl = NhlLiveClient()
    app = create_app(nhl)

    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, host=host, port=port)
    await site.start()

    logger.info("NHL IQ Mini App + Live API запущены: http://127.0.0.1:%s", port)
    if webapp_url:
        logger.info("Публичный URL Mini App: %s", webapp_url)

    try:
        if token:
            await run_bot(token, webapp_url, nhl)
        else:
            logger.warning(
                "TELEGRAM_BOT_TOKEN не задан в .env — запущен только веб-сервер и живой API НХЛ."
            )
            await asyncio.Event().wait()
    finally:
        await runner.cleanup()
        await nhl.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nNHL IQ остановлен.")
