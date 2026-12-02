"""Live phone links for the AirControl window."""

from __future__ import annotations

import threading
import time


def phone_label(user_agent: str) -> str:
    ua = (user_agent or "").lower()
    if "ipad" in ua:
        return "iPad"
    if "iphone" in ua:
        return "iPhone"
    if "android" in ua:
        return "Android"
    if "mobile" in ua:
        return "Phone"
    return "Phone"


def activity_line(activity: str, seconds: int) -> str:
    if seconds < 5:
        if activity == "Connected":
            return "Just connected"
        return activity
    if seconds < 60:
        unit = "second" if seconds == 1 else "seconds"
        return f"{activity} for {seconds} {unit}"
    minutes = seconds // 60
    if minutes < 60:
        unit = "minute" if minutes == 1 else "minutes"
        return f"{activity} for {minutes} {unit}"
    hours = minutes // 60
    unit = "hour" if hours == 1 else "hours"
    return f"{activity} for {hours} {unit}"


class _Link:
    def __init__(self, link_id: int, address: str, label: str, opened: float) -> None:
        self.id = link_id
        self.address = address
        self.label = label
        self.opened = opened
        self.last_seen = opened
        self.last_input = opened
        self.activity = "Connected"


class Presence:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._links: dict[int, _Link] = {}
        self._next_id = 1

    def open(self, address: str, label: str, now: float | None = None) -> int:
        opened = time.monotonic() if now is None else now
        with self._lock:
            link_id = self._next_id
            self._next_id += 1
            self._links[link_id] = _Link(link_id, address, label or "Phone", opened)
            return link_id

    def note(self, link_id: int, activity: str | None = None, now: float | None = None) -> None:
        seen = time.monotonic() if now is None else now
        try:
            with self._lock:
                link = self._links.get(link_id)
                if link is None:
                    return
                link.last_seen = seen
                if activity:
                    link.activity = activity
                    link.last_input = seen
        except Exception:
            return

    def close(self, link_id: int) -> None:
        with self._lock:
            self._links.pop(link_id, None)

    def snapshot(self, now: float | None = None, idle_after: float = 2.5) -> list[dict[str, object]]:
        current = time.monotonic() if now is None else now
        with self._lock:
            links = list(self._links.values())
        links.sort(key=lambda item: item.opened)
        rows: list[dict[str, object]] = []
        for link in links:
            quiet = (current - link.last_input) >= idle_after
            activity = "Connected" if quiet else link.activity
            seconds = max(0, int(current - link.opened))
            rows.append(
                {
                    "id": link.id,
                    "label": link.label,
                    "address": link.address,
                    "activity": activity,
                    "seconds": seconds,
                    "detail": activity_line(activity, seconds),
                    "live": not quiet,
                }
            )
        return rows


presence = Presence()
