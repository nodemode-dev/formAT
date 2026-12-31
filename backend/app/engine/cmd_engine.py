from concurrent.futures import ThreadPoolExecutor

from app import providers
from app.engine import antigravity_chat, claude_code, claude_code_sandbox, codex_chat, live_models
from app.engine.cmd_settings import ENGINES, current
from app.engine.commands import command


def _claude(fresh: bool) -> dict:
    row = {"signedIn": None, "error": None, "models": 0}
    try:
        row["models"] = len(live_models.claude_code(fresh))
    except providers.ProviderError as exc:
        row["error"] = str(exc)
    return row


def _agent(engine: str, fresh: bool) -> dict:
    told = live_models.agent(engine, fresh)
    return {"signedIn": told["signedIn"], "error": told["error"], "models": len(told["items"])}


@command("engine.status", "Who answers chats", {"fresh": {"type": "boolean", "description": "Ask each program again now instead of using the answer of the last 10 minutes"}}, mutates=False,
         description="The agent programs that can answer chats: Claude Code, Codex and Antigravity. For each: installed, version, install (the command that installs it), said (the sentence to show when it is missing or broken), signedIn (true, false, or null when the program does not say), how many models it offers, error, and sandbox (what its commands can reach). chatEngine is the choice in settings, and route who answers now: api, claude-code, codex or antigravity, or null when nobody can.")
def status(fresh: bool = False) -> dict:
    settings = current()
    programs = {"claude-code": claude_code.info(fresh)} | {kind: claude_code._answer(kind, fresh) for kind in ENGINES}
    asks = {"claude-code": lambda: _claude(fresh)} | {kind: (lambda k=kind: _agent(k, fresh)) for kind in ENGINES}
    boxes = {"claude-code": claude_code_sandbox.status(settings), "codex": codex_chat.sandbox_note(settings), "antigravity": antigravity_chat.sandbox_note(settings)}
    with ThreadPoolExecutor(max_workers=3) as pool:
        waiting = {kind: pool.submit(ask) for kind, ask in asks.items() if programs[kind]["installed"]}
        told = {kind: job.result() for kind, job in waiting.items()}
    titles = {"claude-code": "Claude Code", **ENGINES}
    rows = [{"id": kind, "title": titles[kind], **{k: programs[kind].get(k) for k in ("installed", "version", "said", "install")},
             **told.get(kind, {"signedIn": None, "error": None, "models": 0}), "sandbox": boxes[kind]} for kind in titles]
    try:
        now = claude_code.route(settings)
    except providers.ProviderError:
        now = None
    return {"chatEngine": settings.get("chatEngine", "auto"), "route": now, "engines": rows}
