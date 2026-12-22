"""
KHL IQ — Асинхронный веб-сервер + реальный API-шлюз + SSE-поток онлайн-обновлений.
Отдаёт Telegram Mini App (index.html, src/, styles/) и живые данные КХЛ без фальша.
"""

from __future__ import annotations

import asyncio
import datetime
import json
import logging
import os
from pathlib import Path
from typing import Optional

from aiohttp import web

from server.khl_live import KhlLiveClient, MSK

logger = logging.getLogger("khl_iq.server")
ROOT_DIR = Path(__file__).resolve().parent.parent


@web.middleware
async def cors_and_cache_mw(request: web.Request, handler):
    if request.method == "OPTIONS":
        resp = web.Response(status=204)
    else:
        resp = await handler(request)
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "GET, OPTIONS"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    else:
        resp.headers["Cache-Control"] = "no-cache"
    return resp


def json_ok(data, status: int = 200) -> web.Response:
    return web.Response(
        status=status,
        content_type="application/json",
        charset="utf-8",
        text=json.dumps(data, ensure_ascii=False),
    )


def create_app(khl_client: Optional[KhlLiveClient] = None) -> web.Application:
    app = web.Application(middlewares=[cors_and_cache_mw])
    client = khl_client or KhlLiveClient()
    app["khl"] = client
    app["sse_clients"] = set()
    app["live_snapshot"] = {
        "live": [],
        "liveCount": 0,
        "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
    }

    async def on_startup(_app: web.Application):
        try:
            info = await client.bootstrap()
            logger.info("Подключено к живому API КХЛ: %s", info)
        except Exception as exc:
            logger.warning("Не удалось выполнить первичный bootstrap КХЛ API: %s", exc)
        _app["poller_task"] = asyncio.create_task(_live_broadcaster(_app))

    async def on_cleanup(_app: web.Application):
        task = _app.get("poller_task")
        if task:
            task.cancel()
        if khl_client is None:
            await client.close()

    async def _live_broadcaster(_app: web.Application):
        """Фоновый опрос реальных LIVE-матчей КХЛ и push через SSE."""
        while True:
            try:
                live_matches = await client.get_live_matches()
                now_str = datetime.datetime.now(MSK).strftime("%H:%M:%S")
                payload = {
                    "live": live_matches,
                    "liveCount": len(live_matches),
                    "updatedAt": now_str,
                    "source": "khl.api.webcaster.pro",
                }
                _app["live_snapshot"] = payload

                dead = []
                msg = f"data: {json.dumps(payload, ensure_ascii=False)}\n\n".encode("utf-8")
                for queue in list(_app["sse_clients"]):
                    try:
                        queue.put_nowait(msg)
                    except Exception:
                        dead.append(queue)
                for q in dead:
                    _app["sse_clients"].discard(q)

                await asyncio.sleep(10 if live_matches else 30)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("Ошибка фонового опроса LIVE КХЛ: %s", exc)
                await asyncio.sleep(20)

    async def api_health(_request: web.Request) -> web.Response:
        snap = app["live_snapshot"]
        return json_ok({
            "ok": True,
            "service": "KHL IQ Live Server",
            "mode": "live",
            "source": "https://khl.api.webcaster.pro/api/khl_mobile",
            "season": client._current_season,
            "stageId": client._current_stage_id,
            "liveCount": snap["liveCount"],
            "updatedAt": snap["updatedAt"],
        })

    async def api_teams(_request: web.Request) -> web.Response:
        try:
            teams = await client.get_teams()
            return json_ok(teams)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_live(_request: web.Request) -> web.Response:
        try:
            live = await client.get_live_matches()
            return json_ok({
                "live": live,
                "liveCount": len(live),
                "updatedAt": datetime.datetime.now(MSK).strftime("%H:%M:%S"),
            })
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_matches(request: web.Request) -> web.Response:
        date_key = request.query.get("date")
        try:
            if date_key:
                items = await client.get_matches_for_date(date_key)
            else:
                items = await client.get_matches_window()
            return json_ok(items)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_match_detail(request: web.Request) -> web.Response:
        match_id = request.match_info["id"]
        try:
            det = await client.get_match_detail(match_id)
            if not det:
                return json_ok({"error": "Матч не найден"}, status=404)
            return json_ok(det)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_standings(request: web.Request) -> web.Response:
        season = request.query.get("season", "2026-2027")
        try:
            data = await client.get_standings(season)
            return json_ok(data)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_players(_request: web.Request) -> web.Response:
        try:
            data = await client.get_players()
            return json_ok(data)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_news(_request: web.Request) -> web.Response:
        try:
            data = await client.get_news()
            return json_ok(data)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_team_detail(request: web.Request) -> web.Response:
        team_id = request.match_info["id"]
        season = request.query.get("season", "2026-2027")
        try:
            data = await client.get_team_detail(team_id, season)
            if not data:
                return json_ok({"error": "Клуб не найден"}, status=404)
            return json_ok(data)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_h2h(request: web.Request) -> web.Response:
        team_a = request.query.get("teamA", "")
        team_b = request.query.get("teamB", "")
        if not team_a or not team_b:
            return json_ok({"error": "Укажите teamA и teamB"}, status=400)
        try:
            data = await client.get_h2h(team_a, team_b)
            return json_ok(data)
        except Exception as exc:
            return json_ok({"error": str(exc)}, status=502)

    async def api_stream(request: web.Request) -> web.StreamResponse:
        resp = web.StreamResponse(
            status=200,
            headers={
                "Content-Type": "text/event-stream; charset=utf-8",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "Access-Control-Allow-Origin": "*",
            },
        )
        await resp.prepare(request)
        queue: asyncio.Queue[bytes] = asyncio.Queue(maxsize=20)
        app["sse_clients"].add(queue)
        try:
            init_msg = f"data: {json.dumps(app['live_snapshot'], ensure_ascii=False)}\n\n".encode("utf-8")
            await resp.write(init_msg)
            while True:
                try:
                    chunk = await asyncio.wait_for(queue.get(), timeout=20.0)
                    await resp.write(chunk)
                except asyncio.TimeoutError:
                    await resp.write(b": ping\n\n")
        except (ConnectionResetError, asyncio.CancelledError):
            pass
        finally:
            app["sse_clients"].discard(queue)
        return resp

    async def serve_index(_request: web.Request) -> web.Response:
        html_text = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
        return web.Response(text=html_text, content_type="text/html", charset="utf-8")

    app.router.add_get("/api/health", api_health)
    app.router.add_get("/api/teams", api_teams)
    app.router.add_get("/api/live", api_live)
    app.router.add_get("/api/matches", api_matches)
    app.router.add_get("/api/matches/{id}", api_match_detail)
    app.router.add_get("/api/standings", api_standings)
    app.router.add_get("/api/players", api_players)
    app.router.add_get("/api/news", api_news)
    app.router.add_get("/api/teams/{id}", api_team_detail)
    app.router.add_get("/api/h2h", api_h2h)
    app.router.add_get("/api/stream", api_stream)

    app.router.add_get("/", serve_index)
    app.router.add_get("/index.html", serve_index)
    app.router.add_get("/manifest.json", lambda _: web.FileResponse(ROOT_DIR / "manifest.json"))
    app.router.add_static("/styles/", ROOT_DIR / "styles")
    app.router.add_static("/src/", ROOT_DIR / "src")

    app.on_startup.append(on_startup)
    app.on_cleanup.append(on_cleanup)
    return app


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("HOST", "0.0.0.0")
    logger.info("KHL IQ Live Server запускается на http://127.0.0.1:%s", port)
    web.run_app(create_app(), host=host, port=port)


if __name__ == "__main__":
    main()
