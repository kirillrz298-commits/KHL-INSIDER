"""
NHL IQ — Многоисточниковый асинхронный движок живых данных НХЛ.
Источники (без API-ключей, только реальные данные):
  • Официальный NHL Web API (https://api-web.nhle.com/v1) — LIVE-счёт, протокол, таблицы, лидеры, составы, H2H
  • ESPN Public NHL API (https://site.api.espn.com/apis/site/v2/sports/hockey/nhl) — новости с фото + резервный live-scoreboard
  • CBS Sports NHL RSS, Sportsnet NHL RSS, ESPN NHL RSS, Championat NHL RSS, Sports.ru NHL RSS — агрегация новостей
БЕЗ фальшивых матчей: если игр прямо сейчас нет, LIVE строго пустой.
"""

from __future__ import annotations

import asyncio
import datetime
import email.utils
import hashlib
import html
import logging
import re
import time
import xml.etree.ElementTree as ET
from typing import Any, Optional

import aiohttp

logger = logging.getLogger("nhl_iq.live")

NHL_API_BASE = "https://api-web.nhle.com/v1"
ESPN_API_BASE = "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl"
MSK = datetime.timezone(datetime.timedelta(hours=3))

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "application/json, application/xml, text/xml, */*",
}

NEWS_RSS_FEEDS = [
    {"name": "Sports.ru", "lang": "ru", "url": "https://www.sports.ru/rss/rubric.xml?s=210"},
    {"name": "Championat", "lang": "ru", "url": "https://www.championat.com/rss/news/hockey/nhl/"},
    {"name": "ESPN", "lang": "en", "url": "https://www.espn.com/espn/rss/nhl/news"},
    {"name": "CBS Sports", "lang": "en", "url": "https://www.cbssports.com/rss/headlines/nhl/"},
    {"name": "Sportsnet", "lang": "en", "url": "https://www.sportsnet.ca/hockey/nhl/feed/"},
]

# Official 32 NHL Clubs registry (ID = official tricode like 'WSH', 'EDM', 'NYR')
NHL_TEAMS_META: dict[str, dict[str, Any]] = {
    "ANA": {"name": "Anaheim Ducks", "ru": "Анахайм", "city": "Anaheim", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#F47A38", "#B9975B"]},
    "BOS": {"name": "Boston Bruins", "ru": "Бостон", "city": "Boston", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#FFB81C", "#111111"]},
    "BUF": {"name": "Buffalo Sabres", "ru": "Баффало", "city": "Buffalo", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#003087", "#FFB81C"]},
    "CGY": {"name": "Calgary Flames", "ru": "Калгари", "city": "Calgary", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#C8102E", "#F1BE48"]},
    "CAR": {"name": "Carolina Hurricanes", "ru": "Каролина", "city": "Raleigh", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#CC0000", "#FFFFFF"]},
    "CHI": {"name": "Chicago Blackhawks", "ru": "Чикаго", "city": "Chicago", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#CF0A2C", "#FFFFFF"]},
    "COL": {"name": "Colorado Avalanche", "ru": "Колорадо", "city": "Denver", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#6F263D", "#236192"]},
    "CBJ": {"name": "Columbus Blue Jackets", "ru": "Коламбус", "city": "Columbus", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#002654", "#CE1126"]},
    "DAL": {"name": "Dallas Stars", "ru": "Даллас", "city": "Dallas", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#006847", "#8F8F8C"]},
    "DET": {"name": "Detroit Red Wings", "ru": "Детройт", "city": "Detroit", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#CE1126", "#FFFFFF"]},
    "EDM": {"name": "Edmonton Oilers", "ru": "Эдмонтон", "city": "Edmonton", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#041E42", "#FF4C00"]},
    "FLA": {"name": "Florida Panthers", "ru": "Флорида", "city": "Sunrise", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#C8102E", "#B9975B"]},
    "LAK": {"name": "Los Angeles Kings", "ru": "Лос-Анджелес", "city": "Los Angeles", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#111111", "#A2AAAD"]},
    "MIN": {"name": "Minnesota Wild", "ru": "Миннесота", "city": "Saint Paul", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#154734", "#A6192E"]},
    "MTL": {"name": "Montréal Canadiens", "ru": "Монреаль", "city": "Montréal", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#AF1E2D", "#192168"]},
    "NSH": {"name": "Nashville Predators", "ru": "Нэшвилл", "city": "Nashville", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#FFB81C", "#041E42"]},
    "NJD": {"name": "New Jersey Devils", "ru": "Нью-Джерси", "city": "Newark", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#CE1126", "#FFFFFF"]},
    "NYI": {"name": "New York Islanders", "ru": "Айлендерс", "city": "Elmont", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#00539B", "#F47D30"]},
    "NYR": {"name": "New York Rangers", "ru": "Рейнджерс", "city": "New York", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#0038A8", "#CE1126"]},
    "OTT": {"name": "Ottawa Senators", "ru": "Оттава", "city": "Ottawa", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#C52032", "#C2912C"]},
    "PHI": {"name": "Philadelphia Flyers", "ru": "Филадельфия", "city": "Philadelphia", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#F74902", "#FFFFFF"]},
    "PIT": {"name": "Pittsburgh Penguins", "ru": "Питтсбург", "city": "Pittsburgh", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#FCB514", "#111111"]},
    "SJS": {"name": "San Jose Sharks", "ru": "Сан-Хосе", "city": "San Jose", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#006D75", "#EA7200"]},
    "SEA": {"name": "Seattle Kraken", "ru": "Сиэтл", "city": "Seattle", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#001628", "#99D9D9"]},
    "STL": {"name": "St. Louis Blues", "ru": "Сент-Луис", "city": "St. Louis", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#002F87", "#FCB514"]},
    "TBL": {"name": "Tampa Bay Lightning", "ru": "Тампа-Бэй", "city": "Tampa", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#002868", "#FFFFFF"]},
    "TOR": {"name": "Toronto Maple Leafs", "ru": "Торонто", "city": "Toronto", "conf": "east", "confRu": "Восточная конференция", "div": "Atlantic", "divRu": "Атлантический", "colors": ["#00205B", "#FFFFFF"]},
    "UTA": {"name": "Utah Mammoth", "ru": "Юта", "city": "Salt Lake City", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#6CACE4", "#111111"]},
    "VAN": {"name": "Vancouver Canucks", "ru": "Ванкувер", "city": "Vancouver", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#00205B", "#00843D"]},
    "VGK": {"name": "Vegas Golden Knights", "ru": "Вегас", "city": "Las Vegas", "conf": "west", "confRu": "Западная конференция", "div": "Pacific", "divRu": "Тихоокеанский", "colors": ["#B4975A", "#333F42"]},
    "WSH": {"name": "Washington Capitals", "ru": "Вашингтон", "city": "Washington", "conf": "east", "confRu": "Восточная конференция", "div": "Metropolitan", "divRu": "Столичный", "colors": ["#C8102E", "#041E42"]},
    "WPG": {"name": "Winnipeg Jets", "ru": "Виннипег", "city": "Winnipeg", "conf": "west", "confRu": "Западная конференция", "div": "Central", "divRu": "Центральный", "colors": ["#041E42", "#AC162C"]},
}


def nhl_logo_url(abbrev: str) -> str:
    code = (abbrev or "").upper().strip()
    if not code:
        return ""
    return f"https://assets.nhle.com/logos/nhl/svg/{code}_dark.svg"


def default_text(obj: Any) -> str:
    if isinstance(obj, dict):
        return str(obj.get("default") or obj.get("en") or "")
    return str(obj or "")


def strip_html_text(raw: str) -> str:
    if not raw:
        return ""
    txt = html.unescape(raw)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def parse_iso_to_msk(iso_str: Optional[str]) -> Optional[datetime.datetime]:
    if not iso_str:
        return None
    try:
        norm = iso_str.replace("Z", "+00:00")
        dt = datetime.datetime.fromisoformat(norm)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.astimezone(MSK)
    except Exception:
        return None


def current_nhl_season_label(now: Optional[datetime.datetime] = None) -> tuple[str, str]:
    dt = now or datetime.datetime.now(MSK)
    start_year = dt.year if dt.month >= 8 else dt.year - 1
    end_year = start_year + 1
    return f"{start_year}-{end_year}", f"{start_year}/{str(end_year)[2:]}"


def map_pos_ru(pos_code: str) -> str:
    c = (pos_code or "").upper()
    if c == "G":
        return "ВРТ"
    if c == "D":
        return "ЗАЩ"
    if c in {"C", "L", "R", "LW", "RW", "F"}:
        return "НАП"
    return c or "НАП"


def classify_nhl_game_state(game_state: str) -> str:
    gs = (game_state or "").upper()
    if gs in {"LIVE", "CRIT"}:
        return "live"
    if gs in {"FINAL", "OFF", "OVER"}:
        return "finished"
    return "scheduled"


def format_nhl_period(game: dict[str, Any], status: str) -> str:
    if status == "finished":
        outcome = game.get("gameOutcome") or {}
        last_type = str(outcome.get("lastPeriodType") or "").upper()
        if last_type == "SO":
            return "Итог (Б)"
        if last_type == "OT":
            return "Итог (ОТ)"
        return "Итог"

    if status == "scheduled":
        dt = parse_iso_to_msk(game.get("startTimeUTC"))
        return f"Начало {dt.strftime('%H:%M')} МСК" if dt else "Ожидается"

    # LIVE / CRIT
    pd = game.get("periodDescriptor") or {}
    p_num = pd.get("number")
    p_type = str(pd.get("periodType") or "REG").upper()
    clock = game.get("clock") or {}
    time_rem = clock.get("timeRemaining") or ""
    in_int = bool(clock.get("inIntermission"))

    if p_type == "SO":
        base = "Буллиты"
    elif p_type == "OT":
        base = "Овертайм"
    elif isinstance(p_num, int) and p_num in (1, 2, 3):
        base = f"{p_num}-й пер."
    else:
        base = "Идёт матч"

    if in_int:
        return f"Перерыв ({base})"
    if time_rem:
        return f"{base} • {time_rem}"
    return base


def classify_news_category(title: str, excerpt: str) -> tuple[str, str]:
    txt = f"{title} {excerpt}".lower()
    if any(w in txt for w in ("trade", "sign", "contract", "extension", "waiver", "draft", "free agent", "обмен", "контракт", "подпис", "трансфер", "драфт", "переход")):
        return "transfers", "Обмены и контракты"
    if any(w in txt for w in ("injur", "ir ", "return", "lineup", "out ", "week-to-week", "day-to-day", "травм", "лазарет", "восстанов", "состав", "пропустит")):
        return "injuries", "Травмы и составы"
    if any(w in txt for w in ("interview", "says", "said", "react", "talks", "интервью", "сказал", "заявил", "мнение")):
        return "interviews", "Интервью"
    if any(w in txt for w in ("recap", "highlights", "beats", "tops", "win", "loss", "hat trick", "shutout", "goals", "score", "обзор", "обыграл", "побед", "хет-трик", "гол", "шайб", "матч")):
        return "reviews", "Обзоры матчей"
    return "nhl", "Новости НХЛ"


def detect_related_teams(text: str) -> list[str]:
    tl = (text or "").lower()
    found: list[str] = []
    for abbr, meta in NHL_TEAMS_META.items():
        short_en = meta["name"].split()[-1].lower()
        ru = meta["ru"].lower()
        if (len(short_en) >= 4 and short_en in tl) or (len(ru) >= 4 and ru in tl):
            found.append(abbr)
        if len(found) >= 3:
            break
    return found


def make_news_id(source: str, url_or_title: str) -> str:
    return hashlib.sha1(f"{source}:{url_or_title}".encode("utf-8")).hexdigest()[:12]


class NhlLiveClient:
    def __init__(self) -> None:
        self._session: Optional[aiohttp.ClientSession] = None
        self._cache: dict[str, tuple[float, Any]] = {}
        self._teams_map: dict[str, dict[str, Any]] = {}
        self._current_season, self._current_season_label = current_nhl_season_label()
        self._active_sources: list[str] = []
        self._init_static_teams()

    def _init_static_teams(self) -> None:
        teams_map: dict[str, dict[str, Any]] = {}
        for abbr, m in NHL_TEAMS_META.items():
            teams_map[abbr] = {
                "id": abbr,
                "abbr": abbr,
                "name": m["ru"],
                "fullName": m["name"],
                "city": m["city"],
                "logoUrl": nhl_logo_url(abbr),
                "conference": m["conf"],
                "conferenceLabel": m["confRu"],
                "division": m["divRu"],
                "divisionEn": m["div"],
                "arena": "",
                "colors": m["colors"],
            }
        self._teams_map = teams_map

    async def ensure_session(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            timeout = aiohttp.ClientTimeout(total=15)
            self._session = aiohttp.ClientSession(headers=HEADERS, timeout=timeout)
        return self._session

    async def close(self) -> None:
        if self._session and not self._session.closed:
            await self._session.close()

    async def _get_json(self, url: str, ttl: float = 15.0) -> Any:
        now = time.monotonic()
        if ttl > 0 and url in self._cache:
            ts, payload = self._cache[url]
            if now - ts < ttl:
                return payload
        session = await self.ensure_session()
        async with session.get(url) as resp:
            if resp.status != 200:
                raise RuntimeError(f"HTTP {resp.status} for {url}")
            data = await resp.json(content_type=None)
            if ttl > 0:
                self._cache[url] = (now, data)
            return data

    async def _get_text(self, url: str, ttl: float = 180.0) -> str:
        now = time.monotonic()
        if ttl > 0 and url in self._cache:
            ts, payload = self._cache[url]
            if now - ts < ttl:
                return payload
        session = await self.ensure_session()
        async with session.get(url, timeout=aiohttp.ClientTimeout(total=10)) as resp:
            if resp.status != 200:
                raise RuntimeError(f"HTTP {resp.status} for {url}")
            text = await resp.text(errors="replace")
            if ttl > 0:
                self._cache[url] = (now, text)
            return text

    async def bootstrap(self) -> dict[str, Any]:
        self._current_season, self._current_season_label = current_nhl_season_label()
        try:
            standings = await self._get_json(f"{NHL_API_BASE}/standings/now", ttl=120.0)
            for row in standings.get("standings") or []:
                abbr = default_text(row.get("teamAbbrev")).upper()
                if not abbr:
                    continue
                conf_code = default_text(row.get("conferenceAbbrev")).upper()
                conf_key = "east" if conf_code == "E" else "west"
                meta = NHL_TEAMS_META.get(abbr, {})
                self._teams_map[abbr] = {
                    "id": abbr,
                    "abbr": abbr,
                    "name": meta.get("ru") or default_text(row.get("teamCommonName")) or default_text(row.get("teamName")),
                    "fullName": default_text(row.get("teamName")) or meta.get("name") or abbr,
                    "city": default_text(row.get("placeName")) or meta.get("city") or "",
                    "logoUrl": row.get("teamLogo") or nhl_logo_url(abbr),
                    "conference": conf_key,
                    "conferenceLabel": "Восточная конференция" if conf_key == "east" else "Западная конференция",
                    "division": meta.get("divRu") or row.get("divisionName") or "",
                    "divisionEn": row.get("divisionName") or meta.get("div") or "",
                    "arena": meta.get("arena", ""),
                    "colors": meta.get("colors", ["#1E293B", "#FF5A36"]),
                }
        except Exception as exc:
            logger.warning("NHL bootstrap standings failed (keeping static 32 teams): %s", exc)

        return {
            "league": "NHL",
            "season": self._current_season_label,
            "teamsCount": len(self._teams_map),
            "sources": ["NHL.com API", "ESPN", "CBS Sports", "Sportsnet", "Championat", "Sports.ru"],
        }

    async def get_teams(self) -> list[dict[str, Any]]:
        if not self._teams_map:
            self._init_static_teams()
        return sorted(self._teams_map.values(), key=lambda t: t["name"])

    def _team_obj(self, abbr: str, raw: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        code = (abbr or "").upper().strip()
        if code in self._teams_map:
            return self._teams_map[code]
        meta = NHL_TEAMS_META.get(code, {})
        name = meta.get("ru") or default_text((raw or {}).get("name")) or code
        logo = (raw or {}).get("logo") or nhl_logo_url(code)
        obj = {
            "id": code,
            "abbr": code,
            "name": name,
            "fullName": meta.get("name") or name,
            "city": default_text((raw or {}).get("placeName")) or meta.get("city") or "",
            "logoUrl": logo,
            "conference": meta.get("conf", "east"),
            "conferenceLabel": meta.get("confRu", ""),
            "division": meta.get("divRu", ""),
            "colors": meta.get("colors", ["#1E293B", "#FF5A36"]),
        }
        if code:
            self._teams_map[code] = obj
        return obj

    def _normalize_game_summary(self, g: dict[str, Any]) -> dict[str, Any]:
        status = classify_nhl_game_state(g.get("gameState") or "")
        dt = parse_iso_to_msk(g.get("startTimeUTC"))
        date_key = dt.strftime("%Y-%m-%d") if dt else (g.get("gameDate") or datetime.datetime.now(MSK).strftime("%Y-%m-%d"))
        time_str = dt.strftime("%H:%M") if dt else "--:--"
        start_ms = int(dt.timestamp() * 1000) if dt else 0

        ht = g.get("homeTeam") or {}
        at = g.get("awayTeam") or {}
        h_abbr = default_text(ht.get("abbrev")).upper()
        a_abbr = default_text(at.get("abbrev")).upper()

        hs = ht.get("score") if status != "scheduled" else None
        as_ = at.get("score") if status != "scheduled" else None
        if status != "scheduled":
            hs = int(hs or 0)
            as_ = int(as_ or 0)

        outcome = g.get("gameOutcome") or {}
        last_type = str(outcome.get("lastPeriodType") or "").upper()
        has_ot = last_type in {"OT", "SO"}
        is_so = last_type == "SO"

        periods: list[dict[str, Any]] = []
        # Extract from linescore or goals if present in /score response
        goals = g.get("goals") or []
        if status != "scheduled" and goals:
            by_p: dict[int, list[int]] = {}
            for gl in goals:
                p = int(gl.get("period") or 1)
                by_p.setdefault(p, [0, 0])
                t_abbr = default_text(gl.get("teamAbbrev")).upper()
                if t_abbr == h_abbr:
                    by_p[p][0] += 1
                elif t_abbr == a_abbr:
                    by_p[p][1] += 1
            for p_num in sorted(by_p.keys()):
                lbl = f"{p_num}П" if p_num <= 3 else ("ОТ" if p_num == 4 else "Б")
                periods.append({"label": lbl, "home": by_p[p_num][0], "away": by_p[p_num][1], "homeShots": None, "awayShots": None})

        return {
            "id": str(g.get("id")),
            "league": "NHL",
            "source": "NHL.com",
            "date": date_key,
            "gameDateET": g.get("gameDate") or "",
            "time": time_str,
            "startAt": start_ms,
            "homeId": h_abbr,
            "awayId": a_abbr,
            "homeTeam": self._team_obj(h_abbr, ht),
            "awayTeam": self._team_obj(a_abbr, at),
            "status": status,
            "gameStateKey": g.get("gameState"),
            "periodNum": (g.get("periodDescriptor") or {}).get("number"),
            "period": format_nhl_period(g, status),
            "homeScore": hs,
            "awayScore": as_,
            "homeSog": ht.get("sog"),
            "awaySog": at.get("sog"),
            "hasOT": has_ot,
            "shootout": is_so,
            "venue": default_text(g.get("venue")),
            "round": f"Регулярный чемпионат НХЛ {self._current_season_label}",
            "featured": status == "live" or (len(goals) >= 4),
            "periods": periods,
            "isReal": True,
        }

    async def _espn_scoreboard_fallback(self, date_key: Optional[str] = None) -> list[dict[str, Any]]:
        q = f"?dates={date_key.replace('-', '')}" if date_key else ""
        data = await self._get_json(f"{ESPN_API_BASE}/scoreboard{q}", ttl=20.0)
        out: list[dict[str, Any]] = []
        for ev in data.get("events") or []:
            comp = (ev.get("competitions") or [{}])[0]
            competitors = comp.get("competitors") or []
            home_c = next((c for c in competitors if c.get("homeAway") == "home"), {})
            away_c = next((c for c in competitors if c.get("homeAway") == "away"), {})
            h_abbr = ((home_c.get("team") or {}).get("abbreviation") or "").upper()
            a_abbr = ((away_c.get("team") or {}).get("abbreviation") or "").upper()
            # Normalize ESPN quirks
            fix = {"TB": "TBL", "LA": "LAK", "SJ": "SJS", "NJ": "NJD", "WAS": "WSH", "UTAH": "UTA", "MON": "MTL"}
            h_abbr = fix.get(h_abbr, h_abbr)
            a_abbr = fix.get(a_abbr, a_abbr)

            st_type = ((ev.get("status") or {}).get("type") or {})
            state_str = str(st_type.get("state") or "").lower()
            status = "live" if state_str == "in" else "finished" if state_str == "post" else "scheduled"
            dt = parse_iso_to_msk(ev.get("date"))
            out.append({
                "id": f"espn-{ev.get('id')}",
                "league": "NHL",
                "source": "ESPN",
                "date": dt.strftime("%Y-%m-%d") if dt else (date_key or datetime.datetime.now(MSK).strftime("%Y-%m-%d")),
                "time": dt.strftime("%H:%M") if dt else "--:--",
                "startAt": int(dt.timestamp() * 1000) if dt else 0,
                "homeId": h_abbr,
                "awayId": a_abbr,
                "homeTeam": self._team_obj(h_abbr),
                "awayTeam": self._team_obj(a_abbr),
                "status": status,
                "period": st_type.get("shortDetail") or ("LIVE" if status == "live" else "Итог" if status == "finished" else "Ожидается"),
                "homeScore": int(home_c.get("score") or 0) if status != "scheduled" else None,
                "awayScore": int(away_c.get("score") or 0) if status != "scheduled" else None,
                "hasOT": "OT" in str(st_type.get("shortDetail") or "").upper() or "SO" in str(st_type.get("shortDetail") or "").upper(),
                "shootout": "SO" in str(st_type.get("shortDetail") or "").upper(),
                "venue": ((comp.get("venue") or {}).get("fullName") or ""),
                "round": f"NHL {self._current_season_label}",
                "featured": status == "live",
                "periods": [],
                "isReal": True,
            })
        return out

    async def get_live_matches(self) -> list[dict[str, Any]]:
        """Возвращает ТОЛЬКО реально идущие прямо сейчас матчи НХЛ."""
        try:
            data = await self._get_json(f"{NHL_API_BASE}/score/now", ttl=8.0)
            games = data.get("games") or []
            live = [self._normalize_game_summary(g) for g in games if classify_nhl_game_state(g.get("gameState") or "") == "live"]
            return live
        except Exception as exc:
            logger.warning("NHL score/now failed, trying ESPN fallback: %s", exc)
            try:
                fb = await self._espn_scoreboard_fallback()
                return [m for m in fb if m["status"] == "live"]
            except Exception:
                return []

    async def get_matches_for_date(self, date_key: str, force_live_check: bool = True) -> list[dict[str, Any]]:
        """Матчи НХЛ за дату в МСК (учитывает разницу часовых поясов с ET/UTC)."""
        try:
            target = datetime.date.fromisoformat(date_key)
        except ValueError:
            target = datetime.datetime.now(MSK).date()
            date_key = target.isoformat()

        today_msk = datetime.datetime.now(MSK).date()
        ttl = 10.0 if abs((target - today_msk).days) <= 1 else 120.0

        # Because NHL games start late evening ET = next morning MSK, fetch both target-1 and target in NHL API
        query_dates = [(target - datetime.timedelta(days=1)).isoformat(), target.isoformat()]
        seen: set[str] = set()
        matches: list[dict[str, Any]] = []

        try:
            results = await asyncio.gather(
                *(self._get_json(f"{NHL_API_BASE}/score/{qd}", ttl=ttl) for qd in query_dates),
                return_exceptions=True,
            )
            any_ok = False
            for res in results:
                if isinstance(res, Exception) or not isinstance(res, dict):
                    continue
                any_ok = True
                for g in res.get("games") or []:
                    norm = self._normalize_game_summary(g)
                    if norm["date"] != date_key:
                        continue
                    if norm["id"] in seen:
                        continue
                    seen.add(norm["id"])
                    matches.append(norm)
            if not any_ok:
                raise RuntimeError("No NHL API date batch succeeded")
        except Exception as exc:
            logger.warning("NHL matches for %s failed, falling back to ESPN: %s", date_key, exc)
            for qd in query_dates:
                try:
                    fb = await self._espn_scoreboard_fallback(qd)
                    for m in fb:
                        if m["date"] == date_key and m["id"] not in seen:
                            seen.add(m["id"])
                            matches.append(m)
                except Exception:
                    continue

        if force_live_check and target == today_msk:
            try:
                live_now = await self.get_live_matches()
                live_by_id = {m["id"]: m for m in live_now}
                for i, m in enumerate(matches):
                    if m["id"] in live_by_id:
                        matches[i] = live_by_id[m["id"]]
            except Exception:
                pass

        order = {"live": 0, "scheduled": 1, "finished": 2}
        matches.sort(key=lambda m: (order.get(m["status"], 9), m.get("startAt") or 0))
        return matches

    async def get_matches_window(self) -> list[dict[str, Any]]:
        """Вчера + Сегодня + Завтра (по МСК, без дублей)."""
        today = datetime.datetime.now(MSK).date()
        keys = [(today + datetime.timedelta(days=d)).isoformat() for d in (-1, 0, 1)]
        batches = await asyncio.gather(*(self.get_matches_for_date(k, force_live_check=(k == today.isoformat())) for k in keys))
        seen: set[str] = set()
        out: list[dict[str, Any]] = []
        for b in batches:
            for m in b:
                if m["id"] not in seen:
                    seen.add(m["id"])
                    out.append(m)
        order = {"live": 0, "scheduled": 1, "finished": 2}
        out.sort(key=lambda m: (order.get(m["status"], 9), m.get("startAt") or 0))
        return out

    async def get_match_detail(self, match_id: str) -> Optional[dict[str, Any]]:
        if str(match_id).startswith("espn-"):
            return None

        landing, boxscore = await asyncio.gather(
            self._get_json(f"{NHL_API_BASE}/gamecenter/{match_id}/landing", ttl=8.0),
            self._get_json(f"{NHL_API_BASE}/gamecenter/{match_id}/boxscore", ttl=8.0),
            return_exceptions=True,
        )
        if isinstance(landing, Exception) or not isinstance(landing, dict):
            return None
        if isinstance(boxscore, Exception) or not isinstance(boxscore, dict):
            boxscore = {}

        base = self._normalize_game_summary(landing)
        h_abbr = base["homeId"]
        a_abbr = base["awayId"]

        # Period-by-period goals & shots from summary.linescore + shotsByPeriod
        summary = landing.get("summary") or {}
        linescore = (summary.get("linescore") or {}).get("byPeriod") or []
        shots_by_p = {
            (p.get("periodDescriptor") or {}).get("number"): (int(p.get("home") or 0), int(p.get("away") or 0))
            for p in (summary.get("shotsByPeriod") or [])
        }
        periods = []
        for bp in linescore:
            pd = bp.get("periodDescriptor") or {}
            pn = pd.get("number")
            pt = str(pd.get("periodType") or "REG").upper()
            lbl = "Б" if pt == "SO" else ("ОТ" if pt == "OT" else f"{pn}П")
            sh = shots_by_p.get(pn, (None, None))
            periods.append({
                "label": lbl,
                "home": int(bp.get("home") or 0),
                "away": int(bp.get("away") or 0),
                "homeShots": sh[0],
                "awayShots": sh[1],
            })
        if periods:
            base["periods"] = periods

        # Team game stats from summary.teamGameStats
        tgs_map: dict[str, tuple[Any, Any]] = {}
        for st in (summary.get("teamGameStats") or []):
            cat = st.get("category")
            if cat:
                tgs_map[cat] = (st.get("homeValue"), st.get("awayValue"))

        def parse_pct(val: Any) -> int:
            if val is None:
                return 0
            try:
                f = float(val)
                return round(f * 100) if 0 < f <= 1 else round(f)
            except Exception:
                return 0

        def parse_int_pair(cat: str, default: tuple[int, int] = (0, 0)) -> list[int]:
            hv, av = tgs_map.get(cat, default)
            try:
                return [int(hv or 0), int(av or 0)]
            except Exception:
                return list(default)

        pp_home_str = str(tgs_map.get("powerPlay", ("0/0", "0/0"))[0] or "0/0")
        pp_away_str = str(tgs_map.get("powerPlay", ("0/0", "0/0"))[1] or "0/0")
        pp_pct_h = parse_pct(tgs_map.get("powerPlayPctg", (0, 0))[0])
        pp_pct_a = parse_pct(tgs_map.get("powerPlayPctg", (0, 0))[1])
        fo_pct_h = parse_pct(tgs_map.get("faceoffWinningPctg", (0.5, 0.5))[0]) or 50
        fo_pct_a = parse_pct(tgs_map.get("faceoffWinningPctg", (0.5, 0.5))[1]) or (100 - fo_pct_h)

        sog_pair = parse_int_pair("sog", (int((landing.get("homeTeam") or {}).get("sog") or 0), int((landing.get("awayTeam") or {}).get("sog") or 0)))
        stats = {
            "shots": sog_pair,
            "sog": sog_pair,
            "pim": parse_int_pair("pim"),
            "ppPct": [pp_pct_h, pp_pct_a],
            "ppRatio": [pp_home_str, pp_away_str],
            "faceoffPct": [fo_pct_h, fo_pct_a],
            "faceoffWins": [0, 0],
            "blocks": parse_int_pair("blockedShots"),
            "hits": parse_int_pair("hits"),
        }

        # Events: Goals & Penalties
        events: list[dict[str, Any]] = []
        momentum = [0] * 12

        def clock_to_total_sec(period_num: int, time_in_period: str) -> int:
            try:
                mm, ss = time_in_period.split(":")
                return (max(1, period_num) - 1) * 1200 + int(mm) * 60 + int(ss)
            except Exception:
                return max(0, (period_num - 1) * 1200)

        for p_block in (summary.get("scoring") or []):
            pd = p_block.get("periodDescriptor") or {}
            p_num = int(pd.get("number") or 1)
            for g in (p_block.get("goals") or []):
                t_abbr = default_text(g.get("teamAbbrev")).upper()
                tip = g.get("timeInPeriod") or "00:00"
                sec = clock_to_total_sec(p_num, tip)
                assists = ", ".join(
                    f"{default_text(a.get('name'))}" for a in (g.get("assists") or []) if default_text(a.get("name"))
                )
                strength = str(g.get("strength") or "ev").upper()
                sit_lbl = "Большинство" if strength == "PP" else ("Меньшинство" if strength == "SH" else "Равн.")
                scorer = default_text(g.get("name")) or f"{default_text(g.get('firstName'))} {default_text(g.get('lastName'))}".strip()
                events.append({
                    "type": "goal",
                    "seconds": sec,
                    "time": f"{p_num}П {tip}",
                    "period": p_num,
                    "teamId": t_abbr,
                    "scoreAfter": f"{g.get('homeScore', 0)}:{g.get('awayScore', 0)}",
                    "player": scorer,
                    "assists": assists,
                    "situation": sit_lbl,
                })
                bucket = min(11, max(0, sec // 300))
                momentum[bucket] += 45 if t_abbr == h_abbr else -45

        for p_block in (summary.get("penalties") or []):
            pd = p_block.get("periodDescriptor") or {}
            p_num = int(pd.get("number") or 1)
            for pen in (p_block.get("penalties") or []):
                t_abbr = default_text(pen.get("teamAbbrev")).upper()
                tip = pen.get("timeInPeriod") or "00:00"
                sec = clock_to_total_sec(p_num, tip)
                player_name = default_text(pen.get("committedByPlayer")) or "Игрок"
                events.append({
                    "type": "penalty",
                    "seconds": sec,
                    "time": f"{p_num}П {tip}",
                    "period": p_num,
                    "teamId": t_abbr,
                    "player": player_name,
                    "reason": pen.get("descKey") or "Нарушение",
                    "duration": f"{pen.get('duration', 2)} мин",
                })
                bucket = min(11, max(0, sec // 300))
                momentum[bucket] += -15 if t_abbr == h_abbr else 15

        events.sort(key=lambda x: x["seconds"])

        # Rosters from boxscore.playerByGameStats
        pbgs = boxscore.get("playerByGameStats") or {}

        def norm_box_roster(side_key: str) -> dict[str, list[dict[str, Any]]]:
            side = pbgs.get(side_key) or {}
            def map_skaters(items: list[dict[str, Any]], pos_lbl: str) -> list[dict[str, Any]]:
                out = []
                for p in items or []:
                    out.append({
                        "id": str(p.get("playerId")),
                        "num": p.get("sweaterNumber") or "—",
                        "name": default_text(p.get("name")),
                        "photoUrl": p.get("headshot") or "",
                        "pos": pos_lbl,
                        "goals": int(p.get("goals") or 0),
                        "assists": int(p.get("assists") or 0),
                        "points": int(p.get("points") or 0),
                        "shots": int(p.get("sog") or 0),
                        "hits": int(p.get("hits") or 0),
                        "bls": int(p.get("blockedShots") or 0),
                        "pim": int(p.get("pim") or 0),
                        "toi": p.get("toi") or "",
                        "games": None,
                    })
                return out

            goalies = []
            for p in side.get("goalies") or []:
                sv_raw = p.get("savePctg")
                sv_pct = None
                if sv_raw is not None and sv_raw != "":
                    try:
                        sv_f = float(sv_raw)
                        sv_pct = round(sv_f * 100, 1) if sv_f <= 1 else round(sv_f, 1)
                    except (TypeError, ValueError):
                        sv_pct = None
                goalies.append({
                    "id": str(p.get("playerId")),
                    "num": p.get("sweaterNumber") or "—",
                    "name": default_text(p.get("name")),
                    "photoUrl": p.get("headshot") or "",
                    "pos": "ВРТ",
                    "svPct": sv_pct,
                    "sv": p.get("saves") or p.get("saveShotsAgainst") or "",
                    "toi": p.get("toi") or "",
                })
            return {
                "goalies": goalies,
                "defenders": map_skaters(side.get("defense"), "ЗАЩ"),
                "forwards": map_skaters(side.get("forwards"), "НАП"),
            }

        # Three stars as text events summary
        text_events = []
        for idx, star in enumerate((summary.get("threeStars") or []), 1):
            nm = default_text(star.get("name"))
            if nm:
                text_events.append({
                    "time": f"★{idx}",
                    "text": f"Звезда матча #{idx}: {nm} ({default_text(star.get('teamAbbrev'))}) — {star.get('goals', 0)}+{star.get('assists', 0)} ({star.get('points', 0)} очк.)" if star.get("position") != "G" else f"Звезда матча #{idx}: {nm} ({default_text(star.get('teamAbbrev'))}) — SV% {round(float(star.get('savePctg') or 0)*100, 1)}%",
                    "score": "",
                })

        # Season series H2H from matchup
        series_games = []
        wins_a = 0
        wins_b = 0
        for sg in ((landing.get("matchup") or {}).get("seasonSeries") or []):
            s_state = classify_nhl_game_state(sg.get("gameState") or "")
            if s_state != "finished":
                continue
            gh = (sg.get("homeTeam") or {})
            ga = (sg.get("awayTeam") or {})
            gh_ab = default_text(gh.get("abbrev")).upper()
            ga_ab = default_text(ga.get("abbrev")).upper()
            gh_sc = int(gh.get("score") or 0)
            ga_sc = int(ga.get("score") or 0)
            winner = gh_ab if gh_sc > ga_sc else ga_ab
            if winner == h_abbr:
                wins_a += 1
            elif winner == a_abbr:
                wins_b += 1
            dt_sg = parse_iso_to_msk(sg.get("startTimeUTC"))
            series_games.append({
                "id": str(sg.get("id")),
                "date": dt_sg.strftime("%Y-%m-%d") if dt_sg else (sg.get("gameDate") or ""),
                "homeId": gh_ab,
                "awayId": ga_ab,
                "homeName": self._team_obj(gh_ab)["name"],
                "awayName": self._team_obj(ga_ab)["name"],
                "homeScore": gh_sc,
                "awayScore": ga_sc,
                "ot": str((sg.get("gameOutcome") or {}).get("lastPeriodType") or "").upper() in {"OT", "SO"},
            })

        base.update({
            "stats": stats,
            "events": events,
            "textEvents": text_events,
            "momentum": momentum,
            "rosters": {
                "home": norm_box_roster("homeTeam"),
                "away": norm_box_roster("awayTeam"),
            },
            "h2h": {
                "teamAId": h_abbr,
                "teamBId": a_abbr,
                "winsA": wins_a,
                "winsB": wins_b,
                "total": len(series_games),
                "games": series_games,
            },
            "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
        })
        return base

    async def get_standings(self, season_key: str = "") -> dict[str, Any]:
        data = await self._get_json(f"{NHL_API_BASE}/standings/now", ttl=90.0)
        rows_raw = data.get("standings") or []

        def map_streak(code: str, cnt: int) -> str:
            c = (code or "").upper()
            ru = "В" if c == "W" else ("П" if c == "L" else "ОТ")
            return f"{ru}{cnt}"

        def norm_row(r: dict[str, Any]) -> dict[str, Any]:
            abbr = default_text(r.get("teamAbbrev")).upper()
            gp = max(1, int(r.get("gamesPlayed") or 0))
            gf = int(r.get("goalFor") or 0)
            ga = int(r.get("goalAgainst") or 0)
            w = int(r.get("wins") or 0)
            l = int(r.get("losses") or 0)
            otl = int(r.get("otLosses") or 0)
            pts = int(r.get("points") or 0)
            pts_pct = round(float(r.get("pointPctg") or 0) * 100, 1)
            conf_key = "east" if default_text(r.get("conferenceAbbrev")).upper() == "E" else "west"
            t = self._team_obj(abbr)
            return {
                "teamId": abbr,
                "teamName": t["name"],
                "fullName": t["fullName"],
                "logoUrl": r.get("teamLogo") or nhl_logo_url(abbr),
                "conference": conf_key,
                "division": t["division"],
                "games": int(r.get("gamesPlayed") or 0),
                "wins": w,
                "regWins": int(r.get("regulationWins") or 0),
                "otWins": max(0, w - int(r.get("regulationWins") or 0)),
                "otLosses": otl,
                "losses": l + otl,
                "points": pts,
                "ptsPct": pts_pct,
                "gf": gf,
                "ga": ga,
                "l10": f"{r.get('l10Wins', 0)}-{r.get('l10Losses', 0)}-{r.get('l10OtLosses', 0)}",
                "streak": map_streak(r.get("streakCode") or "", int(r.get("streakCount") or 0)),
                "avg": {
                    "gf": round(gf / gp, 2),
                    "ga": round(ga / gp, 2),
                    "sog": None,
                    "ppPct": None,
                    "pkPct": None,
                },
                "form": [],
            }

        east = [norm_row(r) for r in rows_raw if default_text(r.get("conferenceAbbrev")).upper() == "E"]
        west = [norm_row(r) for r in rows_raw if default_text(r.get("conferenceAbbrev")).upper() == "W"]

        sort_key = lambda x: (x["points"], x["ptsPct"], x["regWins"], x["wins"], x["gf"] - x["ga"], x["gf"])
        east.sort(key=sort_key, reverse=True)
        west.sort(key=sort_key, reverse=True)
        for i, row in enumerate(east, 1):
            row["rank"] = i
        for i, row in enumerate(west, 1):
            row["rank"] = i

        return {
            "season": self._current_season,
            "seasonLabel": self._current_season_label,
            "east": east,
            "west": west,
            "source": "NHL.com",
            "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
        }

    async def get_players(self) -> dict[str, Any]:
        sk_raw, gl_raw = await asyncio.gather(
            self._get_json(f"{NHL_API_BASE}/skater-stats-leaders/current?categories=points,goals,assists,plusMinus&limit=25", ttl=180.0),
            self._get_json(f"{NHL_API_BASE}/goalie-stats-leaders/current?categories=savePctg,goalsAgainstAverage,shutouts,wins&limit=20", ttl=180.0),
            return_exceptions=True,
        )

        skater_map: dict[str, dict[str, Any]] = {}
        if isinstance(sk_raw, dict):
            field_map = {"points": "points", "goals": "goals", "assists": "assists", "plusMinus": "plusMinus"}
            for cat, dst in field_map.items():
                for p in sk_raw.get(cat) or []:
                    pid = str(p.get("id"))
                    abbr = default_text(p.get("teamAbbrev")).upper()
                    t = self._team_obj(abbr)
                    entry = skater_map.setdefault(pid, {
                        "id": pid,
                        "name": f"{default_text(p.get('firstName'))} {default_text(p.get('lastName'))}".strip(),
                        "num": p.get("sweaterNumber") or "—",
                        "photoUrl": p.get("headshot") or "",
                        "pos": map_pos_ru(p.get("position") or "F"),
                        "teamId": abbr,
                        "teamName": t["name"],
                        "games": 0,
                        "points": 0,
                        "goals": 0,
                        "assists": 0,
                        "pim": 0,
                        "plusMinus": 0,
                    })
                    entry[dst] = int(p.get("value") or 0)

        skaters = sorted(skater_map.values(), key=lambda x: (x["points"], x["goals"], x["assists"]), reverse=True)

        goalie_map: dict[str, dict[str, Any]] = {}
        if isinstance(gl_raw, dict):
            for cat in ("savePctg", "goalsAgainstAverage", "shutouts", "wins"):
                for p in gl_raw.get(cat) or []:
                    pid = str(p.get("id"))
                    abbr = default_text(p.get("teamAbbrev")).upper()
                    t = self._team_obj(abbr)
                    entry = goalie_map.setdefault(pid, {
                        "id": pid,
                        "name": f"{default_text(p.get('firstName'))} {default_text(p.get('lastName'))}".strip(),
                        "num": p.get("sweaterNumber") or "—",
                        "photoUrl": p.get("headshot") or "",
                        "pos": "ВРТ",
                        "teamId": abbr,
                        "teamName": t["name"],
                        "games": 0,
                        "svPct": 0.0,
                        "gaa": 0.0,
                        "shutouts": 0,
                        "wins": 0,
                    })
                    val = p.get("value")
                    if cat == "savePctg" and val is not None:
                        entry["svPct"] = round(float(val) * 100, 1) if float(val) <= 1 else round(float(val), 1)
                    elif cat == "goalsAgainstAverage" and val is not None:
                        entry["gaa"] = round(float(val), 2)
                    elif cat == "shutouts" and val is not None:
                        entry["shutouts"] = int(val)
                    elif cat == "wins" and val is not None:
                        entry["wins"] = int(val)

        goalies = sorted(goalie_map.values(), key=lambda x: (x["svPct"], -x["gaa"]), reverse=True)
        return {"skaters": skaters, "goalies": goalies, "source": "NHL.com"}

    def _parse_rss_xml(self, xml_text: str, source_name: str, lang: str) -> list[dict[str, Any]]:
        articles: list[dict[str, Any]] = []
        try:
            root = ET.fromstring(xml_text)
        except Exception as exc:
            logger.warning("RSS parse failed for %s: %s", source_name, exc)
            return []

        items = root.findall(".//item")
        is_atom = False
        if not items:
            # Atom fallback
            ns = {"atom": "http://www.w3.org/2005/Atom"}
            items = root.findall(".//atom:entry", ns)
            is_atom = True

        for item in items[:15]:
            if is_atom:
                ns = {"atom": "http://www.w3.org/2005/Atom"}
                title = html.unescape((item.findtext("atom:title", default="", namespaces=ns) or "").strip())
                link_el = item.find("atom:link", ns)
                link = (link_el.attrib.get("href") if link_el is not None else "").strip()
                raw_desc = item.findtext("atom:summary", default="", namespaces=ns) or item.findtext("atom:content", default="", namespaces=ns) or ""
                pub_raw = (item.findtext("atom:published", default="", namespaces=ns) or item.findtext("atom:updated", default="", namespaces=ns) or "").strip()
            else:
                title = html.unescape((item.findtext("title") or "").strip())
                link = (item.findtext("link") or "").strip()
                raw_desc = item.findtext("description") or item.findtext("summary") or ""
                pub_raw = (item.findtext("pubDate") or item.findtext("published") or "").strip()
            if not title:
                continue
            desc = strip_html_text(raw_desc)
            excerpt = desc[:210] + ("…" if len(desc) > 210 else "")

            # Image extraction (enclosure, media:content, media:thumbnail, or inline <img>)
            img = ""
            enc = item.find("enclosure")
            if enc is not None and str(enc.attrib.get("type", "")).startswith("image"):
                img = enc.attrib.get("url") or ""
            if not img:
                for el in item:
                    tag_low = el.tag.lower()
                    if ("content" in tag_low or "thumbnail" in tag_low) and el.attrib.get("url"):
                        img = el.attrib["url"]
                        break
            if not img and "<img" in raw_desc.lower():
                m = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', raw_desc, flags=re.IGNORECASE)
                if m:
                    img = m.group(1)

            dt: Optional[datetime.datetime] = None
            if pub_raw:
                try:
                    dt = email.utils.parsedate_to_datetime(pub_raw)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=datetime.timezone.utc)
                    dt = dt.astimezone(MSK)
                except Exception:
                    dt = parse_iso_to_msk(pub_raw)
            ts_ms = int(dt.timestamp() * 1000) if dt else 0
            cat, cat_lbl = classify_news_category(title, excerpt)
            articles.append({
                "id": make_news_id(source_name, link or title),
                "category": cat,
                "categoryLabel": cat_lbl,
                "source": source_name,
                "lang": lang,
                "externalUrl": link,
                "title": title,
                "excerpt": excerpt,
                "image": img,
                "date": dt.strftime("%Y-%m-%d") if dt else "",
                "time": dt.strftime("%H:%M") if dt else "",
                "timestamp": ts_ms,
                "readMin": max(1, min(6, len(desc.split()) // 120 + 1)),
                "featured": False,
                "relatedTeams": detect_related_teams(f"{title} {excerpt}"),
                "body": [desc] if desc else [title],
            })
        return articles

    async def get_news(self, limit: int = 36) -> list[dict[str, Any]]:
        """Агрегация актуальных новостей НХЛ из всех популярных источников."""
        cache_key = "__nhl_multi_news__"
        now = time.monotonic()
        if cache_key in self._cache and now - self._cache[cache_key][0] < 180:
            return self._cache[cache_key][1]

        async def fetch_espn_json() -> list[dict[str, Any]]:
            data = await self._get_json(f"{ESPN_API_BASE}/news?limit=18", ttl=180.0)
            out: list[dict[str, Any]] = []
            for a in data.get("articles") or []:
                title = (a.get("headline") or "").strip()
                if not title:
                    continue
                desc = strip_html_text(a.get("description") or "")
                link = (((a.get("links") or {}).get("web") or {}).get("href") or "").strip()
                imgs = a.get("images") or []
                img = imgs[0].get("url", "") if imgs else ""
                dt = parse_iso_to_msk(a.get("published"))
                cat, cat_lbl = classify_news_category(title, desc)
                out.append({
                    "id": make_news_id("ESPN", link or title),
                    "category": cat,
                    "categoryLabel": cat_lbl,
                    "source": "ESPN",
                    "lang": "en",
                    "externalUrl": link,
                    "title": title,
                    "excerpt": desc[:210] + ("…" if len(desc) > 210 else ""),
                    "image": img,
                    "date": dt.strftime("%Y-%m-%d") if dt else "",
                    "time": dt.strftime("%H:%M") if dt else "",
                    "timestamp": int(dt.timestamp() * 1000) if dt else 0,
                    "readMin": 2,
                    "featured": False,
                    "relatedTeams": detect_related_teams(f"{title} {desc}"),
                    "body": [desc] if desc else [title],
                })
            return out

        async def fetch_rss(feed: dict[str, str]) -> list[dict[str, Any]]:
            xml_text = await self._get_text(feed["url"], ttl=180.0)
            return self._parse_rss_xml(xml_text, feed["name"], feed["lang"])

        results = await asyncio.gather(
            fetch_espn_json(),
            *(fetch_rss(f) for f in NEWS_RSS_FEEDS),
            return_exceptions=True,
        )

        seen_titles: set[str] = set()
        merged: list[dict[str, Any]] = []
        active_sources: set[str] = set()
        for res in results:
            if isinstance(res, Exception) or not res:
                continue
            for art in res:
                norm_t = re.sub(r"[^a-zа-я0-9]", "", art["title"].lower())[:48]
                if not norm_t or norm_t in seen_titles:
                    continue
                seen_titles.add(norm_t)
                active_sources.add(art["source"])
                merged.append(art)

        # Put freshest first; prioritize articles with images for hero
        merged.sort(key=lambda a: (a.get("timestamp") or 0), reverse=True)
        merged = merged[:limit]
        if merged:
            with_img = next((a for a in merged if a.get("image")), merged[0])
            with_img["featured"] = True

        self._active_sources = sorted(active_sources)
        if merged:
            self._cache[cache_key] = (now, merged)
        return merged

    async def get_team_detail(self, team_id: str, season_key: str = "") -> Optional[dict[str, Any]]:
        abbr = str(team_id).upper().strip()
        if abbr not in NHL_TEAMS_META:
            return None

        standings_t, roster_t, stats_t, sched_t = await asyncio.gather(
            self.get_standings(season_key),
            self._get_json(f"{NHL_API_BASE}/roster/{abbr}/current", ttl=300.0),
            self._get_json(f"{NHL_API_BASE}/club-stats/{abbr}/now", ttl=180.0),
            self._get_json(f"{NHL_API_BASE}/club-schedule-season/{abbr}/now", ttl=120.0),
            return_exceptions=True,
        )

        standing = None
        if isinstance(standings_t, dict):
            all_rows = standings_t.get("east", []) + standings_t.get("west", [])
            standing = next((r for r in all_rows if r["teamId"] == abbr), None)

        stat_by_id: dict[str, dict[str, Any]] = {}
        if isinstance(stats_t, dict):
            for p in (stats_t.get("skaters") or []) + (stats_t.get("goalies") or []):
                stat_by_id[str(p.get("playerId"))] = p

        def norm_players(items: list[dict[str, Any]], pos_lbl: str, is_goalie: bool = False) -> list[dict[str, Any]]:
            out = []
            for p in items or []:
                pid = str(p.get("id"))
                st = stat_by_id.get(pid, {})
                entry: dict[str, Any] = {
                    "id": pid,
                    "num": p.get("sweaterNumber") or "—",
                    "name": f"{default_text(p.get('firstName'))} {default_text(p.get('lastName'))}".strip(),
                    "photoUrl": p.get("headshot") or "",
                    "pos": pos_lbl,
                    "games": st.get("gamesPlayed"),
                }
                if is_goalie:
                    sv = st.get("savePercentage")
                    entry["svPct"] = None
                    if sv is not None and sv != "":
                        try:
                            sv_f = float(sv)
                            entry["svPct"] = round(sv_f * 100, 1) if sv_f <= 1 else round(sv_f, 1)
                        except (TypeError, ValueError):
                            entry["svPct"] = None
                    gaa_v = st.get("goalsAgainstAverage")
                    try:
                        entry["gaa"] = round(float(gaa_v), 2) if gaa_v is not None and gaa_v != "" else None
                    except (TypeError, ValueError):
                        entry["gaa"] = None
                else:
                    entry["goals"] = int(st.get("goals") or 0)
                    entry["assists"] = int(st.get("assists") or 0)
                    entry["points"] = int(st.get("points") or 0)
                out.append(entry)
            return out

        roster = {"goalies": [], "defenders": [], "forwards": []}
        if isinstance(roster_t, dict):
            roster = {
                "goalies": norm_players(roster_t.get("goalies") or [], "ВРТ", True),
                "defenders": norm_players(roster_t.get("defensemen") or [], "ЗАЩ"),
                "forwards": norm_players(roster_t.get("forwards") or [], "НАП"),
            }

        recent_upcoming: list[dict[str, Any]] = []
        if isinstance(sched_t, dict):
            now_ms = int(time.time() * 1000)
            norm_games = [self._normalize_game_summary(g) for g in (sched_t.get("games") or [])]
            finished = [g for g in norm_games if g["status"] == "finished"][-4:]
            upcoming = [g for g in norm_games if g["status"] != "finished" and (g["startAt"] >= now_ms - 6 * 3600 * 1000)][:4]
            recent_upcoming = list(reversed(finished)) + upcoming
            recent_upcoming.sort(key=lambda g: g.get("startAt") or 0, reverse=True)

        info = dict(self._team_obj(abbr))
        return {
            "team": info,
            "standing": standing,
            "roster": roster,
            "matches": recent_upcoming[:8],
            "source": "NHL.com",
        }

    async def get_h2h(self, team_a_id: str, team_b_id: str) -> dict[str, Any]:
        ab_a = str(team_a_id).upper().strip()
        ab_b = str(team_b_id).upper().strip()
        try:
            sched = await self._get_json(f"{NHL_API_BASE}/club-schedule-season/{ab_a}/now", ttl=180.0)
        except Exception:
            return {"teamAId": ab_a, "teamBId": ab_b, "winsA": 0, "winsB": 0, "total": 0, "games": [], "note": "Не удалось загрузить расписание сезона."}

        wins_a = 0
        wins_b = 0
        games_out: list[dict[str, Any]] = []
        for g in sched.get("games") or []:
            h_ab = default_text((g.get("homeTeam") or {}).get("abbrev")).upper()
            a_ab = default_text((g.get("awayTeam") or {}).get("abbrev")).upper()
            if {h_ab, a_ab} != {ab_a, ab_b}:
                continue
            if classify_nhl_game_state(g.get("gameState") or "") != "finished":
                continue
            hs = int((g.get("homeTeam") or {}).get("score") or 0)
            as_ = int((g.get("awayTeam") or {}).get("score") or 0)
            winner = h_ab if hs > as_ else a_ab
            if winner == ab_a:
                wins_a += 1
            elif winner == ab_b:
                wins_b += 1
            dt = parse_iso_to_msk(g.get("startTimeUTC"))
            games_out.append({
                "id": str(g.get("id")),
                "date": dt.strftime("%Y-%m-%d") if dt else (g.get("gameDate") or ""),
                "homeId": h_ab,
                "awayId": a_ab,
                "homeName": self._team_obj(h_ab)["name"],
                "awayName": self._team_obj(a_ab)["name"],
                "homeScore": hs,
                "awayScore": as_,
                "ot": str((g.get("gameOutcome") or {}).get("lastPeriodType") or "").upper() in {"OT", "SO"},
            })

        games_out.sort(key=lambda x: x["date"], reverse=True)
        return {
            "teamAId": ab_a,
            "teamBId": ab_b,
            "winsA": wins_a,
            "winsB": wins_b,
            "total": len(games_out),
            "games": games_out,
            "note": "Очные встречи в текущем сезоне НХЛ." if not games_out else "",
        }
