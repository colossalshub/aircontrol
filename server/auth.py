import json
import math
from pathlib import Path
import secrets
import time
from typing import Any

from server.paths import state_file


ALLOWED_BUTTONS = {"left", "right", "middle"}
ALLOWED_MODIFIERS = {"ctrl", "alt", "shift", "win"}
ALLOWED_SPECIAL_KEYS = {
    "enter",
    "backspace",
    "tab",
    "esc",
    "space",
    "delete",
    "home",
    "end",
    "page_up",
    "page_down",
    "up",
    "down",
    "left",
    "right",
    "f1",
    "f2",
    "f3",
    "f4",
    "f5",
    "f6",
    "f7",
    "f8",
    "f9",
    "f10",
    "f11",
    "f12",
    "ctrl",
    "alt",
    "shift",
    "win",
    "media_play_pause",
    "media_volume_up",
    "media_volume_down",
    "media_volume_mute",
    "media_next",
    "media_previous",
}


class TokenBucketRateLimiter:
    """Per-connection token bucket limiter for high-frequency WebSocket messages."""

    def __init__(self, rate_per_sec: float = 320.0, burst: float = 120.0) -> None:
        self.rate = rate_per_sec
        self.burst = burst
        self.tokens = burst
        self.last_check = time.monotonic()

    def allow(self, cost: float = 1.0) -> bool:
        now = time.monotonic()
        elapsed = max(0.0, now - self.last_check)
        self.last_check = now
        self.tokens = min(self.burst, self.tokens + elapsed * self.rate)
        if self.tokens >= cost:
            self.tokens -= cost
            return True
        return False


def validate_ws_message(raw: Any) -> dict[str, Any] | None:
    """
    Validate and normalize an incoming WebSocket JSON payload at the boundary.
    Returns a clean dict with guaranteed types and bounds, or None if invalid.
    """
    if not isinstance(raw, dict):
        return None

    msg_type = raw.get("t")
    if not isinstance(msg_type, str):
        return None

    if msg_type == "m":
        dx = raw.get("dx", 0.0)
        dy = raw.get("dy", 0.0)
        if not isinstance(dx, (int, float)) or not isinstance(dy, (int, float)):
            return None
        if not (math.isfinite(dx) and math.isfinite(dy)):
            return None
        return {
            "t": "m",
            "dx": max(-600.0, min(600.0, float(dx))),
            "dy": max(-600.0, min(600.0, float(dy))),
        }

    if msg_type == "c":
        button = raw.get("b", "left")
        count = raw.get("n", 1)
        if not isinstance(button, str) or button not in ALLOWED_BUTTONS:
            return None
        if not isinstance(count, int) or isinstance(count, bool):
            return None
        return {"t": "c", "b": button, "n": max(1, min(3, count))}

    if msg_type in ("md", "mu"):
        button = raw.get("b", "left")
        if not isinstance(button, str) or button not in ALLOWED_BUTTONS:
            return None
        return {"t": msg_type, "b": button}

    if msg_type == "s":
        dx = raw.get("dx", 0.0)
        dy = raw.get("dy", 0.0)
        if not isinstance(dx, (int, float)) or not isinstance(dy, (int, float)):
            return None
        if not (math.isfinite(dx) and math.isfinite(dy)):
            return None
        return {
            "t": "s",
            "dx": max(-80.0, min(80.0, float(dx))),
            "dy": max(-80.0, min(80.0, float(dy))),
        }

    if msg_type == "z":
        dy = raw.get("dy", 0)
        if not isinstance(dy, int) or isinstance(dy, bool):
            return None
        return {"t": "z", "dy": max(-5, min(5, dy))}

    if msg_type == "k":
        val = raw.get("v")
        if not isinstance(val, str) or not val or len(val) > 120:
            return None
        return {"t": "k", "v": val}

    if msg_type == "key":
        key_name = raw.get("k")
        raw_mods = raw.get("m", [])
        if not isinstance(key_name, str):
            return None
        key_clean = key_name.strip().lower()
        if len(key_clean) != 1 and key_clean not in ALLOWED_SPECIAL_KEYS:
            return None
        if not isinstance(raw_mods, list) or len(raw_mods) > 4:
            return None
        mods: list[str] = []
        for m in raw_mods:
            if not isinstance(m, str) or m.lower() not in ALLOWED_MODIFIERS:
                return None
            mods.append(m.lower())
        return {"t": "key", "k": key_clean, "m": mods}

    if msg_type == "p":
        return {"t": "p"}

    if msg_type == "center":
        return {"t": "center"}

    return None


class SessionAuth:
    def __init__(self, state_path: Path | None = None) -> None:
        self._state_file = state_path or state_file()
        self.token: str = ""
        self.pin: str = ""
        self.trusted_devices: set[str] = set()
        self._pin_failures: dict[str, tuple[int, float]] = {}
        self._load_or_create()

    def _load_or_create(self) -> None:
        self.pin = f"{secrets.randbelow(9000) + 1000}"

        if self._state_file.exists():
            try:
                data = json.loads(self._state_file.read_text(encoding="utf-8"))
                self.token = str(data.get("token", ""))
                devices = data.get("trusted_devices", [])
                if isinstance(devices, list):
                    self.trusted_devices = {str(d) for d in devices if d}
            except Exception:
                pass

        if not self.token:
            self.token = secrets.token_urlsafe(12)
        self._save()

    def _save(self) -> None:
        try:
            payload = {
                "token": self.token,
                "trusted_devices": sorted(self.trusted_devices),
            }
            self._state_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        except Exception:
            pass

    def verify_token(self, candidate: str | None) -> bool:
        if not candidate:
            return False
        return secrets.compare_digest(self.token, candidate)

    def check_pin_lockout(self, client_ip: str) -> float:
        """Return remaining lockout seconds if client_ip has failed PIN 5+ times."""
        entry = self._pin_failures.get(client_ip)
        if not entry:
            return 0.0
        count, unlock_at = entry
        if count < 5:
            return 0.0
        now = time.monotonic()
        if now < unlock_at:
            return unlock_at - now
        self._pin_failures.pop(client_ip, None)
        return 0.0

    def verify_pin(self, candidate: str | None, client_ip: str = "local") -> bool:
        if self.check_pin_lockout(client_ip) > 0:
            return False
        if not candidate:
            return False
        ok = secrets.compare_digest(self.pin, candidate.strip())
        if ok:
            self._pin_failures.pop(client_ip, None)
            return True

        count, _ = self._pin_failures.get(client_ip, (0, 0.0))
        count += 1
        lock_seconds = 30.0 if count >= 5 else 0.0
        self._pin_failures[client_ip] = (count, time.monotonic() + lock_seconds)
        return False

    def is_trusted_device(self, device_token: str | None) -> bool:
        if not device_token:
            return False
        return device_token in self.trusted_devices

    def issue_device_token(self) -> str:
        dev_token = secrets.token_urlsafe(18)
        self.trusted_devices.add(dev_token)
        self._save()
        return dev_token

    def forget_devices(self) -> int:
        count = len(self.trusted_devices)
        self.trusted_devices.clear()
        self._save()
        return count
