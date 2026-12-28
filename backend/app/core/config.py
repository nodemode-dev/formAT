import os
from pathlib import Path

from app import __version__

APP_NAME = "FormAT"
VERSION = __version__
BACKEND_DIR = Path(__file__).resolve().parents[2]
REPO_DIR = BACKEND_DIR.parent
PORT = int(os.environ.get("FORMAT_PORT", "8490"))
FRONTEND_PORT = 5490


ENV_FILE_KEYS: set[str] = set()


def _load_env() -> None:
    env = BACKEND_DIR / ".env"
    if not env.is_file():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and value and key not in os.environ:
            os.environ[key] = value
            ENV_FILE_KEYS.add(key)


_load_env()


def data_dir() -> Path:
    root = Path(os.environ.get("FORMAT_DATA_DIR") or BACKEND_DIR / "data")
    root.mkdir(parents=True, exist_ok=True)
    return root


def workspace_dir() -> Path:
    root = data_dir() / "workspace"
    root.mkdir(parents=True, exist_ok=True)
    return root


DESKTOP = os.environ.get("FORMAT_DESKTOP") == "1"
ANDROID = os.environ.get("FORMAT_PLATFORM") == "android"


NOTICES_NAME = "THIRD-PARTY-NOTICES.txt"


def notices_path() -> Path:
    import sys
    if os.environ.get("FORMAT_NOTICES"):
        return Path(os.environ["FORMAT_NOTICES"])
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", "")) / NOTICES_NAME
    return REPO_DIR / NOTICES_NAME


def frontend_dist() -> Path:
    return Path(os.environ.get("FORMAT_DIST") or REPO_DIR / "frontend" / "dist")


def dist_dir() -> Path | None:
    if os.environ.get("FORMAT_SERVE_DIST") != "1" and not DESKTOP:
        return None
    dist = frontend_dist()
    return dist if (dist / "index.html").is_file() else None


def cors_origins() -> list[str]:
    import sys
    if getattr(sys, "frozen", False):
        return []
    return [f"http://localhost:{FRONTEND_PORT}", f"http://127.0.0.1:{FRONTEND_PORT}",
            f"http://localhost:{FRONTEND_PORT + 1}", f"http://127.0.0.1:{FRONTEND_PORT + 1}",
            "tauri://localhost", "http://tauri.localhost"]


def providers() -> dict[str, bool]:
    from app.core import secrets
    return {name: secrets.has(name) for name in secrets.PROVIDERS}
