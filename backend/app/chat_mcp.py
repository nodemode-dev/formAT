import secrets
import threading
from contextlib import asynccontextmanager

import anyio
import mcp_types as types
from mcp.server import Server

from app.core import config

HEADER = "x-format-run-key"
PATH = "/mcp/chat"
SERVER = "format"
NAMES = ("publish_artifact", "write_document", "search_chats", "cite_search", "cite_item", "cite_format", "cite_add", "cite_collect")
RUNS: dict[str, dict] = {}
_lock = threading.Lock()
_app = None
_server = None


def open_run(conversation_id: str, message_id: str, search: bool = False) -> str:
    key = secrets.token_urlsafe(32)
    with _lock:
        RUNS[key] = {"conversationId": conversation_id, "messageId": message_id, "search": search}
    return key


def close_run(key: str | None) -> None:
    if key:
        with _lock:
            RUNS.pop(key, None)


def run_of(key) -> dict | None:
    if not isinstance(key, str) or not key:
        return None
    with _lock:
        for known, run in RUNS.items():
            if secrets.compare_digest(known.encode(), key.encode()):
                return dict(run)
    return None


def valid(key) -> bool:
    return run_of(key) is not None


def tool_names() -> list[str]:
    return [f"mcp__{SERVER}__{n}" for n in NAMES]


def config_entry(port: int, key: str) -> dict:
    return {"type": "http", "url": f"http://127.0.0.1:{port}{PATH}", "headers": {HEADER: key}}


def _definitions(search: bool = True) -> list[dict]:
    from app.engine import formcite, tools
    return [d for d in tools.DEFINITIONS if d["name"] in NAMES] + ([tools.SEARCH_CHATS] if search else []) + formcite.definitions()


def _header(ctx) -> str | None:
    headers = getattr(ctx, "headers", None)
    if headers is None:
        headers = getattr(getattr(ctx, "request", None), "headers", None)
    return headers.get(HEADER) if headers is not None else None


def _text(text: str, is_error: bool) -> types.CallToolResult:
    return types.CallToolResult(content=[types.TextContent(type="text", text=text)], is_error=is_error)


def build() -> Server:
    async def list_tools(ctx, params) -> types.ListToolsResult:
        run = run_of(_header(ctx)) or {}
        return types.ListToolsResult(tools=[
            types.Tool(name=d["name"], title=d["name"].replace("_", " ").capitalize(), description=d["description"], input_schema=d["input_schema"],
                       annotations=types.ToolAnnotations(title=d["name"], read_only_hint=False, destructive_hint=False, idempotent_hint=False, open_world_hint=False))
            for d in _definitions(bool(run.get("search")))])

    async def call_tool(ctx, params: types.CallToolRequestParams) -> types.CallToolResult:
        run = run_of(_header(ctx))
        if run is None:
            return _text("This chat's reply has ended; FormAT takes artifacts only while it is answering.", True)
        if params.name not in NAMES or (params.name == "search_chats" and not run.get("search")):
            return _text(f"FormAT has no chat tool {params.name} in this chat; it has {', '.join(d['name'] for d in _definitions(bool(run.get('search'))))}.", True)
        from app.engine import tools

        def work() -> tuple[str, bool]:
            return tools.run(params.name, dict(params.arguments or {}), run["conversationId"], lambda _t: None, threading.Event(), run["messageId"])

        text, is_error = await anyio.to_thread.run_sync(work)
        return _text(text, is_error)

    return Server(SERVER, version=config.VERSION, title="FormAT chat tools",
                  description="Artifacts for the chat that is answering: pages, documents, spreadsheets and decks that open beside it",
                  instructions="Use publish_artifact for a page or small tool and write_document for a document, spreadsheet or deck; each shows as a card in your reply and opens beside the chat.",
                  on_list_tools=list_tools, on_call_tool=call_tool)


def app():
    global _app, _server
    if _app is None:
        _server = build()
        _app = _server.streamable_http_app(streamable_http_path="/", host="127.0.0.1")
    return _app


class Endpoint:
    async def __call__(self, scope, receive, send) -> None:
        await app()({**scope, "path": "/", "raw_path": b"/", "root_path": ""}, receive, send)


@asynccontextmanager
async def running():
    app()
    async with _server.session_manager.run():
        yield
