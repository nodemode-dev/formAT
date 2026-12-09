from fastapi import APIRouter, HTTPException, Request

from app.core import window_key
from app.engine import agents
from app.engine.commands import CommandError

router = APIRouter(prefix="/api/agents", tags=["agents"])


def _own(request: Request) -> None:
    if request.headers.get("x-format-agent") or not window_key.own_window(request.scope):
        raise HTTPException(403, agents.WINDOW_ONLY)


@router.get("/consent")
async def waiting(request: Request) -> dict:
    _own(request)
    return {"requests": agents.pending()}


@router.post("/consent/{rid}")
async def reply(rid: str, request: Request) -> dict:
    _own(request)
    try:
        body = await request.json()
    except ValueError:
        body = {}
    given = body.get("answer") if isinstance(body, dict) else None
    try:
        return agents.answer(rid, str(given or ""))
    except CommandError as exc:
        raise HTTPException(exc.status, str(exc)) from None
