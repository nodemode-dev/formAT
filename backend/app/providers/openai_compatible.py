import json
import threading
import time
from typing import Iterator

import httpx

from app.core import secrets
from app.providers import providers as setting
from app.providers.base import Provider, ProviderError, StreamEvent

STOP = {"tool_calls": "tool_use", "function_call": "tool_use", "length": "max_tokens", "stop": "end_turn", "content_filter": "refusal"}


def _text_of(content) -> str:
    if isinstance(content, str):
        return content
    out = []
    for b in content or []:
        if isinstance(b, dict) and b.get("type") == "text":
            out.append(b.get("text") or "")
    return "\n".join(out)


def _user_parts(blocks: list) -> list:
    parts = []
    for b in blocks:
        t = b.get("type")
        if t == "text":
            parts.append({"type": "text", "text": b.get("text") or ""})
        elif t == "image" and (b.get("source") or {}).get("type") == "base64":
            src = b["source"]
            parts.append({"type": "image_url", "image_url": {"url": f"data:{src.get('media_type')};base64,{src.get('data')}"}})
        elif t == "document":
            src = b.get("source") or {}
            if src.get("type") == "text":
                parts.append({"type": "text", "text": src.get("data") or ""})
            else:
                parts.append({"type": "text", "text": f"[a {src.get('media_type') or 'document'} attachment this model cannot read]"})
    return parts


def to_openai(request: dict, model: str) -> dict:
    system = request.get("system")
    messages: list[dict] = []
    text = _text_of(system) if system else ""
    if text:
        messages.append({"role": "system", "content": text})
    for m in request.get("messages") or []:
        content = m.get("content")
        if isinstance(content, str):
            messages.append({"role": m["role"], "content": content})
            continue
        if m["role"] == "assistant":
            said = "".join(b.get("text") or "" for b in content if b.get("type") == "text")
            calls = [{"id": b["id"], "type": "function", "function": {"name": b["name"], "arguments": json.dumps(b.get("input") or {})}}
                     for b in content if b.get("type") == "tool_use"]
            msg: dict = {"role": "assistant", "content": said or None}
            if calls:
                msg["tool_calls"] = calls
            messages.append(msg)
            continue
        results = [b for b in content if b.get("type") == "tool_result"]
        for r in results:
            messages.append({"role": "tool", "tool_call_id": r.get("tool_use_id"), "content": _text_of(r.get("content")) or ("error" if r.get("is_error") else "done")})
        parts = _user_parts([b for b in content if b.get("type") != "tool_result"])
        if parts:
            messages.append({"role": "user", "content": parts if any(p["type"] != "text" for p in parts) else "\n".join(p["text"] for p in parts)})
    out: dict = {"model": model, "messages": messages, "stream": True}
    if request.get("max_tokens"):
        out["max_tokens"] = request["max_tokens"]
    fns = [{"type": "function", "function": {"name": t["name"], "description": t.get("description") or "", "parameters": t["input_schema"]}}
           for t in request.get("tools") or [] if isinstance(t, dict) and t.get("input_schema")]
    if fns:
        out["tools"] = fns
    return out


class OpenAICompatibleProvider(Provider):
    def __init__(self, entry: dict) -> None:
        self.entry = entry
        self.name = entry["id"]
        self._models: list[dict] | None = None
        self._at = 0.0

    @property
    def base(self) -> str:
        return str(self.entry.get("base_url") or "").rstrip("/")

    def _key(self) -> str | None:
        return secrets.api_key(setting.secret_name(self.entry))

    def _headers(self) -> dict:
        key = self._key()
        return {"authorization": f"Bearer {key}"} if key else {}

    def configured(self) -> bool:
        return bool(self.base) and (not setting.needs_key(self.entry) or bool(self._key()))

    def list_models(self, fresh: bool = False) -> list[dict]:
        if self._models is not None and not fresh and time.time() - self._at < 60:
            return self._models
        names = [str(n) for n in self.entry.get("models") or [] if str(n).strip()]
        if not names:
            try:
                r = httpx.get(f"{self.base}/models", headers=self._headers(), timeout=4)
                r.raise_for_status()
                names = sorted({str(m.get("id")).removeprefix("models/") for m in (r.json().get("data") or []) if isinstance(m, dict) and m.get("id")})
            except (httpx.HTTPError, ValueError) as exc:
                self._models, self._at = [], time.time()
                raise ProviderError(f"{self.entry.get('name') or self.name} did not list its models ({exc})") from None
        self._models = [{"id": f"{self.name}/{n}", "display_name": n, "provider": self.name, "tools": self.entry.get("tools", True)} for n in names]
        self._at = time.time()
        return self._models

    def stream(self, request: dict, cancel: threading.Event) -> Iterator[StreamEvent]:
        model = str(request.get("model") or "")
        model = model.split("/", 1)[1] if model.startswith(self.name + "/") else model
        body = to_openai(request, model)
        yield StreamEvent("start", data={"id": "", "model": model, "usage": {}})
        text_open = False
        calls: dict[int, dict] = {}
        finish = None
        usage: dict = {}
        try:
            with httpx.stream("POST", f"{self.base}/chat/completions", headers=self._headers() | {"content-type": "application/json"},
                              json=body | {"stream_options": {"include_usage": True}}, timeout=httpx.Timeout(600, connect=10)) as res:
                if res.status_code >= 400:
                    raise ProviderError(f"{self.entry.get('name') or self.name} answered {res.status_code}: {res.read().decode(errors='replace')[:300]}", res.status_code)
                for line in res.iter_lines():
                    if cancel.is_set():
                        yield StreamEvent("stopped")
                        return
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data)
                    except ValueError:
                        continue
                    if chunk.get("usage"):
                        u = chunk["usage"]
                        usage = {"input_tokens": u.get("prompt_tokens") or 0, "output_tokens": u.get("completion_tokens") or 0}
                    for choice in chunk.get("choices") or []:
                        delta = choice.get("delta") or {}
                        if delta.get("content"):
                            if not text_open:
                                text_open = True
                                yield StreamEvent("block_start", index=0, block={"type": "text", "text": ""})
                            yield StreamEvent("text", index=0, text=delta["content"])
                        for tc in delta.get("tool_calls") or []:
                            n = int(tc.get("index") or 0)
                            fn = tc.get("function") or {}
                            if n not in calls:
                                idx = 1 + len(calls)
                                calls[n] = {"index": idx, "id": tc.get("id") or f"call_{idx}"}
                                yield StreamEvent("block_start", index=idx, block={"type": "tool_use", "id": calls[n]["id"], "name": fn.get("name") or "", "input": {}})
                            if fn.get("arguments"):
                                yield StreamEvent("input_json", index=calls[n]["index"], text=fn["arguments"])
                        if choice.get("finish_reason"):
                            finish = choice["finish_reason"]
        except httpx.HTTPError as exc:
            raise ProviderError(f"{self.entry.get('name') or self.name} could not be reached at {self.base} ({exc})") from None
        if text_open:
            yield StreamEvent("block_stop", index=0)
        else:
            yield StreamEvent("block_start", index=0, block={"type": "text", "text": ""})
            yield StreamEvent("block_stop", index=0)
        for c in calls.values():
            yield StreamEvent("block_stop", index=c["index"])
        yield StreamEvent("message_delta", data={"stop_reason": "tool_use" if calls else STOP.get(finish or "stop", "end_turn"), "usage": usage})
        yield StreamEvent("stop")

    def test(self) -> dict:
        models = self.list_models(fresh=True)
        return {"ok": True, "models": len(models)}
