import json
import logging
import os
import threading
from pathlib import Path

from app.core import config, form_secrets, key_index
from app.engine.commands import CommandError

APP_ID = "format"
PROVIDERS = {"anthropic": "ANTHROPIC_API_KEY", "openai": "OPENAI_API_KEY", "elevenlabs": "ELEVENLABS_API_KEY"}
_lock = threading.RLock()
_ready: dict = {"data": None}


def use_android_key(raw: bytes) -> None:
    form_secrets.configure(APP_ID, config.data_dir(), android_key=raw)
    _ready["data"] = config.data_dir()


def _start() -> None:
    if _ready["data"] is None:
        form_secrets.configure(APP_ID, config.data_dir())
        _ready["data"] = config.data_dir()


def _path() -> Path:
    return config.data_dir() / "secrets.json"


def _read() -> dict:
    p = _path()
    if not p.is_file():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _write(data: dict) -> None:
    p = _path()
    tmp = p.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(data, fh)
    os.replace(tmp, p)
    try:
        os.chmod(p, 0o600)
    except OSError:
        pass


def _drop_plain(provider: str) -> None:
    data = _read()
    if data.pop(provider, None) is not None and data:
        _write(data)
    elif not data:
        _path().unlink(missing_ok=True)


def migrate() -> None:
    with _lock:
        _start()
        for name, value in _read().items():
            try:
                if isinstance(value, str) and value and not key_index.summary(name)[0]:
                    key_index.put(name, value)
                    if form_secrets.get(name) != value:
                        continue
                _drop_plain(name)
            except Exception as err:
                logging.getLogger("format").warning("a saved key (%s) could not move to the key store and stays where it was: %s", name, err)


def _env(provider: str) -> str | None:
    var = PROVIDERS.get(provider)
    return os.environ.get(var) or None if var else None


def _kept(provider: str) -> bool:
    _start()
    return key_index.summary(provider)[0] or bool(_read().get(provider))


def has(provider: str) -> bool:
    with _lock:
        return _kept(provider) or bool(_env(provider))


def api_key(provider: str) -> str | None:
    with _lock:
        _start()
        if key_index.summary(provider)[0]:
            try:
                saved = key_index.get(provider)
            except form_secrets.SecretsError as err:
                raise CommandError(f"The saved key could not be read: {err}. Allow FormAT to use it, then try again.", 401) from None
        else:
            saved = _read().get(provider)
    return saved or _env(provider)


def source(provider: str) -> str | None:
    with _lock:
        if _kept(provider):
            return "format"
    if _env(provider):
        return ".env" if PROVIDERS[provider] in config.ENV_FILE_KEYS else "environment"
    return None


def save(provider: str, key: str) -> None:
    with _lock:
        _start()
        try:
            key_index.put(provider, key)
        except (form_secrets.SecretsError, OSError) as err:
            raise CommandError(f"The key was not saved: {err}") from None
        _drop_plain(provider)


def clear(provider: str) -> None:
    with _lock:
        _start()
        try:
            key_index.delete(provider)
        except (form_secrets.SecretsError, OSError) as err:
            raise CommandError(f"The key was not removed: {err}") from None
        _drop_plain(provider)


def store() -> str:
    return key_index.store()


def hint(provider: str) -> str | None:
    with _lock:
        _start()
        kept, last = key_index.summary(provider)
        key = None if kept else _read().get(provider) or _env(provider)
    if kept:
        return f"...{last}" if last else "set"
    if not key:
        return None
    return f"...{key[-4:]}" if len(key) > 8 else "set"
