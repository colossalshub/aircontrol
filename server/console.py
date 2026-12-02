"""Loopback window API. The phone server never serves the PIN page."""

from __future__ import annotations

import time
from collections.abc import Callable
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse

from server.paths import resource_root

ROOT_DIR = resource_root()
HOST_DIR = ROOT_DIR / "host"
FONT_DIR = ROOT_DIR / "client" / "fonts"
FONTS = {
    "source-sans-3-400.woff2": "font/woff2",
    "source-sans-3-600.woff2": "font/woff2",
}


class HostConsole:
    def __init__(
        self,
        snapshot: Callable[[], dict],
        forget: Callable[[], int],
        set_power: Callable[[bool], bool],
    ) -> None:
        self.last_poll = 0.0
        self._snapshot = snapshot
        self._forget = forget
        self._set_power = set_power
        self.app = FastAPI(title="AirControl Window", docs_url=None, redoc_url=None)
        self._routes()

    def _routes(self) -> None:
        @self.app.get("/")
        def index() -> FileResponse:
            return FileResponse(HOST_DIR / "index.html", headers={"Cache-Control": "no-store"})

        @self.app.get("/app.js")
        def script() -> FileResponse:
            return FileResponse(
                HOST_DIR / "app.js",
                media_type="text/javascript",
                headers={"Cache-Control": "no-store"},
            )

        @self.app.get("/style.css")
        def style() -> FileResponse:
            return FileResponse(
                HOST_DIR / "style.css",
                media_type="text/css",
                headers={"Cache-Control": "no-store"},
            )

        @self.app.get("/icon.png")
        def icon() -> FileResponse:
            return FileResponse(ROOT_DIR / "client" / "icons" / "icon.png", media_type="image/png")

        @self.app.get("/icon-app.png")
        def icon_app() -> FileResponse:
            return FileResponse(ROOT_DIR / "client" / "icons" / "icon-app.png", media_type="image/png")

        @self.app.get("/fonts/{name}")
        def font(name: str) -> FileResponse:
            media = FONTS.get(name)
            if media is None:
                raise HTTPException(status_code=404)
            return FileResponse(FONT_DIR / name, media_type=media)

        @self.app.get("/api/status")
        def status(request: Request) -> dict:
            self._guard(request)
            self.last_poll = time.monotonic()
            return self._snapshot()

        @self.app.post("/api/forget")
        def forget(request: Request) -> dict:
            self._guard(request)
            self.last_poll = time.monotonic()
            return {"ok": True, "cleared": self._forget()}

        @self.app.post("/api/power")
        async def power(request: Request) -> dict:
            self._guard(request)
            self.last_poll = time.monotonic()
            try:
                body = await request.json()
            except Exception:
                body = {}
            on = bool(body.get("on")) if isinstance(body, dict) else False
            return {"ok": True, "on": bool(self._set_power(on))}

    @staticmethod
    def _guard(request: Request) -> None:
        host = request.client.host if request.client else ""
        if host not in {"127.0.0.1", "::1"}:
            raise HTTPException(status_code=403)
