import io
import socket
import qrcode


def get_lan_ip() -> str:
    """
    Detect the primary outbound LAN IPv4 address without sending any traffic.
    Falls back to 127.0.0.1 if offline.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
    except OSError:
        ip = "127.0.0.1"
    finally:
        sock.close()
    return ip


def print_pairing_banner(url: str, pin: str | None = None, panic_hotkey: str = "Ctrl+Alt+Shift+Q") -> None:
    """Print the connection URL, confirmation PIN, panic hotkey, and ASCII QR code."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_L,
        box_size=1,
        border=2,
    )
    qr.add_data(url)
    qr.make(fit=True)

    buf = io.StringIO()
    qr.print_ascii(out=buf, invert=True)
    qr_str = buf.getvalue()

    line = "=" * 62
    print(f"\n{line}")
    print("  AirControl : Wireless Touchpad, Keyboard & Media Remote")
    print(line)
    print("  Scan this QR code with your phone camera (on the same Wi-Fi):\n")
    print(qr_str)
    print(f"  URL          : {url}")
    if pin:
        print(f"  4-Digit PIN  : {pin}  (enter once on new phone / home-screen app)")
    print(f"  Panic Hotkey : {panic_hotkey}  (immediately stops server)")
    print(f"{line}\n")
