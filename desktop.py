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
from server.qr import get_lan_ip, pairing_qr_svg, phone_url
from server.tls import TLSSettings, TLSConfigurationError, load_tls_settings


class LanSwitch:
    """Turns the phone server off and back on without closing the window."""

    def __init__(
        self,
        host: str,
        port: int,
        tls_settings: TLSSettings | None = None,
    ) -> None:
        self.host = host
        self.port = port
        self.tls_settings = tls_settings
        self._lock = threading.Lock()
        self._server = None
        self._thread: threading.Thread | None = None

    def running(self) -> bool:
        server = self._server
        return server is not None and bool(server.started) and not server.should_exit

    def set(self, on: bool) -> bool:
        with self._lock:
            if on:
                self._start()
            else:
                self._stop()
            return self.running()

    def _start(self) -> None:
        if self.running():
            return
        if not _port_free(self.host, self.port, timeout=5):
            return
        server, thread = start_background(
            self.host,
            self.port,
            reclaim=False,
            tls_settings=self.tls_settings,
        )
        if not wait_started(server, timeout=8):
            _halt(server, thread)
            return
        self._server = server
        self._thread = thread

    def _stop(self) -> None:
        server = self._server
        thread = self._thread
        if server is None:
            return
        if hasattr(backend, "release_all"):
            backend.release_all()
        _halt(server, thread)
        if thread is not None and thread.is_alive():
            return
        self._server = None
        self._thread = None


def _halt(server, thread: threading.Thread | None) -> None:
    server.should_exit = True
    server.force_exit = True
    if thread is not None:
        thread.join(timeout=6)


def _port_free(host: str, port: int, timeout: float) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind((host, port))
                return True
            except OSError:
                time.sleep(0.05)
    return False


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
    try:
        tls_settings = load_tls_settings()
    except TLSConfigurationError as exc:
        tell(f"AirControl HTTPS configuration error.\n\n{exc}")
        return

    lan_ip = get_lan_ip()
    reachable = lan_ip != "127.0.0.1"
    display_url = phone_url(lan_ip, port, secure=tls_settings is not None)
    pairing_url = phone_url(
        lan_ip,
        port,
        token=auth.token,
        secure=tls_settings is not None,
    )
    qr_svg = pairing_qr_svg(pairing_url) if reachable else ""

    switch = LanSwitch(lan_ip, port, tls_settings=tls_settings)
    if not switch.set(True):
        tell(
            f"AirControl could not listen on {lan_ip}:{port}.\n\n"
            "Close the other AirControl window and start it again."
        )
        return

    stop_event = threading.Event()

    def snapshot() -> dict:
        running = switch.running()
        notice = ""
        if not reachable:
            notice = "This PC has no Wi-Fi address. Connect to a network and start AirControl again."
        elif not running:
            notice = "AirControl is off. Turn it on to let a phone connect."
        return {
            "ok": running,
            "reachable": reachable and running,
            "state_label": "Listening" if running else "Off",
            "address": display_url,
            "pin": auth.pin,
            "qr_svg": qr_svg,
            "phones": presence.snapshot() if running else [],
            "paired_count": len(auth.trusted_devices),
            "notice": notice,
        }

    console = HostConsole(snapshot, auth.forget_devices, switch.set)
    console_port = reserve_port()
    host_server, _host_thread = start_background(
        "127.0.0.1",
        console_port,
        console.app,
        reclaim=False,
    )
    if not wait_started(host_server, timeout=8):
        switch.set(False)
        tell("AirControl could not open its window service.")
        return

    browser = find_browser()
    if browser is None:
        switch.set(False)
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
        switch.set(False)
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

    switch.set(False)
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
