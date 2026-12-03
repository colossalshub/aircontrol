from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import ssl
from collections.abc import Mapping


class TLSConfigurationError(ValueError):
    """Raised when optional HTTPS is configured with unusable certificate files."""


@dataclass(frozen=True)
class TLSSettings:
    certfile: Path
    keyfile: Path

    def uvicorn_kwargs(self) -> dict[str, str]:
        return {
            "ssl_certfile": str(self.certfile),
            "ssl_keyfile": str(self.keyfile),
        }


def load_tls_settings(environ: Mapping[str, str] | None = None) -> TLSSettings | None:
    """Load and validate optional Uvicorn TLS files from the process environment."""
    env = os.environ if environ is None else environ
    cert_value = env.get("AIRCONTROL_TLS_CERT", "").strip()
    key_value = env.get("AIRCONTROL_TLS_KEY", "").strip()
    if not cert_value and not key_value:
        return None
    if not cert_value or not key_value:
        raise TLSConfigurationError(
            "Set both AIRCONTROL_TLS_CERT and AIRCONTROL_TLS_KEY, or clear both to use HTTP."
        )

    certfile = Path(cert_value).expanduser().resolve()
    keyfile = Path(key_value).expanduser().resolve()
    if not certfile.is_file():
        raise TLSConfigurationError(f"TLS certificate file does not exist: {certfile}")
    if not keyfile.is_file():
        raise TLSConfigurationError(f"TLS private-key file does not exist: {keyfile}")

    try:
        ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER).load_cert_chain(
            certfile=str(certfile),
            keyfile=str(keyfile),
        )
    except (OSError, ssl.SSLError) as exc:
        raise TLSConfigurationError(
            f"Could not load the configured TLS certificate and key: {exc}"
        ) from exc

    return TLSSettings(certfile=certfile, keyfile=keyfile)
