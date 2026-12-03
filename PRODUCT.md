# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Someone at a Windows PC who keeps their phone on the same Wi-Fi and uses it as the pointing device. The job is to move the cursor, click, drag, scroll, zoom, type, and fire shortcuts without reaching for a mouse or the PC keyboard. Pairing happens once per phone, from a 4-digit PIN printed in the PC terminal.

## Product Purpose

AirControl turns a phone browser, or a home-screen web app, into a low-latency touchpad and keyboard for that PC. Success is a cursor that feels native: sub-millisecond Win32 relative motion, a pad that occupies the hand, and a connection that is obvious when it drops.

## Positioning

The phone sends raw relative deltas and keystrokes over a LAN WebSocket. The PC injects them with Win32 `SendInput` (`MOUSEEVENTF_MOVE`) and a sub-pixel remainder, instead of reading and rewriting the cursor position. A neighboring remote could not truthfully claim that path.

## Operating Context

The PC runs `server/main.py` (or `run.bat`) on the outbound LAN IPv4 address, port 8765 by default. The phone opens the printed URL or scans the terminal QR, enters the PIN once, and is trusted via a device token stored in the browser. Later visits reconnect with the saved token. If storage is cleared or the server state resets, the person taps the connection control and enters the current PIN.

The phone is held in portrait. The touchpad is the primary surface and stays on screen. Keyboard entry and settings open over it and close back to the pad. The person is usually looking at the PC monitor, not the phone, so connection state and gesture feedback have to be readable in a glance.

## Capabilities and Constraints

Confirmed client capabilities that stay:

- One-finger move, tap to left-click, hold or double-tap to drag, two-finger tap to right-click, two-finger scroll, two-finger pinch to zoom.
- Optional Air Mouse mode: phone rotation (yaw and pitch of the pointing direction) drives relative cursor motion after calibration, with sensitivity, adaptive jitter filtering, cursor freeze/recenter, and tap/hold mouse controls. Optional local HTTPS enables device orientation in secure-context browsers when the phone trusts the configured certificate; HTTP remains available when TLS is not configured. Sensor compatibility has not been validated on physical devices.
- Modifier latch (Ctrl, Alt, Shift, Win) plus Esc, Tab, Backspace, Enter, and the existing shortcut and arrow keys.
- A system keyboard that can be summoned for live typing, and a field that sends pasted text.
- Settings that persist in `localStorage`: tracking profile (Smooth, Precise, Fast), adaptive smooth filter, pointer sensitivity, scroll speed, natural scroll, kinetic scroll momentum, haptics, and theme.
- PIN pairing, QR or URL token apply, retry, and reset saved auth.
- Connection states: connecting, connected, disconnected, with reconnect.

Removed: the Media tab and its volume, playback, and video-shortcut controls. Do not restore them.

Structure the person confirmed: one phone surface. Touchpad is the default and fills the screen; Air Mouse is an additional cursor mode. Keyboard and settings are sheets over the active surface, not peer tabs.

Technical constraints that stay: LAN-only binding, 4-digit PIN with lockout, per-socket rate limit, mouse-button release on disconnect, `touch-action: none`, safe-area insets, no page zoom, and the existing WebSocket message types. The client is static HTML, CSS, and JavaScript served by FastAPI. Do not add a framework. Air Mouse reuses relative mouse deltas and does not send absolute screen positions. Optional TLS uses the same LAN port, while the PC management interface stays HTTP on loopback only. HTTP remains the fallback when no TLS pair is configured; never silently downgrade an invalid TLS configuration. Do not claim sensor availability when the browser denies access or the page is not a secure context.

## Brand Commitments

The product name is AirControl. Interface copy stays functional and does not use cyberpunk vocabulary, slogans, or scene-setting. The default appearance is a dark neon feel. A light theme remains available in Settings and is off by default for a new device (existing saved preference still wins).

## Evidence on Hand

Behavior and protocol are documented in `README.md`. The incumbent client is `client/index.html`, `client/style.css`, `client/app.js`, and `client/manifest.json`. There are no testimonials, benchmarks beyond the README's implementation claims, or marketing pages. Do not invent customers, latency numbers, or capabilities the server does not implement.

## Product Principles

- The pad is the product. Chrome, labels, and secondary tools yield space to the touch surface.
- Glanceable connection state beats explanatory copy. The person is watching the PC.
- Gesture fidelity and existing controls outrank new features.
- Secondary tools (keyboard, settings, pairing) appear over the pad and dismiss back to it.
- Copy names the action. It does not name a genre.
