"""
KHL IQ — Telegram-бот на aiogram 3 с запуском Telegram Mini App (WebAppInfo).
Использует ТОЛЬКО реальные данные КХЛ в реальном времени через KhlLiveClient.
"""

from __future__ import annotations

import asyncio
import datetime
import logging
import os
from typing import Optional

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command
from aiogram.types import (
    BotCommand,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)

from server.khl_live import KhlLiveClient, MSK

logger = logging.getLogger("khl_iq.bot")


def _webapp_button(url: str, text: str = "🚀 Открыть KHL IQ") -> InlineKeyboardButton:
    return InlineKeyboardButton(text=text, web_app=WebAppInfo(url=url))


def _main_keyboard(webapp_url: str) -> InlineKeyboardMarkup:
    rows = []
    if webapp_url.startswith("https://"):
        rows.append([_webapp_button(webapp_url, "🏒 Открыть приложение KHL IQ")])
    rows.append([
        InlineKeyboardButton(text="🔴 LIVE сейчас", callback_data="live_now"),
        InlineKeyboardButton(text="📅 Матчи сегодня", callback_data="today_games"),
    ])
    rows.append([
        InlineKeyboardButton(text="🏆 Таблица Запад", callback_data="table_west"),
        InlineKeyboardButton(text="🏆 Таблица Восток", callback_data="table_east"),
    ])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _format_live_text(live_matches: list[dict], next_match: Optional[dict] = None) -> str:
    now_str = datetime.datetime.now(MSK).strftime("%H:%M:%S МСК")
    if not live_matches:
        lines = [
            f"⚪ <b>Сейчас LIVE-матчей КХЛ нет</b>",
            f"<i>Проверено в {now_str} (реальные данные КХЛ)</i>",
        ]
        if next_match:
            h = (next_match.get("homeTeam") or {}).get("name") or next_match.get("homeId")
            a = (next_match.get("awayTeam") or {}).get("name") or next_match.get("awayId")
            lines.append("")
            lines.append(f"⏭ <b>Ближайший матч:</b>\n{h} — {a}\n🕒 {next_match.get('date')} в <b>{next_match.get('time')} МСК</b>")
        return "\n".join(lines)

    lines = [f"🔴 <b>LIVE матчи КХЛ ({len(live_matches)})</b>", f"<i>Обновлено: {now_str}</i>", ""]
    for m in live_matches:
        h = (m.get("homeTeam") or {}).get("name") or m.get("homeId")
        a = (m.get("awayTeam") or {}).get("name") or m.get("awayId")
        lines.append(f"🏒 <b>{h}</b> {m['homeScore']} : {m['awayScore']} <b>{a}</b>")
        lines.append(f"   ⏱ {m.get('period')}")
        lines.append("")
    return "\n".join(lines).strip()


def _format_today_text(matches: list[dict]) -> str:
    today_key = datetime.datetime.now(MSK).strftime("%d.%m.%Y")
    now_str = datetime.datetime.now(MSK).strftime("%H:%M:%S МСК")
    if not matches:
        return f"📅 <b>Матчи КХЛ на {today_key}</b>\n\nНа сегодня матчей не запланировано.\n<i>Проверено в {now_str}</i>"

    lines = [f"📅 <b>Матчи КХЛ на {today_key} ({len(matches)})</b>", f"<i>Обновлено: {now_str}</i>", ""]
    for m in matches:
        h = (m.get("homeTeam") or {}).get("name") or m.get("homeId")
        a = (m.get("awayTeam") or {}).get("name") or m.get("awayId")
        if m["status"] == "live":
            lines.append(f"🔴 <b>{h} {m['homeScore']}:{m['awayScore']} {a}</b> ({m.get('period')})")
        elif m["status"] == "finished":
            suffix = " (ОТ/Б)" if m.get("hasOT") else ""
            lines.append(f"✅ {h} <b>{m['homeScore']}:{m['awayScore']}</b> {a}{suffix}")
        else:
            lines.append(f"🕒 {m.get('time')} МСК — {h} — {a}")
    return "\n".join(lines)


def _format_standings_text(standings: dict, conf: str) -> str:
    rows = standings["east"] if conf == "east" else standings["west"]
    title = "Восточная конференция" if conf == "east" else "Западная конференция"
    lines = [f"🏆 <b>{title}</b> • {standings.get('seasonLabel', '')}", ""]
    for r in rows:
        mark = "🟢" if r["rank"] <= 8 else "⚪"
        lines.append(f"{mark} <b>{r['rank']}.</b> {r['teamName']} — <b>{r['points']}</b> очк. ({r['games']} и., {r['gf']}:{r['ga']})")
    lines.append("")
    lines.append(f"<i>Обновлено: {standings.get('updatedAt', '')} МСК</i>")
    return "\n".join(lines)


def build_router(khl: KhlLiveClient, webapp_url: str) -> Router:
    router = Router()

    @router.message(Command("start"))
    async def cmd_start(msg: Message):
        text = (
            "<b>Добро пожаловать в KHL IQ!</b> 🏒\n\n"
            "Живая аналитика Континентальной хоккейной лиги прямо в Telegram:\n"
            "• Реальные матчи, счёт и время периодов онлайн\n"
            "• Подробная статистика, броски, голы и составы\n"
            "• Актуальные таблицы Запада и Востока\n"
            "• Лидеры сезона, сравнение команд и новости КХЛ\n\n"
            "<i>Никаких фальшивых матчей: если сейчас игры не идут, бот честно об этом сообщает.</i>"
        )
        if not webapp_url.startswith("https://"):
            text += (
                "\n\n⚠️ <i>Для кнопки запуска Mini App внутри Telegram укажите HTTPS-адрес в переменной "
                "<code>WEBAPP_URL</code> в файле <code>.env</code> (например через Cloudflare Tunnel или ngrok).</i>"
            )
        await msg.answer(text, reply_markup=_main_keyboard(webapp_url))

    @router.message(Command("live"))
    async def cmd_live(msg: Message):
        live = await khl.get_live_matches()
        next_match = None
        if not live:
            today = datetime.datetime.now(MSK).strftime("%Y-%m-%d")
            today_games = await khl.get_matches_for_date(today)
            scheduled = [m for m in today_games if m["status"] == "scheduled"]
            next_match = scheduled[0] if scheduled else None
        kb_rows = [[InlineKeyboardButton(text="🔄 Обновить LIVE", callback_data="live_now")]]
        if webapp_url.startswith("https://"):
            kb_rows.insert(0, [_webapp_button(webapp_url, "🏒 Открыть в KHL IQ")])
        await msg.answer(_format_live_text(live, next_match), reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows))

    @router.message(Command("today"))
    async def cmd_today(msg: Message):
        today = datetime.datetime.now(MSK).strftime("%Y-%m-%d")
        games = await khl.get_matches_for_date(today)
        kb_rows = [[InlineKeyboardButton(text="🔄 Обновить расписание", callback_data="today_games")]]
        if webapp_url.startswith("https://"):
            kb_rows.insert(0, [_webapp_button(webapp_url, "🏒 Открыть расписание")])
        await msg.answer(_format_today_text(games), reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows))

    @router.message(Command("standings"))
    async def cmd_standings(msg: Message):
        st = await khl.get_standings("2026-2027")
        await msg.answer(_format_standings_text(st, "west"), reply_markup=_main_keyboard(webapp_url))

    @router.message(Command("help"))
    async def cmd_help(msg: Message):
        await msg.answer(
            "<b>Команды KHL IQ:</b>\n"
            "/start — открыть главное меню и Mini App\n"
            "/live — матчи, идущие прямо сейчас\n"
            "/today — реальное расписание и результаты на сегодня\n"
            "/standings — турнирная таблица 2026/2027\n"
            "/help — справка",
            reply_markup=_main_keyboard(webapp_url),
        )

    @router.callback_query(F.data == "live_now")
    async def cb_live(cb: CallbackQuery):
        live = await khl.get_live_matches()
        next_match = None
        if not live:
            today = datetime.datetime.now(MSK).strftime("%Y-%m-%d")
            today_games = await khl.get_matches_for_date(today)
            scheduled = [m for m in today_games if m["status"] == "scheduled"]
            next_match = scheduled[0] if scheduled else None
        kb_rows = [[InlineKeyboardButton(text="🔄 Обновить LIVE", callback_data="live_now")]]
        if webapp_url.startswith("https://"):
            kb_rows.insert(0, [_webapp_button(webapp_url, "🏒 Открыть в KHL IQ")])
        try:
            await cb.message.edit_text(_format_live_text(live, next_match), reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows))
        except Exception:
            pass
        await cb.answer("LIVE обновлён")

    @router.callback_query(F.data == "today_games")
    async def cb_today(cb: CallbackQuery):
        today = datetime.datetime.now(MSK).strftime("%Y-%m-%d")
        games = await khl.get_matches_for_date(today)
        kb_rows = [[InlineKeyboardButton(text="🔄 Обновить расписание", callback_data="today_games")]]
        if webapp_url.startswith("https://"):
            kb_rows.insert(0, [_webapp_button(webapp_url, "🏒 Открыть расписание")])
        try:
            await cb.message.edit_text(_format_today_text(games), reply_markup=InlineKeyboardMarkup(inline_keyboard=kb_rows))
        except Exception:
            pass
        await cb.answer("Расписание обновлено")

    @router.callback_query(F.data.in_({"table_west", "table_east"}))
    async def cb_table(cb: CallbackQuery):
        conf = "east" if cb.data == "table_east" else "west"
        st = await khl.get_standings("2026-2027")
        try:
            await cb.message.edit_text(_format_standings_text(st, conf), reply_markup=_main_keyboard(webapp_url))
        except Exception:
            pass
        await cb.answer("Таблица обновлена")

    return router


async def run_bot(token: str, webapp_url: str, khl: KhlLiveClient) -> None:
    bot = Bot(token=token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher()
    dp.include_router(build_router(khl, webapp_url))

    await bot.set_my_commands([
        BotCommand(command="start", description="Открыть KHL IQ Mini App"),
        BotCommand(command="live", description="Матчи КХЛ онлайн прямо сейчас"),
        BotCommand(command="today", description="Расписание матчей на сегодня"),
        BotCommand(command="standings", description="Турнирная таблица 2026/2027"),
        BotCommand(command="help", description="Справка по боту"),
    ])

    if webapp_url.startswith("https://"):
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="KHL IQ", web_app=WebAppInfo(url=webapp_url))
        )
        logger.info("Кнопка меню Telegram Mini App настроена на %s", webapp_url)
    else:
        logger.warning("WEBAPP_URL не начинается с https:// (%s) — кнопка меню Mini App не установлена.", webapp_url)

    me = await bot.get_me()
    logger.info("Telegram-бот запущен: @%s", me.username)
    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()


async def main() -> None:
    from dotenv import load_dotenv
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    webapp_url = os.environ.get("WEBAPP_URL", "").strip()
    if not token:
        raise SystemExit("Ошибка: укажите TELEGRAM_BOT_TOKEN в файле .env")
    khl = KhlLiveClient()
    try:
        await khl.bootstrap()
        await run_bot(token, webapp_url, khl)
    finally:
        await khl.close()


if __name__ == "__main__":
    asyncio.run(main())
