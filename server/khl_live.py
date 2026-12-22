"""
KHL IQ — Реальный асинхронный движок получения данных КХЛ.
Источник: официальный мобильный JSON API КХЛ (https://khl.api.webcaster.pro/api/khl_mobile/)
БЕЗ тестовых/фальшивых данных: если матчи сейчас не идут, список LIVE строго пустой.
"""

from __future__ import annotations

import asyncio
import datetime
import html
import logging
import re
import time
from typing import Any, Optional

import aiohttp

logger = logging.getLogger("khl_iq.live")

KHL_API_BASE = "https://khl.api.webcaster.pro/api/khl_mobile"
MSK = datetime.timezone(datetime.timedelta(hours=3))

HEADERS = {
    "User-Agent": "KHL/4.30.0 (TelegramMiniApp; KHL-IQ)",
    "Accept": "application/json",
}

LIVE_STATES = {
    "in_progress",
    "live",
    "online",
    "started",
    "pause",
    "intermission",
    "break",
    "overtime",
    "shootout",
    "bullitt",
}

DEFAULT_TEAM_COLORS = {
    "16": ["#D71920", "#4DA3FF"],   # ЦСКА
    "26": ["#C8102E", "#00E879"],   # Локомотив
    "29": ["#0B4EA2", "#E11D48"],   # СКА
    "17": ["#DC2626", "#FFFFFF"],   # Спартак
    "24": ["#1656B4", "#FFFFFF"],   # Динамо М
    "38": ["#006BB6", "#00E879"],   # Динамо Мн
    "10": ["#DC2626", "#FBBF24"],   # Авангард
    "28": ["#1E293B", "#FFFFFF"],   # Трактор
    "46": ["#00A3E0", "#FCD116"],   # Барыс
}

# Short Russian abbreviations for fallback crests
def make_abbr(name: str) -> str:
    n = (name or "KHL").replace("ХК ", "").replace("Шанхайские ", "").strip()
    mapping = {
        "Локомотив": "ЛОК", "ЦСКА": "ЦСКА", "Динамо М": "ДИН", "Динамо Мск": "ДИН",
        "Динамо Мн": "ДМН", "Северсталь": "СЕВ", "СКА": "СКА", "Спартак": "СПА",
        "Торпедо": "ТОР", "Лада": "ЛАД", "Сочи": "СОЧ", "Шанхайские Драконы": "ШДР",
        "Драконы": "ШДР", "Куньлунь РС": "ШДР", "Металлург Мг": "ММГ", "Трактор": "ТРА",
        "Ак Барс": "АКБ", "Автомобилист": "АВТ", "Нефтехимик": "НХК", "Авангард": "АВГ",
        "Салават Юлаев": "СЮ", "Сибирь": "СИБ", "Адмирал": "АДМ", "Амур": "АМУ",
        "Барыс": "БАР",
    }
    if n in mapping:
        return mapping[n]
    return re.sub(r"[^А-ЯA-Z0-9]", "", n.upper())[:3] or "KHL"


def strip_html(raw: str) -> list[str]:
    if not raw:
        return []
    text = html.unescape(raw)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</(?:p|div|h[1-6]|li)>", "\n\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    lines = [re.sub(r"[ \t]+", " ", p).strip() for p in text.split("\n")]
    return [p for p in lines if p]


def parse_score_pair(score_str: Optional[str]) -> tuple[Optional[int], Optional[int]]:
    if not score_str or ":" not in str(score_str):
        return None, None
    parts = str(score_str).split(":", 1)
    try:
        return int(parts[0].strip()), int(parts[1].strip())
    except ValueError:
        return None, None


def fmt_seconds(sec: Optional[int]) -> str:
    if sec is None:
        return "00:00"
    sec = max(0, int(sec))
    return f"{sec // 60:02d}:{sec % 60:02d}"


def ts_ms_to_msk(ts_ms: Optional[int]) -> Optional[datetime.datetime]:
    if not ts_ms:
        return None
    try:
        val = float(ts_ms)
        if val > 1e12:
            val /= 1000.0
        return datetime.datetime.fromtimestamp(val, MSK)
    except Exception:
        return None


def classify_status(ev: dict[str, Any]) -> str:
    state_key = str(ev.get("game_state_key") or "").lower()
    period = ev.get("period")

    if state_key in {"finished", "ended", "final", "closed", "cancelled", "canceled"} or period == -1:
        return "finished"

    if state_key in LIVE_STATES:
        return "live"

    if isinstance(period, int) and period >= 1 and state_key not in {"not_yet_started", "scheduled", "announced"}:
        return "live"

    return "scheduled"


def format_period_label(ev: dict[str, Any], status: str) -> str:
    if status == "finished":
        scores = ev.get("scores") or {}
        if scores.get("bullitt"):
            return "Итоговый счёт (Б)"
        if scores.get("overtime"):
            return "Итоговый счёт (ОТ)"
        return "Итоговый счёт"

    if status == "scheduled":
        dt = ts_ms_to_msk(ev.get("start_at"))
        return f"Начало в {dt.strftime('%H:%M')} МСК" if dt else "Ожидается"

    # LIVE status — extract exact real period + time from API
    period = ev.get("period")
    state_key = str(ev.get("game_state_key") or "").lower()
    timer = ev.get("timer") or ev.get("period_time") or ev.get("current_time")

    if state_key in {"intermission", "pause", "break"}:
        p_txt = f"После {period}-го пер." if isinstance(period, int) and period in (1, 2, 3) else "Перерыв"
        return f"{p_txt} • Перерыв"

    if period == 4 or state_key == "overtime":
        base = "Овертайм"
    elif period == 5 or state_key in {"shootout", "bullitt"}:
        base = "Буллиты"
    elif isinstance(period, int) and period in (1, 2, 3):
        base = f"{period}-й период"
    else:
        base = "Идёт матч"

    if timer:
        return f"{base} • {timer}"

    # Fallback: check latest goal or text event timestamp if present
    text_events = ev.get("text_events") or []
    if text_events:
        latest = max(text_events, key=lambda x: x.get("seconds") or 0)
        secs = latest.get("seconds")
        if isinstance(secs, (int, float)) and secs > 0:
            p_sec = int(secs) % 1200 if period in (1, 2, 3) else int(secs)
            return f"{base} • {fmt_seconds(p_sec)}"

    return base


class KhlLiveClient:
    def __init__(self) -> None:
        self._session: Optional[aiohttp.ClientSession] = None
        self._cache: dict[str, tuple[float, Any]] = {}
        self._current_stage_id: int = 407
        self._current_season: str = "2026/2027"
        self._teams_map: dict[str, dict[str, Any]] = {}
        self._stage_by_season: dict[str, int] = {"2026-2027": 407, "2025-2026": 370}
        self._date_page_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
        self._total_pages_hint: int = 46

    async def ensure_session(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            timeout = aiohttp.ClientTimeout(total=15)
            self._session = aiohttp.ClientSession(headers=HEADERS, timeout=timeout)
        return self._session

    async def close(self) -> None:
        if self._session and not self._session.closed:
            await self._session.close()

    async def _get_json(self, path: str, ttl: float = 15.0) -> Any:
        now = time.monotonic()
        if ttl > 0 and path in self._cache:
            ts, payload = self._cache[path]
            if now - ts < ttl:
                return payload

        session = await self.ensure_session()
        url = f"{KHL_API_BASE}/{path}"
        async with session.get(url) as resp:
            if resp.status != 200:
                raise RuntimeError(f"KHL API HTTP {resp.status} for {path}")
            data = await resp.json(content_type=None)
            if ttl > 0:
                self._cache[path] = (now, data)
            return data

    async def bootstrap(self) -> dict[str, Any]:
        data = await self._get_json("data.json?locale=ru", ttl=300)
        if data.get("current_stage_id"):
            self._current_stage_id = int(data["current_stage_id"])

        for st in data.get("stages_v2") or []:
            if st.get("type") == "regular" and st.get("season"):
                norm_key = str(st["season"]).replace("/", "-")
                self._stage_by_season[norm_key] = int(st["id"])
                if int(st["id"]) == self._current_stage_id:
                    self._current_season = str(st["season"])

        # Load full teams metadata (conferences, divisions, logos)
        teams_raw = await self._get_json(f"teams_v2.json?stage_id={self._current_stage_id}&locale=ru", ttl=600)
        teams_map: dict[str, dict[str, Any]] = {}
        for item in teams_raw or []:
            t = item.get("team") or item
            tid = str(t.get("id"))
            teams_map[tid] = {
                "id": tid,
                "khlId": t.get("khl_id"),
                "name": t.get("name") or "",
                "fullName": f"{t.get('name', '')} {t.get('location', '')}".strip(),
                "city": t.get("location") or "",
                "abbr": make_abbr(t.get("name") or ""),
                "logoUrl": t.get("image") or "",
                "conference": t.get("conference_key") or "west",
                "conferenceLabel": t.get("conference") or "",
                "division": t.get("division") or "",
                "arena": t.get("arena", {}).get("name") if isinstance(t.get("arena"), dict) else "",
                "colors": DEFAULT_TEAM_COLORS.get(tid, ["#1E293B", "#00E879"]),
            }
        self._teams_map = teams_map
        return {
            "stageId": self._current_stage_id,
            "season": self._current_season,
            "teamsCount": len(teams_map),
            "serverTime": data.get("server_time"),
        }

    async def get_teams(self) -> list[dict[str, Any]]:
        if not self._teams_map:
            await self.bootstrap()
        return list(self._teams_map.values())

    def _normalize_periods(self, ev: dict[str, Any]) -> list[dict[str, Any]]:
        scores = ev.get("scores") or {}
        periods: list[dict[str, Any]] = []
        mapping = [
            ("first_period", "1П"),
            ("second_period", "2П"),
            ("third_period", "3П"),
            ("overtime", "ОТ"),
            ("bullitt", "Б"),
        ]
        for key, label in mapping:
            val = scores.get(key)
            if val:
                hs, as_ = parse_score_pair(val)
                if hs is not None and as_ is not None:
                    periods.append({"label": label, "home": hs, "away": as_, "homeShots": None, "awayShots": None})
        return periods

    def _normalize_event_summary(self, ev: dict[str, Any]) -> dict[str, Any]:
        status = classify_status(ev)
        dt = ts_ms_to_msk(ev.get("start_at"))
        date_key = dt.strftime("%Y-%m-%d") if dt else datetime.datetime.now(MSK).strftime("%Y-%m-%d")
        time_str = dt.strftime("%H:%M") if dt else "--:--"

        ta = ev.get("team_a") or {}
        tb = ev.get("team_b") or {}
        home_id = str(ta.get("id"))
        away_id = str(tb.get("id"))

        # Register minimal team info if absent
        for raw_t, tid in ((ta, home_id), (tb, away_id)):
            if tid and tid not in self._teams_map:
                self._teams_map[tid] = {
                    "id": tid,
                    "khlId": raw_t.get("khl_id"),
                    "name": raw_t.get("name") or "",
                    "fullName": f"{raw_t.get('name', '')} {raw_t.get('location', '')}".strip(),
                    "city": raw_t.get("location") or "",
                    "abbr": make_abbr(raw_t.get("name") or ""),
                    "logoUrl": raw_t.get("image") or "",
                    "conference": "west",
                    "conferenceLabel": "",
                    "division": "",
                    "arena": "",
                    "colors": DEFAULT_TEAM_COLORS.get(tid, ["#1E293B", "#00E879"]),
                }

        hs, as_ = parse_score_pair(ev.get("score"))
        if status == "scheduled":
            hs, as_ = None, None
        elif hs is None or as_ is None:
            hs, as_ = 0, 0

        scores = ev.get("scores") or {}
        has_ot = bool(scores.get("overtime") or scores.get("bullitt"))

        return {
            "id": str(ev.get("id")),
            "khlId": ev.get("khl_id"),
            "date": date_key,
            "time": time_str,
            "startAt": ev.get("start_at"),
            "homeId": home_id,
            "awayId": away_id,
            "homeTeam": self._teams_map.get(home_id) or {"id": home_id, "name": ta.get("name"), "logoUrl": ta.get("image"), "city": ta.get("location"), "abbr": make_abbr(ta.get("name", ""))},
            "awayTeam": self._teams_map.get(away_id) or {"id": away_id, "name": tb.get("name"), "logoUrl": tb.get("image"), "city": tb.get("location"), "abbr": make_abbr(tb.get("name", ""))},
            "status": status,
            "gameStateKey": ev.get("game_state_key"),
            "periodNum": ev.get("period"),
            "period": format_period_label(ev, status),
            "homeScore": hs,
            "awayScore": as_,
            "hasOT": has_ot,
            "shootout": bool(scores.get("bullitt")),
            "venue": ev.get("location") or ta.get("location") or "",
            "round": ev.get("stage_name") or f"Регулярный чемпионат {self._current_season}",
            "featured": status == "live" or bool(ev.get("hd")),
            "periods": self._normalize_periods(ev),
            "isReal": True,
        }

    async def get_live_matches(self) -> list[dict[str, Any]]:
        """Возвращает ТОЛЬКО реально идущие прямо сейчас матчи КХЛ."""
        if not self._teams_map:
            await self.bootstrap()

        # Primary live filter supported by KHL mobile API Ransack
        raw = await self._get_json(
            f"events_v2.json?locale=ru&q[stage_id_eq]={self._current_stage_id}"
            f"&q[period_in][]=1&q[period_in][]=2&q[period_in][]=3&q[period_in][]=4&q[period_in][]=5",
            ttl=8.0,
        )

        found_ids: set[str] = set()
        live_list: list[dict[str, Any]] = []
        for item in raw or []:
            ev = item.get("event") or item
            eid = str(ev.get("id"))
            if eid in found_ids:
                continue
            norm = self._normalize_event_summary(ev)
            if norm["status"] == "live":
                found_ids.add(eid)
                live_list.append(norm)

        # Secondary check: verify any match from TODAY whose start_at <= now <= start_at + 4h
        today_key = datetime.datetime.now(MSK).strftime("%Y-%m-%d")
        now_ms = int(time.time() * 1000)
        try:
            today_matches = await self.get_matches_for_date(today_key, force_live_check=False)
            candidates = [
                m for m in today_matches
                if m["id"] not in found_ids
                and m.get("startAt")
                and (m["startAt"] - 5 * 60 * 1000) <= now_ms <= (m["startAt"] + 4 * 3600 * 1000)
                and m["status"] != "finished"
            ]
            if candidates:
                details = await asyncio.gather(
                    *(self._get_json(f"event_v2.json?id={m['id']}&locale=ru", ttl=6.0) for m in candidates),
                    return_exceptions=True,
                )
                for det in details:
                    if isinstance(det, Exception) or not det:
                        continue
                    ev = det.get("event") or det
                    norm = self._normalize_event_summary(ev)
                    if norm["status"] == "live" and norm["id"] not in found_ids:
                        found_ids.add(norm["id"])
                        live_list.append(norm)
        except Exception as exc:
            logger.warning("Secondary live check error: %s", exc)

        return live_list

    async def _fetch_page(self, page: int, ttl: float = 20.0) -> list[dict[str, Any]]:
        path = f"events_v2.json?locale=ru&stage_id={self._current_stage_id}&order_direction=asc&page={page}"
        raw = await self._get_json(path, ttl=ttl)
        return [item.get("event") or item for item in (raw or [])]

    async def _find_page_for_date(self, target_date: datetime.date) -> int:
        """Быстрый бинарный поиск страницы в events_v2.json для нужной даты."""
        lo, hi = 1, max(35, self._total_pages_hint)
        best = 1
        while lo <= hi:
            mid = (lo + hi) // 2
            page_events = await self._fetch_page(mid, ttl=120.0)
            if not page_events:
                hi = mid - 1
                continue
            first_dt = ts_ms_to_msk(page_events[0].get("start_at"))
            last_dt = ts_ms_to_msk(page_events[-1].get("start_at"))
            if not first_dt or not last_dt:
                break
            if last_dt.date() < target_date:
                lo = mid + 1
                best = mid
            elif first_dt.date() > target_date:
                hi = mid - 1
            else:
                return mid
        return max(1, best)

    async def get_matches_for_date(self, date_key: str, force_live_check: bool = True) -> list[dict[str, Any]]:
        if not self._teams_map:
            await self.bootstrap()

        try:
            target_date = datetime.date.fromisoformat(date_key)
        except ValueError:
            target_date = datetime.datetime.now(MSK).date()
            date_key = target_date.isoformat()

        today_msk = datetime.datetime.now(MSK).date()
        is_near_today = abs((target_date - today_msk).days) <= 1
        cache_ttl = 12.0 if is_near_today else 120.0

        now_m = time.monotonic()
        if not force_live_check and date_key in self._date_page_cache:
            ts, cached = self._date_page_cache[date_key]
            if now_m - ts < cache_ttl:
                return cached

        page = await self._find_page_for_date(target_date)
        # Fetch center page and neighbors so a date spanning page boundary is NEVER truncated
        pages_to_fetch = sorted({p for p in (page - 1, page, page + 1) if p >= 1})
        results = await asyncio.gather(*(self._fetch_page(p, ttl=cache_ttl) for p in pages_to_fetch), return_exceptions=True)

        seen: set[str] = set()
        matches: list[dict[str, Any]] = []
        for batch in results:
            if isinstance(batch, Exception):
                continue
            for ev in batch:
                dt = ts_ms_to_msk(ev.get("start_at"))
                if not dt or dt.date() != target_date:
                    continue
                eid = str(ev.get("id"))
                if eid in seen:
                    continue
                seen.add(eid)
                matches.append(self._normalize_event_summary(ev))

        # Overlay fresh live states if today
        if force_live_check and target_date == today_msk:
            live_now = await self.get_live_matches()
            live_by_id = {m["id"]: m for m in live_now}
            for i, m in enumerate(matches):
                if m["id"] in live_by_id:
                    matches[i] = live_by_id[m["id"]]

        order = {"live": 0, "scheduled": 1, "finished": 2}
        matches.sort(key=lambda m: (order.get(m["status"], 9), m.get("startAt") or 0))
        self._date_page_cache[date_key] = (now_m, matches)
        return matches

    async def get_matches_window(self) -> list[dict[str, Any]]:
        """Вчера + Сегодня + Завтра (реальные матчи КХЛ)."""
        today = datetime.datetime.now(MSK).date()
        keys = [(today + datetime.timedelta(days=d)).isoformat() for d in (-1, 0, 1)]
        batches = await asyncio.gather(*(self.get_matches_for_date(k) for k in keys))
        seen: set[str] = set()
        out: list[dict[str, Any]] = []
        for b in batches:
            for m in b:
                if m["id"] not in seen:
                    seen.add(m["id"])
                    out.append(m)
        return out

    async def get_match_detail(self, match_id: str) -> Optional[dict[str, Any]]:
        if not self._teams_map:
            await self.bootstrap()

        raw = await self._get_json(f"event_v2.json?id={match_id}&locale=ru", ttl=6.0)
        ev = raw.get("event") if isinstance(raw, dict) else None
        if not ev:
            return None

        base = self._normalize_event_summary(ev)
        ta = ev.get("team_a") or {}
        tb = ev.get("team_b") or {}
        arena = ev.get("arena") or {}

        # Real team stats
        def val(obj: dict[str, Any], key: str, default: Any = 0) -> Any:
            v = obj.get(key)
            return default if v is None else v

        ha_fow = int(val(ta, "vbr", 0))
        hb_fow = int(val(tb, "vbr", 0))
        total_fo = ha_fow + hb_fow
        fo_home_pct = round((ha_fow / total_fo) * 100) if total_fo > 0 else 50
        fo_away_pct = 100 - fo_home_pct if total_fo > 0 else 50

        ta_ppg, ta_ppc = int(val(ta, "ppg", 0)), int(val(ta, "ppc", 0))
        tb_ppg, tb_ppc = int(val(tb, "ppg", 0)), int(val(tb, "ppc", 0))
        ta_pp_pct = round((ta_ppg / ta_ppc) * 100) if ta_ppc > 0 else 0
        tb_pp_pct = round((tb_ppg / tb_ppc) * 100) if tb_ppc > 0 else 0

        stats = {
            "shots": [int(val(ta, "shots_all", 0)), int(val(tb, "shots_all", 0))],
            "sog": [int(val(ta, "shots", 0)), int(val(tb, "shots", 0))],
            "pim": [int(val(ta, "pim", 0)), int(val(tb, "pim", 0))],
            "ppPct": [ta_pp_pct, tb_pp_pct],
            "ppRatio": [f"{ta_ppg}/{ta_ppc}", f"{tb_ppg}/{tb_ppc}"],
            "faceoffPct": [fo_home_pct, fo_away_pct],
            "faceoffWins": [ha_fow, hb_fow],
            "blocks": [int(val(ta, "bls", 0)), int(val(tb, "bls", 0))],
            "hits": [int(val(ta, "hits", 0)), int(val(tb, "hits", 0))],
        }

        # Real goals & violations timeline
        events: list[dict[str, Any]] = []
        for g in ev.get("goals") or []:
            author = g.get("author") or {}
            assists = ", ".join(a.get("name", "") for a in (g.get("assistants") or []) if a.get("name"))
            sec = int(g.get("time") or 0)
            events.append({
                "type": "goal",
                "minute": sec // 60,
                "seconds": sec,
                "time": fmt_seconds(sec),
                "period": g.get("period"),
                "teamId": str(author.get("team_id") or ""),
                "scoreAfter": g.get("score") or "",
                "player": f"{author.get('name', 'Игрок')} (#{author.get('shirt_number', '—')})",
                "assists": assists,
                "situation": g.get("status_abbr") or g.get("status") or "Равн.",
            })

        for v in ev.get("violations") or []:
            vio = v.get("violator") or {}
            sec = int(v.get("time") or 0)
            events.append({
                "type": "penalty",
                "minute": sec // 60,
                "seconds": sec,
                "time": fmt_seconds(sec),
                "period": v.get("period"),
                "teamId": str(vio.get("team_id") or ""),
                "player": f"{vio.get('name', 'Игрок')} (#{vio.get('shirt_number', '—')})",
                "reason": v.get("penalty_reason") or "Нарушение",
                "duration": f"{v.get('penalty_time', 2)} мин",
            })

        events.sort(key=lambda x: x["seconds"])

        # Real text play-by-play
        text_events = [
            {
                "seconds": te.get("seconds"),
                "time": fmt_seconds(te.get("seconds")) if te.get("seconds") is not None else (te.get("time_s") or ""),
                "clockTime": te.get("time_s") or "",
                "period": te.get("period"),
                "score": te.get("score") or "",
                "text": te.get("text") or "",
                "type": te.get("type") or "",
            }
            for te in (ev.get("text_events") or [])
            if te.get("text")
        ]

        # Normalize real rosters with live tracking stats!
        def norm_roster(team_obj: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
            goalies, defenders, forwards = [], [], []
            for p in team_obj.get("players") or []:
                ms = {item.get("id"): item.get("val") for item in (p.get("match_stats") or [])}
                entry = {
                    "id": str(p.get("id")),
                    "num": p.get("shirt_number") or "—",
                    "name": p.get("name") or "",
                    "photoUrl": p.get("image") or "",
                    "pos": "ВРТ" if p.get("role_key") == "goaltender" else "ЗАЩ" if p.get("role_key") == "defensemen" else "НАП",
                    "goals": int(ms.get("goals") or 0),
                    "shots": int(ms.get("shots") or 0),
                    "hits": int(ms.get("hits") or 0),
                    "bls": int(ms.get("bls") or 0),
                    "pim": int(ms.get("pim") or 0),
                    "toi": round(float(ms.get("toi") or 0), 1),
                    "topSpeed": round(float(ms.get("topSpeed") or 0), 1),
                    "distance": round(float(ms.get("distanceTravelled") or 0), 2),
                    "fow": int(ms.get("fow") or 0),
                    "fo": int(ms.get("fo") or 0),
                    "svPct": ms.get("sv_pct"),
                    "sv": ms.get("sv"),
                    "games": None,
                    "points": None,
                    "assists": None,
                }
                rk = p.get("role_key")
                if rk == "goaltender":
                    goalies.append(entry)
                elif rk == "defensemen":
                    defenders.append(entry)
                else:
                    forwards.append(entry)
            return {"goalies": goalies, "defenders": defenders, "forwards": forwards}

        # Real H2H history
        pair = ev.get("this_pair_stat") or {}
        h2h_games = []
        for item in ev.get("other_events_with_both_teams") or []:
            oe = item.get("event") or item
            odt = ts_ms_to_msk(oe.get("start_at"))
            ohs, oas = parse_score_pair(oe.get("score"))
            if ohs is None or oas is None:
                continue
            h2h_games.append({
                "id": str(oe.get("id")),
                "date": odt.strftime("%Y-%m-%d") if odt else "",
                "homeId": str((oe.get("team_a") or {}).get("id")),
                "awayId": str((oe.get("team_b") or {}).get("id")),
                "homeName": (oe.get("team_a") or {}).get("name") or "",
                "awayName": (oe.get("team_b") or {}).get("name") or "",
                "homeScore": ohs,
                "awayScore": oas,
                "ot": bool((oe.get("scores") or {}).get("overtime") or (oe.get("scores") or {}).get("bullitt")),
            })

        h2h = {
            "teamAId": base["homeId"],
            "teamBId": base["awayId"],
            "winsA": (pair.get("team_a") or {}).get("wins_count", 0),
            "winsB": (pair.get("team_b") or {}).get("wins_count", 0),
            "goalsA": (pair.get("team_a") or {}).get("goals_count", 0),
            "goalsB": (pair.get("team_b") or {}).get("goals_count", 0),
            "total": pair.get("events_count", len(h2h_games)),
            "games": h2h_games[:10],
        }

        # Real momentum proxy based on goal events timing (zero fake noise!)
        momentum = [0] * 12
        for e in events:
            if e["type"] == "goal":
                bucket = min(11, max(0, int(e["seconds"] // 300)))
                momentum[bucket] += 45 if e["teamId"] == base["homeId"] else -45
            elif e["type"] == "penalty":
                bucket = min(11, max(0, int(e["seconds"] // 300)))
                momentum[bucket] += -15 if e["teamId"] == base["homeId"] else 15

        base.update({
            "venue": arena.get("name") or base["venue"],
            "city": arena.get("city") or base.get("homeTeam", {}).get("city", ""),
            "arenaImage": arena.get("image") or "",
            "stats": stats,
            "events": events,
            "textEvents": text_events,
            "momentum": momentum,
            "rosters": {
                "home": norm_roster(ta),
                "away": norm_roster(tb),
            },
            "h2h": h2h,
            "referees": [r for r in (ev.get("mref1"), ev.get("mref2")) if r],
            "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
        })
        return base

    async def get_standings(self, season_key: str = "2026-2027") -> dict[str, Any]:
        if not self._teams_map:
            await self.bootstrap()

        tables = await self._get_json("tables_v2.json?locale=ru", ttl=120.0)
        wanted = season_key.replace("-", "/")
        season_entry = next((t for t in tables if t.get("season") == wanted), None)
        if not season_entry:
            season_entry = next((t for t in tables if t.get("season") == self._current_season), tables[-1])

        reg_stage = next((s for s in (season_entry.get("stages") or []) if s.get("type") == "regular"), None)
        rows_raw = (reg_stage or {}).get("regular") or []

        def norm_row(r: dict[str, Any]) -> dict[str, Any]:
            gp = max(1, int(r.get("gp") or 0))
            gf = int(r.get("gf") or 0)
            ga = int(r.get("ga") or 0)
            w = int(r.get("w") or 0) + int(r.get("otw") or 0) + int(r.get("sow") or 0)
            l = int(r.get("l") or 0) + int(r.get("otl") or 0) + int(r.get("sol") or 0)
            pts = int(r.get("pts") or 0)
            tid = str(r.get("id"))
            if tid not in self._teams_map:
                self._teams_map[tid] = {
                    "id": tid,
                    "khlId": r.get("khl_id"),
                    "name": r.get("name") or "",
                    "city": r.get("location") or "",
                    "abbr": make_abbr(r.get("name") or ""),
                    "logoUrl": r.get("image") or "",
                    "conference": r.get("conference_key") or "west",
                    "conferenceLabel": r.get("conference") or "",
                    "division": r.get("division") or "",
                    "colors": DEFAULT_TEAM_COLORS.get(tid, ["#1E293B", "#00E879"]),
                }
            return {
                "teamId": tid,
                "teamName": r.get("name") or "",
                "logoUrl": r.get("image") or "",
                "conference": r.get("conference_key") or "west",
                "division": r.get("division") or "",
                "games": int(r.get("gp") or 0),
                "wins": w,
                "regWins": int(r.get("w") or 0),
                "otWins": int(r.get("otw") or 0) + int(r.get("sow") or 0),
                "otLosses": int(r.get("otl") or 0) + int(r.get("sol") or 0),
                "losses": l,
                "points": pts,
                "ptsPct": float(r.get("pts_pct") or 0),
                "gf": gf,
                "ga": ga,
                "avg": {
                    "gf": round(gf / gp, 2),
                    "ga": round(ga / gp, 2),
                    "sog": None,
                    "ppPct": None,
                    "pkPct": None,
                },
                "form": [],
            }

        west = [norm_row(r) for r in rows_raw if r.get("conference_key") == "west"]
        east = [norm_row(r) for r in rows_raw if r.get("conference_key") == "east"]

        sort_key = lambda x: (x["points"], x["regWins"], x["wins"], x["gf"] - x["ga"], x["gf"])
        west.sort(key=sort_key, reverse=True)
        east.sort(key=sort_key, reverse=True)

        for i, row in enumerate(west, 1):
            row["rank"] = i
        for i, row in enumerate(east, 1):
            row["rank"] = i

        return {
            "season": season_entry.get("season", wanted).replace("/", "-"),
            "seasonLabel": season_entry.get("season", wanted),
            "west": west,
            "east": east,
            "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
        }

    async def get_players(self) -> dict[str, Any]:
        if not self._teams_map:
            await self.bootstrap()

        leaders = await self._get_json(f"leaders_v2.json?stage_id={self._current_stage_id}&locale=ru", ttl=300.0)
        groups: dict[str, list[dict[str, Any]]] = {}
        for grp in leaders or []:
            gname = grp.get("name") or ""
            items = []
            for p in grp.get("players") or []:
                st = {s.get("id"): s.get("val") for s in (p.get("stats") or [])}
                team = p.get("team") or {}
                items.append({
                    "id": str(p.get("id")),
                    "name": p.get("name") or "",
                    "num": p.get("shirt_number") or "—",
                    "photoUrl": p.get("image") or "",
                    "pos": "ВРТ" if p.get("role_key") == "goaltender" else "ЗАЩ" if p.get("role_key") == "defensemen" else "НАП",
                    "teamId": str(team.get("id") or ""),
                    "teamName": team.get("name") or "",
                    "games": int(st.get("gp") or 0),
                    "points": int(st.get("pts") or 0),
                    "goals": int(st.get("g") or 0),
                    "assists": int(st.get("a") or 0),
                    "pim": int(st.get("pim") or 0),
                    "plusMinus": int(st.get("pm") or 0),
                    "svPct": round(float(st.get("sv_pct") or 0), 1),
                    "gaa": round(float(st.get("gaa") or 0), 2),
                    "shutouts": int(st.get("so") or 0),
                    "wins": int(st.get("w") or 0),
                    "saves": int(st.get("sv") or 0),
                    "rawStats": p.get("stats") or [],
                })
            groups[gname] = items

        # Merge skaters & goalies cleanly for ToolsPage
        skater_map: dict[str, dict[str, Any]] = {}
        for key in ("Бомбардиры", "Снайперы", "Ассистенты", "Бомбардиры-Защитники", "Штраф"):
            for p in groups.get(key, []):
                pid = p["id"]
                if pid not in skater_map:
                    skater_map[pid] = dict(p)
                else:
                    for field in ("points", "goals", "assists", "pim", "games", "plusMinus"):
                        if p.get(field) and not skater_map[pid].get(field):
                            skater_map[pid][field] = p[field]

        skaters = sorted(skater_map.values(), key=lambda x: (x["points"], x["goals"]), reverse=True)

        goalie_map: dict[str, dict[str, Any]] = {}
        for key in ("Вратари (%ОБ)", "Вратари (КН)", "Вратари (сухие игры)"):
            for g in groups.get(key, []):
                gid = g["id"]
                if gid not in goalie_map:
                    goalie_map[gid] = dict(g)
                else:
                    for field in ("svPct", "gaa", "shutouts", "games", "wins", "saves"):
                        if g.get(field) and not goalie_map[gid].get(field):
                            goalie_map[gid][field] = g[field]

        goalies = sorted(goalie_map.values(), key=lambda x: (x["svPct"], -x["gaa"]), reverse=True)
        return {"skaters": skaters, "goalies": goalies, "categories": list(groups.keys())}

    async def get_news(self, limit: int = 24) -> list[dict[str, Any]]:
        """Реальные новости КХЛ, собранные из feed_items клубов (без дубликатов)."""
        if not self._teams_map:
            await self.bootstrap()

        cache_key = "__aggregated_news__"
        now = time.monotonic()
        if cache_key in self._cache and now - self._cache[cache_key][0] < 600:
            return self._cache[cache_key][1]

        sample_ids = list(self._teams_map.keys())[:8]
        details = await asyncio.gather(
            *(self._get_json(f"team_v2.json?id={tid}&stage_id={self._current_stage_id}&locale=ru", ttl=600) for tid in sample_ids),
            return_exceptions=True,
        )

        seen_ids: set[str] = set()
        articles: list[dict[str, Any]] = []
        for tid, det in zip(sample_ids, details):
            if isinstance(det, Exception) or not det:
                continue
            team_obj = det.get("team") or det
            for item in team_obj.get("feed_items") or []:
                if item.get("type") != "News":
                    continue
                nid = str(item.get("id"))
                if nid in seen_ids:
                    continue
                seen_ids.add(nid)
                dt = ts_ms_to_msk(item.get("date"))
                paragraphs = strip_html(item.get("body") or "")
                title = html.unescape(item.get("title") or "").strip()
                if not title:
                    continue
                excerpt = paragraphs[0][:190] + ("…" if len(paragraphs[0]) > 190 else "") if paragraphs else ""
                tl = title.lower()
                if any(w in tl for w in ("трансфер", "переход", "контракт", "обмен", "подписал")):
                    cat, cat_lbl = "transfers", "Трансферы"
                elif any(w in tl for w in ("травм", "восстанов", "лазарет", "состав")):
                    cat, cat_lbl = "injuries", "Травмы и составы"
                elif any(w in tl for w in ("интервью", "сказал", "заявил", "программа", "итог")):
                    cat, cat_lbl = "interviews", "Интервью"
                elif any(w in tl for w in ("обзор", "побед", "матч", "обыграл")):
                    cat, cat_lbl = "reviews", "Обзоры"
                else:
                    cat, cat_lbl = "khl", "Новости КХЛ"

                articles.append({
                    "id": nid,
                    "category": cat,
                    "categoryLabel": cat_lbl,
                    "title": title,
                    "excerpt": excerpt,
                    "image": item.get("image") or "",
                    "date": dt.strftime("%Y-%m-%d") if dt else "",
                    "time": dt.strftime("%H:%M") if dt else "",
                    "timestamp": item.get("date") or 0,
                    "readMin": max(1, min(8, len(" ".join(paragraphs).split()) // 160)),
                    "featured": False,
                    "relatedTeams": [tid],
                    "body": paragraphs,
                })

        articles.sort(key=lambda a: a.get("timestamp") or 0, reverse=True)
        articles = articles[:limit]
        if articles:
            articles[0]["featured"] = True
        self._cache[cache_key] = (now, articles)
        return articles

    async def get_team_detail(self, team_id: str, season_key: str = "2026-2027") -> Optional[dict[str, Any]]:
        if not self._teams_map:
            await self.bootstrap()

        stage_id = self._stage_by_season.get(season_key, self._current_stage_id)
        raw = await self._get_json(f"team_v2.json?id={team_id}&stage_id={stage_id}&locale=ru", ttl=60.0)
        tobj = raw.get("team") if isinstance(raw, dict) else None
        if not tobj:
            return None

        standings = await self.get_standings(season_key)
        all_rows = standings["west"] + standings["east"]
        standing = next((r for r in all_rows if r["teamId"] == str(team_id)), None)

        goalies, defenders, forwards = [], [], []
        for p in tobj.get("players") or []:
            g = int(p.get("g") or 0)
            a = int(p.get("a") or 0)
            entry = {
                "id": str(p.get("id")),
                "num": p.get("shirt_number") or "—",
                "name": p.get("name") or "",
                "photoUrl": p.get("image") or "",
                "pos": "ВРТ" if p.get("role_key") == "goaltender" else "ЗАЩ" if p.get("role_key") == "defensemen" else "НАП",
                "goals": g,
                "assists": a,
                "points": g + a,
                "games": p.get("gp"),
                "svPct": p.get("sv_pct"),
                "gaa": p.get("gaa"),
            }
            rk = p.get("role_key")
            if rk == "goaltender":
                goalies.append(entry)
            elif rk == "defensemen":
                defenders.append(entry)
            else:
                forwards.append(entry)

        team_events = []
        seen_e: set[str] = set()
        for src in (tobj.get("calendar_events") or []) + (tobj.get("recent_events") or []):
            ev = src.get("event") or src
            eid = str(ev.get("id"))
            if eid in seen_e:
                continue
            seen_e.add(eid)
            team_events.append(self._normalize_event_summary(ev))
        team_events.sort(key=lambda m: m.get("startAt") or 0, reverse=True)

        info = self._teams_map.get(str(team_id)) or {
            "id": str(team_id),
            "name": tobj.get("name") or "",
            "city": tobj.get("location") or "",
            "abbr": make_abbr(tobj.get("name") or ""),
            "logoUrl": tobj.get("image") or "",
            "conferenceLabel": tobj.get("conference") or "",
            "division": tobj.get("division") or "",
        }
        raw_coach = tobj.get("head_coach")
        coach_name = raw_coach.get("name", "") if isinstance(raw_coach, dict) else str(raw_coach or "")
        info = {
            **info,
            "arena": (tobj.get("arena") or {}).get("name") if isinstance(tobj.get("arena"), dict) else info.get("arena", ""),
            "headCoach": coach_name,
            "foundationYear": tobj.get("foundation_year"),
            "website": tobj.get("website") or "",
        }

        return {
            "team": info,
            "standing": standing,
            "statsRaw": tobj.get("stats") or [],
            "roster": {"goalies": goalies, "defenders": defenders, "forwards": forwards},
            "matches": team_events[:8],
        }

    async def get_h2h(self, team_a_id: str, team_b_id: str) -> dict[str, Any]:
        """Ищет реальные очные встречи в календаре/архиве team_v2 + event_v2."""
        raw = await self._get_json(f"team_v2.json?id={team_a_id}&stage_id={self._current_stage_id}&locale=ru", ttl=120.0)
        tobj = raw.get("team") or {}
        target_event_id = None
        for src in (tobj.get("calendar_events") or []) + (tobj.get("recent_events") or []):
            ev = src.get("event") or src
            ids = {str((ev.get("team_a") or {}).get("id")), str((ev.get("team_b") or {}).get("id"))}
            if str(team_b_id) in ids:
                target_event_id = str(ev.get("id"))
                break

        # Also check team_b if team_a didn't list this pair in its short window
        if not target_event_id:
            try:
                raw_b = await self._get_json(f"team_v2.json?id={team_b_id}&stage_id={self._current_stage_id}&locale=ru", ttl=120.0)
                tobj_b = raw_b.get("team") or {}
                for src in (tobj_b.get("calendar_events") or []) + (tobj_b.get("recent_events") or []):
                    ev = src.get("event") or src
                    ids = {str((ev.get("team_a") or {}).get("id")), str((ev.get("team_b") or {}).get("id"))}
                    if str(team_a_id) in ids:
                        target_event_id = str(ev.get("id"))
                        break
            except Exception:
                pass

        # Fallback: scan season first 4 pages (fast cached) to find a real meeting between both clubs
        if not target_event_id:
            for p in (1, 2, 3, 4, 25, 26):
                try:
                    evs = await self._fetch_page(p, ttl=300.0)
                    for ev in evs:
                        ids = {str((ev.get("team_a") or {}).get("id")), str((ev.get("team_b") or {}).get("id"))}
                        if str(team_a_id) in ids and str(team_b_id) in ids:
                            target_event_id = str(ev.get("id"))
                            break
                    if target_event_id:
                        break
                except Exception:
                    continue

        if target_event_id:
            det = await self.get_match_detail(target_event_id)
            if det and det.get("h2h"):
                return det["h2h"]

        return {
            "teamAId": str(team_a_id),
            "teamBId": str(team_b_id),
            "winsA": 0,
            "winsB": 0,
            "total": 0,
            "games": [],
            "note": "Сводка очных встреч доступна в карточке любого ближайшего матча между этими клубами.",
        }
