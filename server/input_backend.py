from abc import ABC, abstractmethod
import ctypes
from ctypes import wintypes
import sys


def _enable_windows_dpi_awareness() -> None:
    if sys.platform != "win32":
        return
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass


# Win32 SendInput structures for true relative mouse movement (MOUSEEVENTF_MOVE).
# Unlike SetCursorPos, MOUSEEVENTF_MOVE feeds deltas directly into the Windows
# input stream without GetCursorPos round-trip races and at sub-millisecond cost.
if sys.platform == "win32":
    ULONG_PTR = wintypes.WPARAM

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [
            ("dx", wintypes.LONG),
            ("dy", wintypes.LONG),
            ("mouseData", wintypes.DWORD),
            ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD),
            ("dwExtraInfo", ULONG_PTR),
        ]

    class _INPUTunion(ctypes.Union):
        _fields_ = [("mi", MOUSEINPUT)]

    class INPUT(ctypes.Structure):
        _fields_ = [
            ("type", wintypes.DWORD),
            ("u", _INPUTunion),
        ]

    INPUT_MOUSE = 0
    MOUSEEVENTF_MOVE = 0x0001
    MOUSEEVENTF_ABSOLUTE = 0x8000
    MOUSEEVENTF_MOVE_NOCOALESCE = 0x2000
    _send_input = ctypes.windll.user32.SendInput
    _send_input.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
    _send_input.restype = wintypes.UINT


class InputBackend(ABC):
    @abstractmethod
    def move_relative(self, dx: int, dy: int) -> None:
        pass

    def center_cursor(self) -> None:
        """Put the cursor in the middle of the primary screen (no-op by default)."""

    @abstractmethod
    def click(self, button: str = "left", count: int = 1) -> None:
        pass

    @abstractmethod
    def mouse_down(self, button: str = "left") -> None:
        pass

    @abstractmethod
    def mouse_up(self, button: str = "left") -> None:
        pass

    @abstractmethod
    def scroll(self, dx: float, dy: float) -> None:
        pass

    @abstractmethod
    def zoom(self, dy: int) -> None:
        pass

    @abstractmethod
    def type_text(self, text: str) -> None:
        pass

    @abstractmethod
    def send_key(self, key_name: str, modifiers: list[str] | None = None) -> None:
        pass


class PynputBackend(InputBackend):
    def __init__(self) -> None:
        _enable_windows_dpi_awareness()
        from pynput.mouse import Button, Controller as MouseController
        from pynput.keyboard import Key, KeyCode, Controller as KeyboardController

        self._is_win32 = sys.platform == "win32"
        self._mouse = MouseController()
        self._keyboard = KeyboardController()
        self._Key = Key
        self._KeyCode = KeyCode
        self._buttons = {
            "left": Button.left,
            "right": Button.right,
            "middle": Button.middle,
        }
        self._held_buttons: set[str] = set()

        # Lookup table mapping protocol key names to pynput Key objects
        self._special_keys = {
            "enter": Key.enter,
            "backspace": Key.backspace,
            "tab": Key.tab,
            "esc": Key.esc,
            "space": Key.space,
            "delete": Key.delete,
            "home": Key.home,
            "end": Key.end,
            "page_up": Key.page_up,
            "page_down": Key.page_down,
            "up": Key.up,
            "down": Key.down,
            "left": Key.left,
            "right": Key.right,
            "f1": Key.f1,
            "f2": Key.f2,
            "f3": Key.f3,
            "f4": Key.f4,
            "f5": Key.f5,
            "f6": Key.f6,
            "f7": Key.f7,
            "f8": Key.f8,
            "f9": Key.f9,
            "f10": Key.f10,
            "f11": Key.f11,
            "f12": Key.f12,
            "ctrl": Key.ctrl,
            "alt": Key.alt,
            "shift": Key.shift,
            "win": Key.cmd,
            "media_play_pause": Key.media_play_pause,
            "media_volume_up": Key.media_volume_up,
            "media_volume_down": Key.media_volume_down,
            "media_volume_mute": Key.media_volume_mute,
            "media_next": Key.media_next,
            "media_previous": Key.media_previous,
        }

    def move_relative(self, dx: int, dy: int) -> None:
        if dx == 0 and dy == 0:
            return
        if self._is_win32:
            inp = INPUT(
                type=INPUT_MOUSE,
                u=_INPUTunion(
                    mi=MOUSEINPUT(
                        dx=int(dx),
                        dy=int(dy),
                        mouseData=0,
                        dwFlags=MOUSEEVENTF_MOVE | MOUSEEVENTF_MOVE_NOCOALESCE,
                        time=0,
                        dwExtraInfo=0,
                    )
                ),
            )
            _send_input(1, ctypes.byref(inp), ctypes.sizeof(INPUT))
        else:
            self._mouse.move(dx, dy)

    def center_cursor(self) -> None:
        if not self._is_win32:
            return
        inp = INPUT(
            type=INPUT_MOUSE,
            u=_INPUTunion(
                mi=MOUSEINPUT(
                    dx=32768,
                    dy=32768,
                    mouseData=0,
                    dwFlags=MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE,
                    time=0,
                    dwExtraInfo=0,
                )
            ),
        )
        _send_input(1, ctypes.byref(inp), ctypes.sizeof(INPUT))

    def click(self, button: str = "left", count: int = 1) -> None:
        btn = self._buttons.get(button, self._buttons["left"])
        self._mouse.click(btn, count)

    def mouse_down(self, button: str = "left") -> None:
        btn = self._buttons.get(button, self._buttons["left"])
        self._held_buttons.add(button)
        self._mouse.press(btn)

    def mouse_up(self, button: str = "left") -> None:
        btn = self._buttons.get(button, self._buttons["left"])
        self._held_buttons.discard(button)
        self._mouse.release(btn)

    def release_all(self) -> None:
        for button in list(self._held_buttons):
            self.mouse_up(button)

    def scroll(self, dx: float, dy: float) -> None:
        ix, iy = int(round(dx)), int(round(dy))
        if ix == 0 and iy == 0:
            return
        self._mouse.scroll(ix, iy)

    def zoom(self, dy: int) -> None:
        if dy == 0:
            return
        with self._keyboard.pressed(self._Key.ctrl):
            self._mouse.scroll(0, int(dy))

    def _resolve_key(self, key_name: str):
        lower = key_name.lower()
        if lower in self._special_keys:
            return self._special_keys[lower]
        if len(key_name) == 1:
            return self._KeyCode.from_char(key_name)
        return None

    def type_text(self, text: str) -> None:
        if not text:
            return
        for ch in text:
            if ch == "\n" or ch == "\r":
                self._keyboard.tap(self._Key.enter)
            elif ch == "\t":
                self._keyboard.tap(self._Key.tab)
            else:
                self._keyboard.type(ch)

    def send_key(self, key_name: str, modifiers: list[str] | None = None) -> None:
        target = self._resolve_key(key_name)
        if target is None:
            return

        mod_objs = []
        if modifiers:
            for m in modifiers:
                mod_key = self._special_keys.get(m.lower())
                if mod_key is not None and mod_key not in mod_objs:
                    mod_objs.append(mod_key)

        for mod in mod_objs:
            self._keyboard.press(mod)
        try:
            self._keyboard.tap(target)
        finally:
            for mod in reversed(mod_objs):
                self._keyboard.release(mod)


def create_backend() -> InputBackend:
    return PynputBackend()
