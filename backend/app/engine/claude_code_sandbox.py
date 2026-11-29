import json
import platform as _platform
import re
import secrets
import shutil
import sys
from collections.abc import Callable
from pathlib import Path, PurePosixPath, PureWindowsPath

from app import providers
from app.core import config

FORBIDDEN_FLAGS = ("--dangerously-skip-permissions", "--allow-dangerously-skip-permissions")
FORBIDDEN_MODES = ("bypassPermissions",)
DOMAIN = re.compile(r"^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")
MAX_DOMAINS = 200


class LaunchRefused(providers.ProviderError):
    pass


def support(platform: str | None = None, which: Callable[[str], str | None] = shutil.which, release: str | None = None) -> dict:
    plat = platform or sys.platform
    rel = (release if release is not None else _platform.release()).lower()
    if plat == "darwin":
        if which("sandbox-exec"):
            return {"available": True, "kind": "macos", "said": ""}
        return {"available": False, "kind": None, "said": "this Mac has no sandbox-exec"}
    if plat.startswith("linux"):
        if "microsoft" in rel and "wsl2" not in rel and "standard" not in rel:
            return {"available": False, "kind": None, "said": "WSL 1 has no sandbox for it; WSL 2 does"}
        missing = [p for p in ("bwrap", "socat") if not which(p)]
        if missing:
            return {"available": False, "kind": None, "said": f"install {' and '.join('bubblewrap' if p == 'bwrap' else p for p in missing)} to turn it on"}
        return {"available": True, "kind": "linux", "said": ""}
    if plat in ("win32", "cygwin"):
        return {"available": False, "kind": None, "said": "on Windows it needs its own set-up first"}
    return {"available": False, "kind": None, "said": f"it has no sandbox on {plat}"}


def clean_domains(value: object) -> list[str]:
    if not isinstance(value, list) or len(value) > MAX_DOMAINS:
        raise ValueError(f"takes a list of up to {MAX_DOMAINS} host names, such as example.com or *.example.com")
    out: list[str] = []
    for item in value:
        host = item.strip().lower() if isinstance(item, str) else ""
        if len(host) > 253 or not DOMAIN.match(host):
            raise ValueError(f"takes host names such as example.com or *.example.com, and {item!r} is not one")
        if host not in out:
            out.append(host)
    return out


def edit_rule(path: Path | str, windows: bool) -> str:
    if windows:
        p = PureWindowsPath(str(path))
        drive = p.drive.rstrip(":").lower()
        rest = "/".join(p.parts[1:])
        return f"Edit(//{drive}/{rest}/**)" if len(drive) == 1 else f"Edit({p.as_posix()}/**)"
    return f"Edit(/{PurePosixPath(str(path)).as_posix()}/**)"


def settings_for(workspace: Path, domains: list[str], read_only: list[Path], found: dict, hidden: list[Path] | None = None, windows: bool | None = None) -> dict:
    win = sys.platform in ("win32", "cygwin") if windows is None else windows
    out: dict = {"permissions": {"disableBypassPermissionsMode": "disable", "deny": [edit_rule(p, win) for p in read_only]}}
    if not found["available"]:
        return out
    out["sandbox"] = {
        "enabled": True,
        "failIfUnavailable": True,
        "autoAllowBashIfSandboxed": False,
        "allowUnsandboxedCommands": False,
        "excludedCommands": [],
        "network": {"allowedDomains": list(domains), "strictAllowlist": True},
        "filesystem": {"allowWrite": [str(workspace)], "denyWrite": [str(p) for p in read_only],
                       "denyRead": [str(p) for p in hidden or []], "allowRead": [str(workspace), *(str(p) for p in read_only)]},
    }
    return out


def check_args(args: list[str]) -> None:
    for i, word in enumerate(args):
        flag, eq, value = word.partition("=")
        if flag in FORBIDDEN_FLAGS:
            raise LaunchRefused(f"FormAT never starts Claude Code with {flag}")
        if flag == "--permission-mode" and (value if eq else (args[i + 1] if i + 1 < len(args) else "")) in FORBIDDEN_MODES:
            raise LaunchRefused("FormAT never starts Claude Code in bypass permissions mode")


def launch_dir() -> Path:
    return config.data_dir() / "claude-code"


def write_launch(settings: dict) -> Path:
    from app.engine import lan_cert
    path = launch_dir() / f"launch-{secrets.token_hex(8)}.json"
    lan_cert.write_private(path, json.dumps(settings, indent=2).encode("utf-8"))
    return path


def status(settings: dict, found: dict | None = None) -> dict:
    found = found or support()
    domains = list(settings.get("claudeCodeDomains") or [])
    if found["available"]:
        reach = ("they have no network" if not domains else f"they reach only {', '.join(domains[:6])}{' and more' if len(domains) > 6 else ''}")
        note = f"Claude Code runs sandboxed: its commands can change only the chat's folder, and {reach}."
    else:
        note = f"Claude Code runs without its sandbox here: its commands are not sandboxed ({found['said']}). In Ask mode each command still waits for your approval."
    return {"sandboxed": bool(found["available"]), "kind": found["kind"], "domains": domains, "note": note}
