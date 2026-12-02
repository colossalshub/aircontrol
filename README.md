# AirControl

<p align="center">
  <img src="docs/readme-dark.png" width="250" alt="AirControl main screen in the dark theme">
  <img src="docs/readme-light.png" width="250" alt="AirControl main screen in the light theme">
</p>

<p align="center">Dark &nbsp;&middot;&nbsp; Light</p>

Low-latency Wi-Fi touchpad and keyboard for Windows. Your phone runs a zero-dependency web app over WebSockets. Your PC injects native Win32 relative mouse deltas and keystrokes in sub-millisecond time.

```text
+-----------------------------------+         WebSocket (LAN IPv4 : 8765)         +-----------------------------------+
| Phone Browser or Home-Screen App  |  ---------------------------------------->  | FastAPI + Uvicorn (server/main.py)|
|                                   |   {"t":"m","dx":4.2,"dy":-1.8} @ <=250 Hz   |                                   |
| - 4 ms touch batching (120Hz+)    |   {"t":"s","dx":0.0,"dy":1.4}               | - TokenBucketRateLimiter (320/s)  |
| - EMA velocity pointer curve      |   {"t":"key","k":"f11","m":[]}              | - Sub-pixel remainder accumulator |
| - Sentinel IME input relay        |  <----------------------------------------  | - Win32 SendInput MOUSEEVENTF_MOVE|
+-----------------------------------+         15s heartbeat + PIN pairing         +-----------------------------------+
```

## Quick start

1. Install the four Python dependencies:
	```powershell
	python -m pip install -r requirements.txt
	```
2. Start AirControl by double-clicking `run.bat`. A window opens with the QR code, the 4-digit PIN, and any phone that is connected.
3. Scan the QR code with your phone camera, then enter the PIN once to trust your phone.

`python server/main.py` still starts the same server and prints the QR code in the terminal.

The Windows program is also attached to each [GitHub Release](https://github.com/colossalshub/aircontrol/releases) as `AirControl.exe`. Double-click that file. It does not need Python installed. Windows may say the publisher is unknown; choose **More info**, then **Run anyway**.

Starting a new server instance automatically stops any older AirControl process holding port `8765`. To set a custom port, set `AIRCONTROL_PORT` before running `server/main.py`.

## Install as a full-screen phone app

Installing AirControl to your home screen removes browser toolbars and gives you a dedicated app icon.

- **iOS (Safari):** Tap **Share**, then tap **Add to Home Screen**. Open the home-screen app and enter the 4-digit PIN from the AirControl window once to link its isolated storage.
- **Android (Chrome):** Tap the three-dot menu, then tap **Add to Home screen** or **Install app**.

If you clear browser storage or reset the server state, tap **AirControl** in the top bar and enter the current 4-digit PIN from the AirControl window.

## Allow port 8765 in Windows Defender Firewall

On first run, Windows Defender Firewall prompts you to allow `python.exe`. Check **Private networks**, leave **Public networks** unchecked, and click **Allow access**.

If your phone cannot reach the PC over Wi-Fi, run this command in an elevated PowerShell prompt to open inbound TCP port `8765` on private networks:

```powershell
New-NetFirewallRule -DisplayName "AirControl LAN" -Direction Inbound -LocalPort 8765 -Protocol TCP -Profile Private -Action Allow
```

## Touchpad gestures and controls

| Gesture or control | PC action | Implementation detail |
| --- | --- | --- |
| 1-finger slide | Move cursor | 4 ms flush floor (`<= 250 Hz`), EMA-smoothed velocity curve, sub-pixel accumulator |
| 1-finger tap | Left click | Fires when touch duration is `< 210 ms` and travel is `< 10 px` |
| 2-finger tap | Right click | Fires when both fingers tap within `250 ms` |
| 2-finger slide | Vertical or horizontal scroll | Dominant-axis locking with natural or standard scroll direction |
| Hold `320 ms` then slide | Click-and-drag | Latches left mouse button (`md`) until finger release (`mu`) |
| Tap, then touch and slide | Click-and-drag | Laptop-style double-tap drag within a `280 ms` window |
| 2-finger pinch or spread | Zoom in or out | Locks to pinch mode after `28 px` spread change and sends `Ctrl` + scroll wheel |
| `Ctrl` + `Alt` + `Shift` + `Q` (on PC) | Emergency kill switch | Releases held mouse buttons and exits the server process immediately |

## Why the cursor feels native

1. **Unthrottled 120 Hz+ touch pipeline.** Mobile browsers often cap `requestAnimationFrame` at 60 Hz (`16.7 ms`) even when the touch digitizer samples at 120 Hz or 240 Hz. `client/app.js` flushes accumulated deltas directly from `touchmove` with a `4 ms` floor.
2. **EMA velocity smoothing.** Raw `touchmove` frame deltas jitter by 2 to 6 ms, which causes instantaneous velocity calculations to spike. `client/app.js` filters velocity through an exponential moving average (`0.65` prior + `0.35` current) before computing pointer acceleration.
3. **Direct Win32 `SendInput` relative motion.** On Windows, `pynput`'s default `MouseController.move` calls `GetCursorPos` followed by `SetCursorPos`. `server/input_backend.py` bypasses `SetCursorPos` and calls `user32.SendInput` with `MOUSEEVENTF_MOVE` and `SetProcessDpiAwareness(2)`, feeding relative pixel deltas straight into the Windows input stream while preserving fractional remainders on the server.

## WebSocket wire protocol (`/ws`)

All messages are JSON objects validated at the boundary by `validate_ws_message()` in `server/auth.py` with `ws_per_message_deflate=False`.

| Type (`t`) | Payload example | Bounds enforced by `validate_ws_message()` |
| --- | --- | --- |
| `m` | `{"t": "m", "dx": 12.4, "dy": -3.1}` | Finite floats clamped to `[-600.0, 600.0]` |
| `c` | `{"t": "c", "b": "left", "n": 1}` | `b` in `{"left", "right", "middle"}`, `n` in `1..3` |
| `md` / `mu` | `{"t": "md", "b": "left"}` | `b` in `{"left", "right", "middle"}`; auto-released on disconnect |
| `s` | `{"t": "s", "dx": 0.0, "dy": 1.25}` | Finite floats clamped to `[-80.0, 80.0]` |
| `z` | `{"t": "z", "dy": 1}` | Integer clamped to `[-5, 5]` |
| `k` | `{"t": "k", "v": "hello"}` | Non-empty string up to `120` characters |
| `key` | `{"t": "key", "k": "t", "m": ["ctrl"]}` | Single char or allowlisted special key; up to 4 modifiers (`ctrl`, `alt`, `shift`, `win`) |
| `p` | `{"t": "p"}` | Echoed back by server for 15-second keepalive |

## Security model

- **LAN-only binding.** `server/qr.py` resolves the outbound LAN interface IP via a UDP socket probe, and `server/main.py` binds Uvicorn strictly to that address (`192.168.x.x`), never `0.0.0.0`. Do not port-forward port `8765` on your router.
- **Persistent token and 4-digit PIN pairing.** `.aircontrol_state.json` stores the server token and trusted `device_token` values across restarts. First-time devices must verify the 4-digit PIN from the AirControl window at `POST /api/pair`. Five failed PIN guesses from an IP trigger a 30-second `HTTP 429` lockout.
- **Per-socket rate limiting.** `TokenBucketRateLimiter` in `server/auth.py` caps each WebSocket connection at 320 messages/second sustained (120 burst) and drops excess frames.
- **Disconnect safety.** If a phone disconnects mid-drag, the `finally` block in `websocket_endpoint` calls `backend.release_all()` so mouse buttons never stay stuck down.

## Repository layout

```text
aircontrol/
├── server/
│   ├── main.py           # FastAPI routes, WebSocket loop, port reclamation, panic hotkey
│   ├── input_backend.py  # InputBackend ABC, Win32 SendInput relative mouse, pynput keyboard/media
│   ├── auth.py           # SessionAuth (.aircontrol_state.json), PIN lockout, schema validator, rate limiter
│   └── qr.py             # Outbound LAN IP detector and terminal ASCII QR generator
├── client/
│   ├── index.html        # Touchpad, Keys and Settings sheets, and PIN pairing
│   ├── style.css         # Dark and light themes with touch-action and safe-area guards
│   ├── app.js            # Multi-touch state machine, sentinel keyboard relay, WebSocket client
│   ├── manifest.json     # Standalone PWA manifest
│   └── icons/
│       ├── icon.png      # Mouse mark for the home screen, window, and tab
│       └── icon.svg      # Earlier room mark
├── docs/
│   ├── readme-dark.png   # Main screen, dark theme
│   └── readme-light.png  # Main screen, light theme
├── requirements.txt      # fastapi, uvicorn[standard], pynput, qrcode
├── run.bat               # Opens the AirControl window
├── desktop.py            # Window launcher
├── host/                 # QR, PIN, and connected-phone window
└── README.md
```
