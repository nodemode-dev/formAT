import tempfile
import zipfile
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse

from app.engine import artifacts, store, tools, uploads, voice
from app.engine.cmd_settings import current

router = APIRouter(prefix="/api", tags=["files"])
MAX_UPLOAD = 512 * 1024 * 1024


@router.post("/uploads")
async def upload(file: UploadFile = File(...)) -> JSONResponse:
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        return JSONResponse({"ok": False, "error": "File is larger than 512 MB"}, status_code=413)
    meta = uploads.save(file.filename or "file", data, file.content_type)
    return JSONResponse({"ok": True, "file": uploads.public(meta)})


@router.get("/uploads/{fid}")
def upload_file(fid: str, download: bool = False) -> FileResponse:
    meta = uploads.get(fid) if fid.isalnum() else None
    path = Path(meta["path"]) if meta else None
    if not path or not path.is_file():
        raise HTTPException(404, "No such upload")
    headers = {"x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "private, max-age=31536000, immutable"}
    if meta["kind"] != "pdf":
        headers["content-security-policy"] = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'"
    return FileResponse(path, media_type=meta["mime"], filename=meta["name"], content_disposition_type="attachment" if download else "inline", headers=headers)


def _chat_or_404(cid: str) -> None:
    if store.row("SELECT id FROM conversations WHERE id = ?", (cid,)) is None:
        raise HTTPException(404, "No such chat")


@router.get("/chats/{cid}/files/{rel:path}")
def chat_file(cid: str, rel: str, inline: bool = False) -> FileResponse:
    _chat_or_404(cid)
    try:
        path = tools.output_path(cid, rel)
    except tools.ToolError:
        raise HTTPException(403, "Outside the chat's folder") from None
    if not path.is_file():
        raise HTTPException(404, "No such file")
    headers = {"x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-cache"}
    if path.suffix.lower() != ".pdf":
        headers["content-security-policy"] = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'"
    return FileResponse(path, filename=path.name, content_disposition_type="inline" if inline else "attachment", headers=headers)


@router.get("/chats/{cid}/outputs.zip")
def outputs_zip(cid: str) -> StreamingResponse:
    _chat_or_404(cid)
    buf = tempfile.SpooledTemporaryFile(max_size=32 * 1024 * 1024)
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for o in tools.outputs_of(cid):
            try:
                path = tools.output_path(cid, o["path"])
            except tools.ToolError:
                continue
            if path.is_file():
                zf.write(path, o["path"])
    buf.seek(0)
    name = tools.outputs_zip_name(cid)
    plain = "".join(ch for ch in name if ch.isascii() and ch not in '"\\').strip()
    if plain.startswith("- "):
        plain = "outputs.zip"
    return StreamingResponse(buf, media_type="application/zip", headers={"content-disposition": f"attachment; filename=\"{plain}\"; filename*=UTF-8''{quote(name)}"})


CDN = "https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com"


def artifact_csp(network: bool) -> str:
    net = " https:" if network else ""
    return "; ".join([
        "default-src 'none'",
        f"script-src 'unsafe-inline' {CDN}",
        f"style-src 'unsafe-inline' https://fonts.googleapis.com {CDN}",
        f"font-src data: https://fonts.gstatic.com {CDN}",
        f"img-src data: blob:{net}",
        f"media-src data: blob:{net}",
        f"connect-src {'https:' if network else chr(39) + 'none' + chr(39)}",
        "form-action 'none'",
        "base-uri 'none'",
        "frame-ancestors 'self'",
        "sandbox allow-scripts allow-popups allow-modals allow-downloads",
    ])


@router.get("/artifacts/{aid}/v/{number}")
def artifact_page(aid: str, number: int, download: bool = False, app: bool = False) -> Response:
    if app:
        return artifact_app(aid)
    v = artifacts.version(aid, number)
    a = artifacts.get(aid)
    if v is None or a is None:
        raise HTTPException(404, "No such artifact version")
    headers = {"content-security-policy": artifact_csp(bool(current().get("artifactNetwork", False))),
               "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store"}
    if download:
        safe = "".join(ch if ch.isalnum() or ch in "-_ " else "_" for ch in a["title"]).strip() or "artifact"
        headers["content-disposition"] = f'attachment; filename="{safe}-v{number}.html"'
    if a["kind"] != "html":
        from app.engine import documents
        return Response(documents.standalone_html(a["kind"], v["content"], a["title"]), media_type="text/html; charset=utf-8", headers=headers)
    return Response(v["content"] if download else artifacts.with_bridge(v["content"]), media_type="text/html; charset=utf-8", headers=headers)


APP_HOST = """<!doctype html><html><head><meta charset="utf-8"><title>{title}</title><style>
html,body{{margin:0;height:100%;background:#111214;color:#e9e9ee;font:14px system-ui,sans-serif}}iframe{{border:0;width:100%;height:100%;display:block;background:#fff}}
#ask{{position:fixed;inset:auto 16px 16px auto;max-width:360px;background:#1b1c20;border:1px solid #2a2b31;border-radius:10px;padding:14px;box-shadow:0 8px 30px #0008}}#ask[hidden]{{display:none}}
#ask p{{margin:0 0 10px}}#ask button{{font:inherit;color:inherit;background:transparent;border:1px solid #2a2b31;border-radius:6px;padding:5px 10px;margin-right:6px;cursor:pointer}}#ask .ok{{background:#e6c34a;color:#111;border-color:#e6c34a}}
</style></head><body><iframe id="f" sandbox="allow-scripts allow-popups allow-modals allow-downloads allow-forms" src="/api/artifacts/{aid}/v/{number}"></iframe>
<div id="ask" hidden><p></p><button class="ok">Allow</button><button class="no">Not now</button></div>
<script>
document.addEventListener('contextmenu',e=>e.preventDefault());
const key=window.__FORMAT_WINDOW_KEY||'';delete window.__FORMAT_WINDOW_KEY;const id={aid_json};const f=document.getElementById('f');
async function run(cmd,params){{const r=await fetch('/api/commands/'+cmd,{{method:'POST',headers:{{'Content-Type':'application/json','X-Format-Window-Key':key}},body:JSON.stringify(params)}});const b=await r.json().catch(()=>({{}}));if(!r.ok||!b.ok){{const e=new Error(b.error||('engine answered '+r.status));e.data=b.data;throw e}}return b.result}}
function ask(text){{return new Promise(res=>{{const a=document.getElementById('ask');a.querySelector('p').textContent=text;a.hidden=false;a.querySelector('.ok').onclick=()=>{{a.hidden=true;res(true)}};a.querySelector('.no').onclick=()=>{{a.hidden=true;res(false)}}}})}}
window.addEventListener('message',e=>{{const d=e.data;if(e.source!==f.contentWindow||!d||typeof d.formatStorage!=='number')return;
 const reply=b=>f.contentWindow.postMessage(Object.assign({{formatStorageReply:d.formatStorage}},b),'*');
 if(d.op==='tool'){{const tool=String(d.key||'');const call=()=>run('artifact.callTool',{{id,tool,args:d.value||{{}}}});
  call().catch(async err=>{{if(!(err.data&&err.data.needsAllow))throw err;if(!await ask('Let this page use '+tool+'? It can call it again whenever it runs, until you delete the artifact.'))throw new Error('The person did not allow this tool');await run('artifact.allowTool',{{id,tool,on:true}});return call()}}).then(result=>reply({{result}})).catch(err=>reply({{error:String(err.message||err)}}));return}}
 run('artifact.storage',{{id,op:d.op,key:d.key,value:d.value}}).then(result=>reply({{result}})).catch(err=>reply({{error:String(err.message||err)}}))}});
</script></body></html>"""


def artifact_app(aid: str) -> Response:
    import html as _html
    import json as _json
    a = artifacts.get(aid)
    latest = artifacts.version(aid)
    if a is None or latest is None:
        raise HTTPException(404, "No such artifact")
    number = latest["version"]
    page = APP_HOST.format(title=_html.escape(a["title"]), aid=aid, number=int(number), aid_json=_json.dumps(aid))
    csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"
    return Response(page, media_type="text/html; charset=utf-8", headers={"content-security-policy": csp, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store"})


@router.get("/artifacts/{aid}/v/{number}/source")
def artifact_source(aid: str, number: int) -> Response:
    v = artifacts.version(aid, number)
    if v is None:
        raise HTTPException(404, "No such artifact version")
    return Response(v["content"], media_type="text/plain; charset=utf-8", headers={"cache-control": "no-store", "x-content-type-options": "nosniff"})


@router.get("/artifacts/{aid}/v/{number}/export/{fmt}")
def artifact_export(aid: str, number: int, fmt: str) -> Response:
    from app.engine import documents
    from app.engine.commands import CommandError
    v = artifacts.version(aid, number)
    a = artifacts.get(aid)
    if v is None or a is None:
        raise HTTPException(404, "No such artifact version")
    try:
        data = documents.render_export(a["kind"], v["content"], fmt, a["title"])
    except CommandError as exc:
        raise HTTPException(400, str(exc)) from None
    name = documents.filename(a["title"], number, fmt)
    return Response(data, media_type=documents.MIME.get(fmt, "application/octet-stream"),
                    headers={"content-disposition": f'attachment; filename="{name}"', "cache-control": "no-store", "x-content-type-options": "nosniff"})


@router.get("/native/snapshots/{name}")
def native_snapshot(name: str) -> FileResponse:
    from app.engine import native
    path = native.snapshots_dir() / name
    if not native.NAME.match(name) or not path.is_file():
        raise HTTPException(404, "No such snapshot")
    return FileResponse(path, media_type="image/png")


@router.get("/voice")
def voice_status() -> dict:
    return {"engines": voice.engines()}


@router.post("/voice/transcribe")
async def transcribe(audio: UploadFile = File(...), language: str | None = Form(default=None), engine: str | None = Form(default=None)) -> JSONResponse:
    from starlette.concurrency import run_in_threadpool
    data = await audio.read()
    try:
        result = await run_in_threadpool(voice.transcribe, data, audio.filename or "speech.webm", audio.content_type or "audio/webm", language, engine)
    except voice.VoiceError as exc:
        return JSONResponse({"ok": False, "error": str(exc)}, status_code=503)
    return JSONResponse({"ok": True, **result})
