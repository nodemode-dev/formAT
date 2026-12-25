import base64
import logging
import os
import shutil
from pathlib import Path

from app.engine import uploads
from app.providers.base import ProviderError

log = logging.getLogger("format.harness")
FILES_API_MIN = 1_000_000
TEXT_LIMIT = 200_000
ZIP_TEXT_LIMIT = 400_000
ZIP_FILE_LIMIT = 60_000
SKIP_DIRS = {".git", "node_modules", "__pycache__", "venv", ".venv", "dist", "build", "target"}


def _read_text(path: Path, limit: int) -> tuple[str, bool]:
    raw = path.read_bytes()[: limit + 1]
    text = raw.decode("utf-8", errors="replace")
    return text[:limit], len(raw) > limit


def _fence(name: str, text: str) -> str:
    ticks = "````" if "```" in text else "```"
    return f"{ticks}{name}\n{text}\n{ticks}"


def _in_chat_folder(meta: dict, chat_folder: str | None, tree: Path | None = None) -> str | None:
    if not chat_folder or not Path(chat_folder).is_dir():
        return None
    base = Path(chat_folder).resolve()
    rel = Path(uploads.COPIES) / meta["id"] / ("unzipped" if tree else meta["name"])
    target = base / rel
    try:
        # A chat's tools can plant a link here; never write through one.
        if target.resolve() != target:
            return None
        if not (target.is_dir() if tree else target.is_file()):
            part = Path(meta["path"]).with_name(f"copying-{base.name}")
            try:
                if tree:
                    shutil.rmtree(part, ignore_errors=True)
                    shutil.copytree(tree, part)
                else:
                    shutil.copyfile(meta["path"], part)
                for folder in (target.parent.parent, target.parent):
                    folder.mkdir(exist_ok=True)
                os.replace(part, target)
            finally:
                if tree:
                    shutil.rmtree(part, ignore_errors=True)
                else:
                    part.unlink(missing_ok=True)
    except OSError as exc:
        log.warning("could not put %s in the chat folder: %s", meta["name"], exc)
        return None
    return rel.as_posix()


def comment_blocks(comments: list | None) -> list[dict]:
    if not comments:
        return []
    parts = ["The person left comments on files in this chat's folder or on artifacts beside it. Each names what it is on, quotes the passage it is about, and gives the comment:"]
    for c in comments:
        quote = "\n".join(f"> {line}" for line in (c.get("quote") or "").splitlines()) or "> (the whole file)"
        path = str(c.get("path") or "")
        if path.startswith("artifact:"):
            aid, _, section = path[len("artifact:"):].partition("#")
            where = f"the artifact {aid}, section \"{section}\" (revise it with write_document, artifact_id {aid} and that section)" if section else f"the artifact {aid}"
        else:
            where = path
        parts.append(f"On {where}:\n{quote}\nComment: {c.get('note')}")
    return [{"type": "text", "text": "\n\n".join(parts)}]


def _zip_blocks(meta: dict, chat_folder: str | None = None) -> list[dict]:
    dest = meta.get("unzipped")
    if not dest:
        return [{"type": "text", "text": f"[Attached zip {meta['name']} could not be opened: {meta.get('error', 'unknown error')}]"}]
    root = Path(dest)
    files = sorted(p for p in root.rglob("*") if p.is_file() and not (set(p.relative_to(root).parts) & SKIP_DIRS))
    tree = "\n".join(str(p.relative_to(root)) for p in files[:1500])
    rel = _in_chat_folder(meta, chat_folder, root)
    where = f"unpacked in this chat's folder at {rel}" if rel else "unpacked, but not available to your tools"
    parts = [f"Attached zip {meta['name']}: {meta.get('entries', len(files))} files, {where}.\n\nFile list:\n{tree}"]
    budget = ZIP_TEXT_LIMIT
    for p in files:
        if budget <= 0:
            parts.append(f"[More files are in {rel}; the inline budget is used up.]" if rel else "[The other files are not shown; the inline budget is used up.]")
            break
        if uploads.kind_of(p.name, "") != "text":
            continue
        text, cut = _read_text(p, min(ZIP_FILE_LIMIT, budget))
        budget -= len(text)
        parts.append(_fence(str(p.relative_to(root)), text) + ("\n[truncated]" if cut else ""))
    return [{"type": "text", "text": "\n\n".join(parts)}]


def remote_id(meta: dict, provider) -> str | None:
    if provider is None or meta.get("size", 0) < FILES_API_MIN:
        return None
    tag = provider.key_tag()
    if not tag:
        return None
    known = meta.get("remote") or {}
    if known.get("provider") == provider.name and known.get("key") == tag and known.get("id"):
        return known["id"]
    try:
        rid = provider.upload_file(meta["path"], meta["name"], meta["mime"] if meta["kind"] == "image" else "application/pdf")
    except ProviderError as exc:
        log.warning("Files API upload of %s failed, sending inline: %s", meta["name"], exc)
        return None
    uploads.remember_remote(meta["id"], {"provider": provider.name, "key": tag, "id": rid})
    return rid


def blocks_for(file_id: str, model: dict, accepts, provider=None, chat_folder: str | None = None) -> list[dict]:
    meta = uploads.get(file_id)
    if meta is None:
        return [{"type": "text", "text": f"[Attachment {file_id} is no longer available]"}]
    path, kind, name = Path(meta["path"]), meta["kind"], meta["name"]
    if kind == "image" and accepts(model, "image"):
        rid = remote_id(meta, provider)
        if rid:
            return [{"type": "image", "source": {"type": "file", "file_id": rid}}]
        data = base64.standard_b64encode(path.read_bytes()).decode()
        return [{"type": "image", "source": {"type": "base64", "media_type": meta["mime"], "data": data}}]
    if kind == "pdf" and accepts(model, "pdf"):
        rid = remote_id(meta, provider)
        if rid:
            return [{"type": "document", "source": {"type": "file", "file_id": rid}, "title": name}]
        data = base64.standard_b64encode(path.read_bytes()).decode()
        return [{"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": data}, "title": name}]
    if kind == "text":
        text, cut = _read_text(path, TEXT_LIMIT)
        return [{"type": "text", "text": f"Attached file {name}:\n\n" + _fence(name, text) + ("\n[truncated]" if cut else "")}]
    if kind == "zip":
        return _zip_blocks(meta, chat_folder)
    rel = _in_chat_folder(meta, chat_folder)
    where = f"saved in this chat's folder at {rel}. Its contents are not sent inline." if rel else "not sent inline and not available to your tools."
    return [{"type": "text", "text": f"[Attached {kind} file {name} ({meta['size']} bytes), {where}]"}]
