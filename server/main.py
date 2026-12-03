from contextlib import asynccontextmanager
import json
import math
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import threading
import time

from fastapi import FastAPI, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn

_BOOT_ROOT = Path(__file__).resolve().parent.parent
if getattr(sys, "frozen", False):
    _BOOT_ROOT = Path(getattr(sys, "_MEIPASS"))
if str(_BOOT_ROOT) not in sys.path:
    sys.path.insert(0, str(_BOOT_ROOT))

from server.paths import resource_root

ROOT_DIR = resource_root()

from server.auth import SessionAuth, TokenBucketRateLimiter, validate_ws_message
from server.input_backend import create_backend
from server.presence import phone_label, presence
from server.qr import get_lan_ip, phone_url, print_pairing_banner
from server.tls import TLSSettings, load_tls_settings

_JSON_ACTIVITY = {
    "m": "Moving",
    "center": "Moving",
    "s": "Scrolling",
    "z": "Zooming",
    "c": "Clicking",
    "md": "Clicking",
    "mu": "Clicking",
    "k": "Typing",
    "key": "Typing",
}

CLIENT_DIR = ROOT_DIR / "client"

auth = SessionAuth()
backend = create_backend()
active_clients: set[WebSocket] = set()

_rem_x: float = 0.0
_rem_y: float = 0.0
_scroll_rem_x: float = 0.0
_scroll_rem_y: float = 0.0
_WS_PING_INTERVAL = 30.0
_WS_PING_TIMEOUT = 60.0


def _reclaim_port_if_in_use(host: str, port: int) -> None:
    """
    If a previous AirControl server process is still listening on (host, port),
    terminate it cleanly so launching `run.bat` or `python server/main.py` is idempotent.
    """
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind((host, port))
            return
        except OSError:
            pass

    if sys.platform != "win32":
        return

    my_pid = os.getpid()
    try:
        out = subprocess.check_output(
            ["netstat", "-ano", "-p", "TCP"],
            text=True,
            stderr=subprocess.DEVNULL,
        )
        pids_to_stop: set[int] = set()
        target_suffix = f":{port}"
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 5 and parts[0].upper() == "TCP" and parts[3].upper() == "LISTENING":
                local_addr = parts[1]
                if local_addr.endswith(target_suffix):
                    try:
                        pid = int(parts[4])
                        if pid > 0 and pid != my_pid:
                            pids_to_stop.add(pid)
                    except ValueError:
                        pass

        for pid in pids_to_stop:
            print(f"[AirControl] Stopping previous server instance on port {port} (PID {pid})...")
            subprocess.run(
                ["taskkill", "/PID", str(pid), "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )

        if pids_to_stop:
            for _ in range(20):
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as check_sock:
                    try:
                        check_sock.bind((host, port))
                        return
                    except OSError:
                        time.sleep(0.1)
    except Exception as exc:
        print(f"[AirControl] Could not free port {port}: {exc}")


def _start_panic_hotkey_listener():
    """
    Listen globally on the PC for Ctrl+Alt+Shift+Q.
    When pressed, release any held mouse buttons and terminate the server.
    """
    try:
        from pynput import keyboard

        def on_panic() -> None:
            print("\n[AirControl] PANIC HOTKEY (Ctrl+Alt+Shift+Q) pressed! Stopping server immediately.")
            if hasattr(backend, "release_all"):
                backend.release_all()
            os._exit(0)

        hotkey = keyboard.GlobalHotKeys({"<ctrl>+<alt>+<shift>+q": on_panic})
        hotkey.daemon = True
        hotkey.start()
        return hotkey
    except Exception as exc:
        print(f"[AirControl] Warning: could not register panic hotkey: {exc}")
        return None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    listener = _start_panic_hotkey_listener()
    try:
        yield
    finally:
        if listener is not None:
            try:
                listener.stop()
            except Exception:
                pass
        if hasattr(backend, "release_all"):
            backend.release_all()


app = FastAPI(title="AirControl", docs_url=None, redoc_url=None, lifespan=lifespan)


class PairRequest(BaseModel):
    pin: str = ""
    token: str = ""


@app.get("/")
async def index(token: str | None = Query(default=None)):
    return FileResponse(
        CLIENT_DIR / "index.html",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/manifest.json")
async def manifest():
    return FileResponse(
        CLIENT_DIR / "manifest.json",
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/pair")
async def pair_device(req: PairRequest, request: Request):
    client_ip = request.client.host if request.client else "local"
    lockout_rem = auth.check_pin_lockout(client_ip)
    if lockout_rem > 0:
        return JSONResponse(
            status_code=429,
            content={
                "ok": False,
                "error": f"Too many failed attempts. Try again in {int(lockout_rem) + 1}s.",
            },
        )

    if auth.verify_pin(req.pin, client_ip=client_ip):
        device_token = auth.issue_device_token()
        print(f"[AirControl] Device paired via PIN from {client_ip}")
        return {
            "ok": True,
            "token": auth.token,
            "device_token": device_token,
        }

    return JSONResponse(
        status_code=401,
        content={"ok": False, "error": "Invalid 4-digit PIN. Check the AirControl window."},
    )


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str | None = Query(default=None),
    device: str | None = Query(default=None),
):
    global _rem_x, _rem_y, _scroll_rem_x, _scroll_rem_y

    has_valid_token = auth.verify_token(token)
    is_trusted = auth.is_trusted_device(device)

    if not has_valid_token and not is_trusted:
        await websocket.close(code=4401, reason="Invalid or missing token")
        return

    if not is_trusted:
        await websocket.close(code=4403, reason="PIN required for new device")
        return

    await websocket.accept()
    active_clients.add(websocket)
    limiter = TokenBucketRateLimiter(rate_per_sec=1200.0, burst=400.0)
    client_host = websocket.client.host if websocket.client else "unknown"
    try:
        user_agent = websocket.headers.get("user-agent", "") or ""
    except Exception:
        user_agent = ""
    link_id = presence.open(client_host, phone_label(user_agent))
    print(f"[AirControl] Phone connected from {client_host}")

    try:
        while True:
            raw_text = await websocket.receive_text()
            if not limiter.allow():
                presence.note(link_id)
                continue

            # Fast-path: relative mouse movement "m <dx> <dy>" (sub-microsecond parse, zero dict allocations)
            if raw_text.startswith("m "):
                presence.note(link_id, "Moving")
                try:
                    parts = raw_text.split()
                    if len(parts) >= 3:
                        fdx = float(parts[1])
                        fdy = float(parts[2])
                        if math.isfinite(fdx) and math.isfinite(fdy):
                            fdx = max(-800.0, min(800.0, fdx))
                            fdy = max(-800.0, min(800.0, fdy))
                            dx = fdx + _rem_x
                            dy = fdy + _rem_y
                            ix = int(round(dx))
                            iy = int(round(dy))
                            _rem_x = dx - ix
                            _rem_y = dy - iy
                            if ix != 0 or iy != 0:
                                backend.move_relative(ix, iy)
                except Exception:
                    pass
                continue

            # Fast-path: scrolling "s <dx> <dy>"
            if raw_text.startswith("s "):
                presence.note(link_id, "Scrolling")
                try:
                    parts = raw_text.split()
                    if len(parts) >= 3:
                        fsx = float(parts[1])
                        fsy = float(parts[2])
                        if math.isfinite(fsx) and math.isfinite(fsy):
                            fsx = max(-100.0, min(100.0, fsx))
                            fsy = max(-100.0, min(100.0, fsy))
                            sx = fsx + _scroll_rem_x
                            sy = fsy + _scroll_rem_y
                            isx = int(round(sx))
                            isy = int(round(sy))
                            _scroll_rem_x = sx - isx
                            _scroll_rem_y = sy - isy
                            if isx != 0 or isy != 0:
                                backend.scroll(isx, isy)
                except Exception:
                    pass
                continue

            # Standard JSON payload fallback
            try:
                raw_msg = json.loads(raw_text)
            except Exception:
                presence.note(link_id)
                continue

            msg = validate_ws_message(raw_msg)
            if msg is None:
                presence.note(link_id)
                continue

            msg_type = msg["t"]
            presence.note(link_id, _JSON_ACTIVITY.get(msg_type))

            if msg_type == "m":
                dx = msg["dx"] + _rem_x
                dy = msg["dy"] + _rem_y
                ix = int(round(dx))
                iy = int(round(dy))
                _rem_x = dx - ix
                _rem_y = dy - iy
                if ix != 0 or iy != 0:
                    backend.move_relative(ix, iy)

            elif msg_type == "c":
                backend.click(button=msg["b"], count=msg["n"])

            elif msg_type == "md":
                backend.mouse_down(button=msg["b"])

            elif msg_type == "mu":
                backend.mouse_up(button=msg["b"])

            elif msg_type == "s":
                sx = msg["dx"] + _scroll_rem_x
                sy = msg["dy"] + _scroll_rem_y
                isx = int(round(sx))
                isy = int(round(sy))
                _scroll_rem_x = sx - isx
                _scroll_rem_y = sy - isy
                if isx != 0 or isy != 0:
                    backend.scroll(isx, isy)

            elif msg_type == "z":
                if msg["dy"] != 0:
                    backend.zoom(msg["dy"])

            elif msg_type == "k":
                backend.type_text(msg["v"])

            elif msg_type == "key":
                backend.send_key(msg["k"], msg["m"])

            elif msg_type == "center":
                _rem_x = 0.0
                _rem_y = 0.0
                backend.center_cursor()

            elif msg_type == "p":
                await websocket.send_json({"t": "p"})

    except WebSocketDisconnect:
        print(f"[AirControl] Phone disconnected ({client_host})")
    except Exception as exc:
        print(f"[AirControl] Connection closed ({client_host}): {exc}")
    finally:
        presence.close(link_id)
        active_clients.discard(websocket)
        if hasattr(backend, "release_all"):
            backend.release_all()


app.mount("/static", StaticFiles(directory=str(CLIENT_DIR)), name="static")


def _ensure_stdio() -> None:
    """pythonw has no console, and Uvicorn's formatter calls sys.stdout.isatty()."""
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")


def start_background(
    host: str,
    port: int,
    asgi_app=None,
    reclaim: bool = True,
    tls_settings: TLSSettings | None = None,
):
    """Run a server on a daemon thread. The window uses this so it can stay open."""
    _ensure_stdio()
    if reclaim:
        _reclaim_port_if_in_use(host, port)
    config = uvicorn.Config(
        app if asgi_app is None else asgi_app,
        host=host,
        port=port,
        log_level="warning",
        access_log=False,
        ws_per_message_deflate=False,
        ws_ping_interval=_WS_PING_INTERVAL,
        ws_ping_timeout=_WS_PING_TIMEOUT,
        **(tls_settings.uvicorn_kwargs() if tls_settings is not None else {}),
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, name=f"aircontrol-{port}", daemon=True)
    thread.start()
    return server, thread


def wait_started(server: uvicorn.Server, timeout: float = 8) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if server.started:
            return True
        time.sleep(0.05)
    return False


def main() -> None:
    try:
        tls_settings = load_tls_settings()
    except ValueError as exc:
        raise SystemExit(f"[AirControl] HTTPS configuration error: {exc}") from exc

    port = int(os.environ.get("AIRCONTROL_PORT", "8765"))
    lan_ip = get_lan_ip()
    _reclaim_port_if_in_use(lan_ip, port)

    pairing_url = phone_url(
        lan_ip,
        port,
        token=auth.token,
        secure=tls_settings is not None,
    )
    print_pairing_banner(pairing_url, pin=auth.pin)

    uvicorn.run(
        app,
        host=lan_ip,
        port=port,
        log_level="warning",
        ws_per_message_deflate=False,
        ws_ping_interval=_WS_PING_INTERVAL,
        ws_ping_timeout=_WS_PING_TIMEOUT,
        **(tls_settings.uvicorn_kwargs() if tls_settings is not None else {}),
    )


if __name__ == "__main__":
    main()
