import io
import ipaddress
import socket
from urllib.parse import urlencode
import qrcode
import qrcode.image.svg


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


def pairing_qr_svg(url: str) -> str:
    """Build a quiet-zone QR as SVG. The host window colors the modules."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(url)
    qr.make(fit=True)
    image = qr.make_image(image_factory=qrcode.image.svg.SvgPathFillImage)
    buf = io.BytesIO()
    image.save(buf)
    text = buf.getvalue().decode("utf-8")
    start = text.find("<svg")
    if start < 0:
        raise RuntimeError("QR SVG was empty")
    svg = text[start:]
    svg = svg.replace('<rect fill="white" x="0" y="0" width="100%" height="100%"/>', "")
    if "<script" in svg.lower():
        raise RuntimeError("QR SVG was not plain")
    return svg


def phone_url(
    host: str,
    port: int,
    token: str | None = None,
    secure: bool = False,
) -> str:
    """Build the phone address and optional one-time pairing URL."""
    try:
        address = f"[{host}]" if ipaddress.ip_address(host).version == 6 else host
    except ValueError:
        address = host
    scheme = "https" if secure else "http"
    url = f"{scheme}://{address}:{port}/"
    if token:
        url += "?" + urlencode({"token": token})
    return url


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
