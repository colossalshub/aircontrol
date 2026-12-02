"""Locations that stay valid when AirControl is a packaged exe."""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import sys


def resource_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parent.parent


def state_file() -> Path:
    if not getattr(sys, "frozen", False):
        return resource_root() / ".aircontrol_state.json"

    folder = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "AirControl"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "state.json"
    if target.exists():
        return target

    # A build launched from this repo can keep the phones already paired.
    # onefile used to live at dist/AirControl.exe; the folder build is
    # dist/AirControl/AirControl.exe, one directory deeper.
    exe_dir = Path(sys.executable).resolve().parent
    for base in (exe_dir, exe_dir.parent, exe_dir.parent.parent, exe_dir.parent.parent.parent):
        sibling = base / ".aircontrol_state.json"
        if sibling.is_file():
            shutil.copyfile(sibling, target)
            break
    return target
