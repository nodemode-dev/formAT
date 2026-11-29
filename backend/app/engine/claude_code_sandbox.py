import json
import logging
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
log = logging.getLogger(__name__)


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


def path_rule(tool: str, path: Path | str, windows: bool, tree: bool = True) -> str:
    tail = "/**" if tree else ""
    if windows:
        p = PureWindowsPath(str(path))
        drive = p.drive.rstrip(":").lower()
        rest = "/".join(p.parts[1:])
        return f"{tool}(//{drive}/{rest}{tail})" if len(drive) == 1 else f"{tool}({p.as_posix()}{tail})"
    return f"{tool}(/{PurePosixPath(str(path)).as_posix()}{tail})"


def edit_rule(path: Path | str, windows: bool) -> str:
    return path_rule("Edit", path, windows)


def hidden_paths() -> list[Path]:
    home = Path.home()
    key = config.BACKEND_DIR / ".env"
    found = [home] if home.is_dir() else []
    found += [config.data_dir().resolve(), (key if key.is_file() else config.BACKEND_DIR).resolve()]
    return list(dict.fromkeys(found))


def _covers(parent: Path, child: Path) -> bool:
    return child == parent or child.is_relative_to(parent)


def _denied_within(root: Path, kept: list[Path]) -> list[tuple[Path, bool]]:
    if any(_covers(k, root) for k in kept):
        return []
    if not any(_covers(root, k) for k in kept):
        return [(root, root.is_dir() or not root.exists())]
    try:
        entries = sorted(root.iterdir())
    except OSError:
        log.warning("Claude Code launch: cannot list %s to hide its contents", root)
        return []
    return [d for e in entries for d in _denied_within(e, kept)]


def hidden_rules(hidden: list[Path], kept: list[Path], windows: bool) -> list[str]:
    keep = [k.resolve() for k in kept]
    found = dict.fromkeys(d for h in hidden for d in _denied_within(h.resolve(), keep))
    return [path_rule(tool, p, windows, tree) for p, tree in found for tool in ("Read", "Edit")]


def settings_for(workspace: Path, domains: list[str], read_only: list[Path], found: dict, hidden: list[Path] | None = None, windows: bool | None = None) -> dict:
    win = sys.platform in ("win32", "cygwin") if windows is None else windows
    kept = [workspace, *read_only]
    inside = [p for p in kept if any(_covers(h.resolve(), p.resolve()) for h in hidden or [])]
    out: dict = {"permissions": {"disableBypassPermissionsMode": "disable",
                                 "deny": [edit_rule(p, win) for p in read_only] + hidden_rules(hidden or [], kept, win),
                                 "allow": [path_rule("Read", p.resolve(), win) for p in inside]}}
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
