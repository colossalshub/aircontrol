# AirControl

<p align="center">
  <img src="docs/readme-desktop.png" width="720" alt="AirControl window with the pairing QR code, the 4-digit PIN, and a connected iPhone">
</p>

<p align="center">The PC window. The QR code and PIN stay on this machine. A phone on the same Wi-Fi shows up here while it is connected.</p>

<p align="center">
  <img src="docs/readme-dark.png" width="250" alt="AirControl phone app in the dark theme, with the touchpad, modifier keys, and mouse buttons">
  <img src="docs/readme-light.png" width="250" alt="AirControl phone app in the light theme, with the same touchpad layout">
</p>

<p align="center">The phone. Dark is the default. Light is a switch in Settings.</p>

AirControl turns a phone into a low-latency touchpad and keyboard for a Windows PC on the same Wi-Fi. The phone runs a zero-dependency web app. The PC injects native Win32 relative mouse deltas and keystrokes.

The PC window is the pairing surface: QR code, address, a 4-digit PIN that changes every launch, a power switch, and the phones that are connected. The phone is the instrument: a full-screen pad, a thumb stack of keys and mouse buttons, and sheets for typing and settings.

```text
+-------------------------------+      loopback only       +-------------------------------+
| AirControl window (Edge/Chrome)| <--------------------> | host/  on 127.0.0.1           |
| QR, PIN, phones, power         |                        | PIN is never served on the LAN|
+-------------------------------+                          +-------------------------------+

+-------------------------------+   WebSocket  LAN :8765   +-------------------------------+
| Phone browser or home screen   | ---------------------> | FastAPI (server/main.py)      |
|                                |  {"t":"m","dx":4.2,"dy":-1.8} @ <=250 Hz               |
| - 4 ms touch batching          |  {"t":"s","dx":0.0,"dy":1.4}                           |
| - EMA velocity pointer curve   |  {"t":"key","k":"f11","m":[]}                          |
| - System keyboard relay        | <--------------------- | Win32 SendInput relative move |
+-------------------------------+   15s heartbeat + PIN    +-------------------------------+
```

## Quick start

1. Install the Python dependencies:

	```powershell
	python -m pip install -r requirements.txt
	```

2. Double-click `run.bat`. AirControl opens a window in Microsoft Edge or Google Chrome with the QR code, the address, and the 4-digit PIN.
3. Scan the QR code with the phone camera. On a new phone, enter the PIN once. That phone is remembered until you forget it.

`python server/main.py` starts the same phone server and prints the QR code in the terminal, without the window.

Each [GitHub Release](https://github.com/colossalshub/aircontrol/releases) also includes `AirControl.exe`. Double-click that file. It does not need Python installed. The first launch copies the program to `%LOCALAPPDATA%\AirControl\app` and starts that copy, so Python is not unpacked into Temp and a `PYTHONHOME` left by another install is ignored. Later launches start the copy already there. If Windows says the publisher is unknown, choose **More info**, then **Run anyway**.

A new server instance stops any older AirControl process holding port `8765`. Set `AIRCONTROL_PORT` before `server/main.py` to choose another port. The window needs Edge or Chrome.

## Optional HTTPS for phone sensors

The phone server can use HTTPS on its existing LAN address and port. With no TLS settings, it stays on HTTP as before. Set both `AIRCONTROL_TLS_CERT` and `AIRCONTROL_TLS_KEY` to PEM files to enable HTTPS; an incomplete or invalid pair stops startup with an error instead of silently falling back to HTTP. The PC management window remains a separate HTTP service bound only to `127.0.0.1`.

On Windows, install [mkcert](https://github.com/FiloSottile/mkcert#installation) (for example, `choco install mkcert`), open PowerShell in the repository, and run:

```powershell
.\packaging\setup-local-https.ps1
```

The release build also places `setup-local-https.ps1` next to `AirControl.exe`. Before changing Windows' trusted root store, the script explains that `mkcert -install` will install or reuse mkcert's local CA and asks you to type `YES`. It reuses the existing mkcert CA; it only creates a CA if one does not already exist. The script creates a certificate for the selected LAN IPv4 address (as an IP SAN) and sets the two TLS paths for your Windows user. If automatic address selection is wrong, pass the address shown by AirControl:

```powershell
.\packaging\setup-local-https.ps1 -LanIp 192.168.1.20
```

Start `run.bat` or `release\AirControl.exe` from that same PowerShell window to use the new settings immediately. The paths are also saved as Windows user environment variables; sign out and back in before launching from Explorer so it receives the updated environment. The PC window and CLI QR/banner will use `https://` on the existing port, and the phone client will use WSS automatically. The certificate includes that LAN IP; rerun setup if the PC's address changes. To turn HTTPS off, clear both user environment variables and the current shell values, then restart AirControl:

```powershell
[Environment]::SetEnvironmentVariable("AIRCONTROL_TLS_CERT", $null, "User")
[Environment]::SetEnvironmentVariable("AIRCONTROL_TLS_KEY", $null, "User")
Remove-Item Env:AIRCONTROL_TLS_CERT, Env:AIRCONTROL_TLS_KEY -ErrorAction SilentlyContinue
```

### Trust the mkcert CA on each phone

The phone must trust the mkcert root CA before opening the HTTPS link. The setup script displays the exact paths to `rootCA.pem` and a DER-encoded public certificate at `%LOCALAPPDATA%\AirControl\certs\aircontrol-rootCA.cer`. For iPhone/iPad, transfer only this `.cer` file using a trusted offline method, such as a USB drive that can be opened in the iPhone Files app. The `.cer` contains only the public root certificate. Do not copy or share `rootCA-key.pem`: it can issue certificates trusted by every device that trusts this CA. Do not transfer the certificate through AirControl's untrusted HTTP connection or bypass a browser warning.

- **Android:** Follow [Google's certificate installation steps](https://support.google.com/pixelphone/answer/2844832). In Settings, open **Security & privacy → More security settings → Encryption & credentials → Install a certificate**, then install the CA certificate. Menu names vary by Android version and manufacturer; choose the certificate-authority option, not a Wi-Fi/client certificate option. Android/browser policies differ on user-installed CAs. Open the exact `https://<PC-LAN-IP>:8765/` address and confirm the browser reports a valid secure connection before using Air Mouse.
- **iPhone/iPad:** Open the transferred `.cer` file and follow the prompts to download/install its configuration profile. If needed, review it under **Settings → General → VPN & Device Management** and install it. Then open **Settings → General → About → Certificate Trust Settings** and enable full trust for the mkcert root certificate, following [Apple's certificate trust guide](https://support.apple.com/en-us/102390). Reopen AirControl in Safari or its home-screen app and confirm the HTTPS address loads without a certificate warning. Menu labels may vary by iOS version; remove the profile under VPN & Device Management if you no longer want to trust this local CA.

Air Mouse's optional diagnostics panel reports secure-context, orientation API, permission, sensor-event, alpha/beta/gamma, calibration, relative-delta, and WebSocket state locally on the phone. Raw orientation values are not logged or sent; AirControl sends only the relative movement needed to control the cursor.

If a browser reports a certificate error, stop there; do not continue past or disable the warning. Check that the root CA is installed and trusted, the phone is using the PC's current LAN IP, and the certificate was regenerated for that IP. Some Android configurations or managed browsers may not trust a locally installed CA; in that case keep using HTTP and the touchpad/on-screen buttons, or use a properly managed trusted certificate. Never expose the mkcert root private key.

## The PC window

The window is a loopback page. Closing it stops AirControl. The phone server can be turned off and back on with the power switch without closing the window.

| What you see | What it does |
| --- | --- |
| QR code and address | Opens the phone app on this PC's LAN address. **Copy address** puts that URL on the clipboard. |
| 4-digit PIN | The code a new phone enters once. It changes every time AirControl starts. |
| Phones | Each connected phone, its address, and what it is doing (moving, scrolling, typing). |
| Forget paired phones | Clears trusted phones. They need the current PIN the next time they connect. |
| `Ctrl+Alt+Shift+Q` | Releases held mouse buttons and stops AirControl immediately. |

The window listens on `127.0.0.1` only. The PIN and the phone list are not available on the LAN address.

## The phone

Touchpad is the default mode and fills the screen. One finger moves the cursor. The hint on an empty pad says the rest: tap clicks, two fingers scroll. Use the Touchpad / Air Mouse switch above the surface to change modes. Connection state is the lamp and one word next to the AirControl name: connecting, connected, or stopped. Tap that control to pair again.

The phone retries automatically after a dropped connection, and the PC allows brief Wi-Fi or browser pauses before closing an idle socket. For the most reliable response, keep the phone on the same Wi-Fi as the PC and keep AirControl open; mobile operating systems may pause network activity when an app is in the background.

The thumb stack stays on the pad:

- **Ctrl, Alt, Shift, Win** latch and apply to the next key.
- **Esc, Tab, Bksp, Enter** fire immediately.
- The three mouse buttons are left, middle, and right click.

**Type** opens the phone's own keyboard and sends what you type. **Keys** and **Settings** slide over the pad and close back to it.

### Air Mouse

Air Mouse uses phone orientation to send relative cursor deltas through the existing WebSocket mouse-move protocol. Hold the phone comfortably, then choose **Recenter / Calibrate**; this selects the pointing direction and centers the PC cursor. Turning your wrist sideways moves the cursor sideways and tipping the phone up or down moves it up or down, in either hold. Motion follows changes in pointing direction rather than absolute phone position; recalibrate to reset your wrist posture or switch between holds. Sensitivity defaults to 90 px/° with **Precise**, **Balanced**, and **Fast** presets, plus a slider and adjustable jitter deadzone. Use **Invert up / down** if tipping feels reversed. **Freeze cursor** pauses movement and recenters when unfrozen. Tap the surface to left-click, double-tap to double-click, hold to drag, or use a two-finger tap to right-click. The mouse buttons below the surface remain available as fallbacks in either mode.

**Sensor security:** [Device orientation](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent) requires a secure context in browsers that enforce the [secure-context requirement](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts). The default HTTP LAN address remains available; optionally configure HTTPS using the steps above. The phone must trust the certificate or Air Mouse will report certificate/secure-context guidance and sensor motion will remain unavailable. Some browsers also require [motion permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static) from a user gesture, which Air Mouse requests when selected. Browser support and permission behavior vary, and sensor behavior has not been validated on physical phones.

### Keys

A field for typed or pasted text, with **Send**. Shortcut keys (F11, Alt+Tab, copy, paste, undo, desktop, and the rest). Arrow keys, Home, End, Page Up, and Page Down.

### Settings

Settings stay on the phone in `localStorage`.

| Setting | What it changes |
| --- | --- |
| Smooth, Precise, Fast | Pointer curve. Smooth keeps a slow finger precise and lets a quick swipe cross the screen. Precise is linear. Fast accelerates harder. |
| Adaptive smooth filter | Cuts finger jitter. |
| Pointer sensitivity | Scales movement. The default is `1.65x`. |
| Scroll speed | Scales two-finger scroll. |
| Natural two-finger scroll | Content follows the fingers. |
| Scroll momentum | Coasting after the fingers lift. |
| Haptic feedback | Vibration on clicks and gestures. |
| Dark screen | Dark theme on, light theme off. Dark is the default until this is turned off. |
| Enter PIN, Reconnect, Forget this phone | Pair again, retry the socket, or drop this phone's saved trust. |

## Install as a full-screen phone app

A home-screen install hides the browser toolbars.

- **iOS (Safari):** Tap **Share**, then **Add to Home Screen**. Open that icon and enter the 4-digit PIN from the AirControl window once. The home-screen app has its own storage.
- **Android (Chrome):** Tap the three-dot menu, then **Add to Home screen** or **Install app**.

If browser storage is cleared, or the server state is reset, tap **AirControl** in the top bar and enter the current PIN.

## Allow port 8765 in Windows Defender Firewall

If Windows Defender Firewall offers a broad application-level exception for AirControl or Python, cancel that prompt and use the scoped port rule below instead. Do not enable the **Public networks** profile.

If the phone cannot reach the PC, open inbound TCP `8765` on private networks from an elevated PowerShell prompt:

```powershell
New-NetFirewallRule -DisplayName "AirControl LAN" -Direction Inbound -LocalPort 8765 -Protocol TCP -Profile Private -RemoteAddress LocalSubnet -Action Allow
```

## Touchpad gestures

| Gesture | PC action | How it is decided |
| --- | --- | --- |
| 1-finger slide | Move the cursor | 4 ms flush floor (`<= 250 Hz`), EMA-smoothed velocity curve, sub-pixel accumulator |
| 1-finger tap | Left click | Touch shorter than `210 ms` and travel under `10 px` |
| 2-finger tap | Right click | Both fingers tap within `250 ms` |
| 2-finger slide | Vertical or horizontal scroll | Dominant-axis lock, natural or standard direction |
| Hold `320 ms`, then slide | Click and drag | Left button stays down until the finger lifts |
| Tap, then touch and slide | Click and drag | Laptop-style double-tap drag inside `280 ms` |
| 2-finger pinch or spread | Zoom | Pinch mode after a `28 px` spread change, sent as `Ctrl` plus the scroll wheel |
| `Ctrl+Alt+Shift+Q` on the PC | Stop | Releases held mouse buttons and exits |

## Air Mouse gestures

| Gesture | PC action |
| --- | --- |
| Turn or tip the phone after calibration | Relative cursor movement |
| Tap | Left click |
| Double-tap | Double-click |
| Press and hold, then tilt | Hold left button and drag |
| Two-finger tap | Right-click |
| Freeze cursor | Pause motion; recenter when unfrozen |

Air Mouse is an additional mode; the Touchpad mode and its gesture thresholds are unchanged. Recalibrate if you switch between holding the phone flat and upright. A mode change, page hide, reconnect, or WebSocket disconnect releases client-held buttons; the server also releases all held buttons when a socket ends or AirControl stops.

## Why the cursor feels native

1. **The touch pipeline is not capped at 60 Hz.** Mobile browsers often run `requestAnimationFrame` at 60 Hz (`16.7 ms`) while the digitizer samples at 120 Hz or 240 Hz. `client/app.js` flushes accumulated deltas from `touchmove` with a `4 ms` floor.
2. **Velocity is smoothed before it accelerates.** Raw `touchmove` gaps jitter by a few milliseconds, and a raw velocity spikes. `client/app.js` filters velocity with an exponential moving average (`0.65` prior + `0.35` current) before the pointer curve.
3. **Windows receives relative motion.** `server/input_backend.py` calls `user32.SendInput` with `MOUSEEVENTF_MOVE` and `SetProcessDpiAwareness(2)`. Fractional pixels stay in a remainder on the server and are applied on a later move. Held mouse buttons are released if the phone drops.
4. **Air Mouse also sends relative motion.** Its orientation processor (`client/air-mouse.js`) tracks the phone's pointing direction in world space, so horizontal motion is yaw and vertical motion is pitch with no `beta`/`gamma` axis coupling. It filters the angle change with a speed-adaptive low-pass that uses the sensor's own timestamps (heavy smoothing at rest, light while moving), ignores sensor creep when the phone is still, applies a small hysteresis deadband in degrees, then reuses the same `m <dx> <dy>` socket message. No absolute screen coordinates are sent.

## WebSocket wire protocol (`/ws`)

Messages are JSON objects checked by `validate_ws_message()` in `server/auth.py`. Compression is off (`ws_per_message_deflate=False`).

| Type (`t`) | Example | Bounds |
| --- | --- | --- |
| `m` | `{"t": "m", "dx": 12.4, "dy": -3.1}` | Finite floats clamped to `[-600.0, 600.0]` |
| `c` | `{"t": "c", "b": "left", "n": 1}` | `b` in `left`, `right`, `middle`; `n` in `1..3` |
| `md` / `mu` | `{"t": "md", "b": "left"}` | `b` in `left`, `right`, `middle`. Released on disconnect. |
| `s` | `{"t": "s", "dx": 0.0, "dy": 1.25}` | Finite floats clamped to `[-80.0, 80.0]` |
| `z` | `{"t": "z", "dy": 1}` | Integer clamped to `[-5, 5]` |
| `k` | `{"t": "k", "v": "hello"}` | Non-empty string, at most `120` characters |
| `key` | `{"t": "key", "k": "t", "m": ["ctrl"]}` | One character or an allowlisted key. Up to 4 modifiers: `ctrl`, `alt`, `shift`, `win`. |
| `p` | `{"t": "p"}` | Echoed by the server as a 15-second keepalive |

## Security model

- **The phone server binds the LAN address, not every interface.** `server/qr.py` finds the outbound IPv4 address, and `server/main.py` listens on that address. Do not port-forward `8765`.
- **The window is loopback-only.** `server/console.py` rejects status, power, and forget calls that do not come from `127.0.0.1` or `::1`. The PIN page is not on the phone server.
- **A PIN pairs a phone once.** `.aircontrol_state.json` stores the server token and trusted device tokens. A new phone verifies the 4-digit PIN at `POST /api/pair`. Five failed guesses from one IP return `HTTP 429` for 30 seconds.
- **Each socket is rate limited.** `TokenBucketRateLimiter` in `server/auth.py` allows 320 messages per second sustained, with a burst of 120, and drops the rest.
- **A dropped phone cannot leave a button down.** The WebSocket handler calls `backend.release_all()` when the socket ends.

## Repository layout

```text
aircontrol/
├── desktop.py              # Opens the window, starts the phone server, stops when the window closes
├── run.bat                 # Launches desktop.py
├── host/
│   ├── index.html          # QR, PIN, phones, power
│   ├── style.css
│   └── app.js
├── server/
│   ├── main.py             # Phone routes, WebSocket loop, port reclaim, panic hotkey
│   ├── tls.py              # Optional certificate and private-key validation
│   ├── console.py          # Loopback API for the window
│   ├── presence.py         # Connected phones and what they are doing
│   ├── input_backend.py    # Win32 relative mouse, pynput keyboard
│   ├── auth.py             # PIN, device trust, message checks, rate limit
│   ├── qr.py               # LAN address and QR image
│   └── paths.py            # Paths that still work in the packaged exe
├── client/
│   ├── index.html          # Touchpad, Keys, Settings, PIN
│   ├── style.css           # Dark and light themes
│   ├── app.js              # Gestures, keyboard relay, WebSocket client
│   ├── air-mouse.js        # Orientation processing and held-button lifecycle
│   ├── manifest.json
│   └── icons/
├── docs/
│   ├── readme-desktop.png  # PC window
│   ├── readme-dark.png     # Phone, dark
│   └── readme-light.png    # Phone, light
├── requirements.txt
└── README.md
```
