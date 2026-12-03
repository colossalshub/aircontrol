from datetime import datetime, timedelta, timezone
import ipaddress
import json
from pathlib import Path
import socket
import ssl
import threading
import urllib.error
import urllib.request

import pytest

from server.console import HostConsole
from server.main import app, auth, start_background, wait_started
from server.qr import pairing_qr_svg, phone_url
from server.tls import TLSConfigurationError, load_tls_settings


def _write_test_certificate(folder: Path) -> tuple[Path, Path]:
    pytest.importorskip("cryptography", reason="TLS integration tests need a test-certificate generator")
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "127.0.0.1")])
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(private_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=7))
        .add_extension(
            x509.SubjectAlternativeName(
                [
                    x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
                    x509.DNSName("localhost"),
                ]
            ),
            critical=False,
        )
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .sign(private_key, hashes.SHA256())
    )
    certfile = folder / "test-cert.pem"
    keyfile = folder / "test-key.pem"
    certfile.write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
    keyfile.write_bytes(
        private_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    return certfile, keyfile


def _available_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _start_server(
    asgi_app,
    tls_settings=None,
) -> tuple[object, threading.Thread, int]:
    port = _available_port()
    server, thread = start_background(
        "127.0.0.1",
        port,
        asgi_app=asgi_app,
        reclaim=False,
        tls_settings=tls_settings,
    )
    if not wait_started(server, timeout=8):
        server.should_exit = True
        thread.join(timeout=8)
        pytest.fail("Uvicorn did not start")
    return server, thread, port


def _stop_server(server, thread: threading.Thread) -> None:
    server.should_exit = True
    thread.join(timeout=3)
    if thread.is_alive():
        server.force_exit = True
        thread.join(timeout=5)
    assert not thread.is_alive(), "Uvicorn did not stop"


def test_tls_is_optional_and_requires_a_complete_file_pair(tmp_path):
    assert load_tls_settings({}) is None

    with pytest.raises(TLSConfigurationError, match="Set both"):
        load_tls_settings({"AIRCONTROL_TLS_CERT": str(tmp_path / "cert.pem")})

    with pytest.raises(TLSConfigurationError, match="does not exist"):
        load_tls_settings(
            {
                "AIRCONTROL_TLS_CERT": str(tmp_path / "missing-cert.pem"),
                "AIRCONTROL_TLS_KEY": str(tmp_path / "missing-key.pem"),
            }
        )


def test_tls_settings_validate_and_pass_pem_files_to_uvicorn(tmp_path):
    certfile, keyfile = _write_test_certificate(tmp_path)
    settings = load_tls_settings(
        {
            "AIRCONTROL_TLS_CERT": str(certfile),
            "AIRCONTROL_TLS_KEY": str(keyfile),
        }
    )

    assert settings is not None
    assert settings.certfile == certfile.resolve()
    assert settings.keyfile == keyfile.resolve()
    assert settings.uvicorn_kwargs() == {
        "ssl_certfile": str(certfile.resolve()),
        "ssl_keyfile": str(keyfile.resolve()),
    }


def test_phone_url_and_qr_use_https_when_configured():
    url = phone_url("192.168.1.8", 8765, token="a+b", secure=True)

    assert url == "https://192.168.1.8:8765/?token=a%2Bb"
    assert phone_url("192.168.1.8", 8765) == "http://192.168.1.8:8765/"
    assert phone_url("::1", 8765, secure=True) == "https://[::1]:8765/"
    assert pairing_qr_svg(url).startswith("<svg")


def test_http_server_starts_without_tls_settings(monkeypatch):
    monkeypatch.delenv("AIRCONTROL_TLS_CERT", raising=False)
    monkeypatch.delenv("AIRCONTROL_TLS_KEY", raising=False)
    assert load_tls_settings() is None

    server, thread, port = _start_server(app)
    try:
        assert server.config.ws_ping_interval == 30.0
        assert server.config.ws_ping_timeout == 60.0
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=5) as response:
            assert response.status == 200
            assert "AirControl" in response.read().decode("utf-8")
    finally:
        _stop_server(server, thread)


def test_https_pairing_websocket_and_loopback_management(tmp_path, monkeypatch):
    certfile, keyfile = _write_test_certificate(tmp_path)
    settings = load_tls_settings(
        {
            "AIRCONTROL_TLS_CERT": str(certfile),
            "AIRCONTROL_TLS_KEY": str(keyfile),
        }
    )
    assert settings is not None

    monkeypatch.setattr(auth, "_state_file", tmp_path / "paired-state.json")
    monkeypatch.setattr(auth, "pin", "1234")
    monkeypatch.setattr(auth, "_pin_failures", {})
    monkeypatch.setattr(auth, "trusted_devices", set())
    server, thread, port = _start_server(app, tls_settings=settings)
    try:
        tls_context = ssl.create_default_context(cafile=str(certfile))
        request = urllib.request.Request(
            f"https://127.0.0.1:{port}/api/pair",
            data=json.dumps({"pin": "1234", "token": auth.token}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        bad_pin_request = urllib.request.Request(
            f"https://127.0.0.1:{port}/api/pair",
            data=json.dumps({"pin": "0000", "token": auth.token}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with pytest.raises(urllib.error.HTTPError) as rejected:
            urllib.request.urlopen(bad_pin_request, context=tls_context, timeout=5)
        assert rejected.value.code == 401
        rejected.value.close()

        with urllib.request.urlopen(request, context=tls_context, timeout=5) as response:
            paired = json.loads(response.read().decode("utf-8"))
        assert paired["ok"] is True
        assert auth.is_trusted_device(paired["device_token"])

        from websockets.sync.client import connect

        ws_url = (
            f"wss://127.0.0.1:{port}/ws"
            f"?token={paired['token']}&device={paired['device_token']}"
        )
        with connect(ws_url, ssl=tls_context, open_timeout=5) as websocket:
            websocket.send('{"t":"p"}')
            assert websocket.recv() == '{"t":"p"}'
    finally:
        _stop_server(server, thread)

    console = HostConsole(
        lambda: {"ok": True, "address": "https://192.168.1.8:8765/"},
        lambda: 0,
        lambda on: on,
    )
    console_server, console_thread, console_port = _start_server(console.app)
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{console_port}/api/status",
            timeout=5,
        ) as response:
            status = json.loads(response.read().decode("utf-8"))
        assert status["ok"] is True
        assert status["address"].startswith("https://")
    finally:
        _stop_server(console_server, console_thread)
