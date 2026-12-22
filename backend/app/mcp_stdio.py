import json
import os
import sys
from pathlib import Path

import anyio
import httpx

from app import mcp_server
from app.core import config, instance, window_key

GENERIC_HEADER = "x-format-run-command"
OPEN_LIMIT = 60
HOW = {"start": "start Format with ./format", "open": None}
_catalogue: list[dict] | None = None


class EngineError(Exception):
    pass


class NotRunning(EngineError):
    pass


def data_folder() -> Path:
    return Path(os.environ.get("FORMAT_DATA_DIR") or config.BACKEND_DIR / "data")


def base() -> str:
    port = instance.running_port(data_folder()) or os.environ.get("FORMAT_PORT", "8490")
    return os.environ.get("FORMAT_ENGINE_URL") or f"http://127.0.0.1:{port}"


async def _request(method: str, path: str, body: dict | None = None, client: str = "", generic: bool = False) -> dict:
    where = base()
    headers = {"content-type": "application/json", "x-format-agent": client or "an outside agent",
               window_key.AGENT_HEADER: window_key.read_agent_key(data_folder())} | ({GENERIC_HEADER: "1"} if generic else {})
    try:
        async with httpx.AsyncClient(timeout=600) as http:
            r = await http.request(method, where + path, content=json.dumps(body) if body is not None else None, headers=headers)
    except httpx.ConnectError as exc:
        raise NotRunning(f"Format's engine is not answering at {where} ({type(exc).__name__}); {HOW['start']}, then try again.") from None
    except httpx.HTTPError as exc:
        raise EngineError(f"Format's engine is not answering at {where} ({type(exc).__name__}); {HOW['start']}, then try again.") from None
    try:
        return r.json()
    except ValueError:
        raise EngineError(f"Format's engine answered {r.status_code} without JSON") from None


async def _bring_up() -> bool:
    opener, HOW["open"] = HOW["open"], None
    if opener is None or os.environ.get("FORMAI_MCP_NO_OPEN") == "1" or not opener():
        return False
    with anyio.move_on_after(OPEN_LIMIT):
        while True:
            try:
                await _request("GET", "/api/health")
                return True
            except EngineError:
                await anyio.sleep(0.5)
    return False


async def call(cid: str, params: dict, client: str, generic: bool = False):
    try:
        out = await _request("POST", f"/api/commands/{cid}", params or {}, client, generic)
    except NotRunning:
        if not await _bring_up():
            raise
        out = await _request("POST", f"/api/commands/{cid}", params or {}, client, generic)
    if not out.get("ok"):
        raise EngineError(out.get("error") or out.get("detail") or f"{cid} failed")
    return out.get("result")


async def catalogue() -> list[dict]:
    global _catalogue
    if _catalogue is None:
        try:
            _catalogue = (await _request("GET", "/api/commands"))["commands"]
        except (EngineError, KeyError):
            from app import routers
            from app.engine import commands
            return commands.catalogue() if routers.COMMAND_MODULES else []
    return _catalogue


async def main() -> None:
    from mcp.server.stdio import stdio_server
    server = mcp_server.build(call, catalogue)
    async with stdio_server() as (read, write):
        await server.run(read, write, server.create_initialization_options())


def run(start: str = "", open_app=None) -> int:
    HOW["start"], HOW["open"] = start or HOW["start"], open_app
    try:
        anyio.run(main)
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(run())
