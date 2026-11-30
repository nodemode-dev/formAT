import datetime
import hashlib
import ipaddress
import os
import threading
from pathlib import Path

from app.core import config

LIFE_DAYS = 825
RENEW_DAYS = 30
_lock = threading.Lock()


def folder() -> Path:
    return config.data_dir() / "devices"


def cert_path() -> Path:
    return folder() / "listener.crt"


def key_path() -> Path:
    return folder() / "listener.key"


def write_private(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}")
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
        os.replace(temp, path)
    except BaseException:
        temp.unlink(missing_ok=True)
        raise
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def _load():
    from cryptography import x509
    from cryptography.hazmat.primitives import serialization
    try:
        cert = x509.load_pem_x509_certificate(cert_path().read_bytes())
        key = serialization.load_pem_private_key(key_path().read_bytes(), password=None)
    except (OSError, ValueError, TypeError):
        return None
    if cert.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo) != key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo):
        return None
    left = cert.not_valid_after_utc - datetime.datetime.now(datetime.timezone.utc)
    return cert if left > datetime.timedelta(days=RENEW_DAYS) else None


def _names(addresses: list[str]) -> list:
    from cryptography import x509
    found: list = [x509.DNSName("localhost")]
    for text in [*addresses, "127.0.0.1"]:
        try:
            ip = ipaddress.ip_address(text)
        except ValueError:
            continue
        if x509.IPAddress(ip) not in found:
            found.append(x509.IPAddress(ip))
    return found


def _make(addresses: list[str]) -> None:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "FormAT paired devices")])
    now = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=5)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now).not_valid_after(now + datetime.timedelta(days=LIFE_DAYS))
            .add_extension(x509.SubjectAlternativeName(_names(addresses)), critical=False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .sign(key, hashes.SHA256()))
    write_private(key_path(), key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    write_private(cert_path(), cert.public_bytes(serialization.Encoding.PEM))


def ensure(addresses: list[str]) -> tuple[Path, Path]:
    with _lock:
        if _load() is None:
            _make(addresses)
        try:
            os.chmod(key_path(), 0o600)
        except OSError:
            pass
        return cert_path(), key_path()


def fingerprint() -> str | None:
    from cryptography import x509
    from cryptography.hazmat.primitives import serialization
    try:
        cert = x509.load_pem_x509_certificate(cert_path().read_bytes())
    except (OSError, ValueError):
        return None
    return hashlib.sha256(cert.public_bytes(serialization.Encoding.DER)).hexdigest()


def spaced(fp: str | None) -> str | None:
    return ":".join(fp[i:i + 2] for i in range(0, len(fp), 2)).upper() if fp else None
