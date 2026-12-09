import html
import threading

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse

from app.core import config, window_key

router = APIRouter(prefix="/api", tags=["system"])
PAGE = "<!doctype html><meta charset=utf-8><title>FormAT</title><body style=\"font:15px system-ui;background:#141414;color:#eee;display:grid;place-content:center;height:90vh;text-align:center\"><p>{}</p>"


@router.get("/health")
def health() -> dict:
    return {"ok": True, "name": config.APP_NAME, "version": config.VERSION}


NOTICES_CAP = 16 * 1024 * 1024


@router.get("/notices", response_class=PlainTextResponse)
def notices() -> str:
    try:
        with open(config.notices_path(), "r", encoding="utf-8") as handle:
            text = handle.read(NOTICES_CAP + 1)
    except OSError:
        raise HTTPException(404, "The third-party notices are not in this build") from None
    if len(text) > NOTICES_CAP:
        raise HTTPException(500, "The third-party notices file is larger than expected")
    return text


@router.post("/window/key")
async def claim_window_key(request: Request) -> dict:
    if not window_key.claim_open() or window_key.paired(request.scope):
        raise HTTPException(404, "Not Found")
    try:
        body = await request.json()
    except ValueError:
        body = {}
    if request.headers.get("x-format-agent") or not window_key.claim_code_ok(body.get("code") if isinstance(body, dict) else None):
        raise HTTPException(403, "Open FormAT's window from the link its launcher printed in your terminal")
    key = window_key.claim()
    if key is None:
        raise HTTPException(409, "Another window already holds this engine's window key; use that window, or restart FormAT")
    return {"key": key}


@router.post("/window/ticket")
def window_ticket(request: Request) -> dict:
    if not window_key.is_window(request.scope):
        raise HTTPException(403, window_key.REFUSED)
    return {"ticket": window_key.ticket()}


@router.get("/connectors/oauth/callback", response_class=HTMLResponse)
def oauth_callback(state: str = "", code: str = "", error: str = "", error_description: str = "") -> HTMLResponse:
    from app.engine import connectors, oauth
    if error or not code:
        return HTMLResponse(PAGE.format(html.escape(f"Sign-in did not finish: {error_description or error or 'no code came back'}. Go back to FormAT and try again.")), status_code=400)
    try:
        cid = oauth.finish(state, code)
    except oauth.OAuthError as exc:
        return HTMLResponse(PAGE.format(html.escape(f"Sign-in did not finish: {exc}.")), status_code=400)
    connectors.MANAGER.drop(cid)
    threading.Thread(target=connectors.connect, args=(cid,), name="oauth-connect", daemon=True).start()
    return HTMLResponse(PAGE.format("Signed in. You can close this tab and go back to FormAT."))
