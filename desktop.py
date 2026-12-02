"""AirControl window. Starts the LAN server and shows the QR, PIN, and phones."""

from __future__ import annotations

import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time
import traceback

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from server.console import HostConsole
from server.main import auth, backend, start_background, wait_started
from server.presence import presence
from server.qr import get_lan_ip, pairing_qr_svg


def _log_path() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(ROOT_DIR)
    folder = Path(base) / "AirControl"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "aircontrol.log"


def tell(message: str) -> None:
    try:
        _log_path().write_text(message + "\n", encoding="utf-8")
    except OSError:
        pass
    try:
        import ctypes

        ctypes.windll.user32.MessageBoxW(None, message, "AirControl", 0x10)
    except Exception:
        print(message, file=sys.stderr)


def find_browser() -> Path | None:
    program_files = os.environ.get("ProgramFiles", r"C:\Program Files")
    program_files_x86 = os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")
    local = os.environ.get("LOCALAPPDATA", "")
    candidates = [
        Path(program_files_x86) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(program_files) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(local) / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(program_files) / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(local) / "Google" / "Chrome" / "Application" / "chrome.exe",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


def reserve_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def open_window(browser: Path, url: str) -> subprocess.Popen:
    profile = Path(os.environ.get("LOCALAPPDATA", str(ROOT_DIR))) / "AirControl" / "window"
    profile.mkdir(parents=True, exist_ok=True)
    return subprocess.Popen(
        [
            str(browser),
            f"--app={url}",
            f"--user-data-dir={profile}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-extensions",
            "--disable-sync",
            "--window-size=1040,720",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def _run() -> None:
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")

    port = int(os.environ.get("AIRCONTROL_PORT", "8765"))
    lan_ip = get_lan_ip()
    reachable = lan_ip != "127.0.0.1"
    display_url = f"http://{lan_ip}:{port}/"
    pairing_url = f"http://{lan_ip}:{port}/?token={auth.token}"
    qr_svg = pairing_qr_svg(pairing_url) if reachable else ""

    lan_server, _lan_thread = start_background(lan_ip, port)
    if not wait_started(lan_server, timeout=8):
        tell(
            f"AirControl could not listen on {lan_ip}:{port}.\n\n"
            "Close the other AirControl window and start it again."
        )
        return

    stop_event = threading.Event()

    def snapshot() -> dict:
        running = bool(lan_server.started and not lan_server.should_exit)
        notice = ""
        if not reachable:
            notice = "This PC has no Wi-Fi address. Connect to a network and start AirControl again."
        elif not running:
            notice = f"AirControl is not listening on port {port}."
        return {
            "ok": running,
            "reachable": reachable and running,
            "state_label": "Listening" if running else "Not running",
            "address": display_url,
            "pin": auth.pin,
            "qr_svg": qr_svg,
            "phones": presence.snapshot() if running else [],
            "paired_count": len(auth.trusted_devices),
            "notice": notice,
        }

    console = HostConsole(snapshot, auth.forget_devices, stop_event)
    console_port = reserve_port()
    host_server, _host_thread = start_background(
        "127.0.0.1",
        console_port,
        console.app,
        reclaim=False,
    )
    if not wait_started(host_server, timeout=8):
        lan_server.should_exit = True
        tell("AirControl could not open its window service.")
        return

    browser = find_browser()
    if browser is None:
        lan_server.should_exit = True
        host_server.should_exit = True
        tell("AirControl needs Microsoft Edge or Google Chrome to open its window.")
        return

    window_url = f"http://127.0.0.1:{console_port}/"
    try:
        marker = Path(os.environ.get("LOCALAPPDATA", str(ROOT_DIR))) / "AirControl"
        marker.mkdir(parents=True, exist_ok=True)
        (marker / "window.url").write_text(window_url, encoding="utf-8")
    except OSError:
        pass
    try:
        open_window(browser, window_url)
    except OSError as exc:
        lan_server.should_exit = True
        host_server.should_exit = True
        tell(f"AirControl could not open the window.\n\n{exc}")
        return

    first_poll_by = time.monotonic() + 40
    while not stop_event.is_set():
        if console.last_poll:
            if time.monotonic() - console.last_poll > 8:
                break
        elif time.monotonic() > first_poll_by:
            tell("The AirControl window did not open. Close any other AirControl window and start it again.")
            break
        stop_event.wait(0.25)

    if hasattr(backend, "release_all"):
        backend.release_all()
    lan_server.should_exit = True
    host_server.should_exit = True
    time.sleep(0.3)
    os._exit(0)


def main() -> None:
    try:
        _run()
    except Exception:
        tell("AirControl could not start.\n\n" + traceback.format_exc())


if __name__ == "__main__":
    main()
