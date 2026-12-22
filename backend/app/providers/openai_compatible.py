import json
import threading
import time
from typing import Iterator

import httpx

from app.core import secrets
from app.providers import providers as setting
from app.providers.base import Provider, ProviderError, StreamEvent

STOP = {"tool_calls": "tool_use", "function_call": "tool_use", "length": "max_tokens", "stop": "end_turn", "content_filter": "refusal"}
ZEN = "opencode-zen"
INFERENCE_OPENAI = "/inference/openai/v1"
RETRY_FIRST = 5.0
RETRY_MAX = 300.0
ANTHROPIC_VERSION = "2023-06-01"
MESSAGES_KEEP = ("model", "max_tokens", "system", "messages", "stop_sequences", "temperature")


def says_messages(row: dict) -> bool:
    api = row.get("api")
    if row.get("recommended_api") == "messages" or api == "messages" or (isinstance(api, (dict, list)) and "messages" in api):
        return True
    return any("anthropic" in str(row.get(k) or "").lower() for k in ("owned_by", "provider", "type", "format", "npm"))


def _client_tools(request: dict) -> list[dict]:
    return [t for t in request.get("tools") or [] if isinstance(t, dict) and t.get("input_schema")]


def to_messages(request: dict, model: str) -> dict:
    out = {k: request[k] for k in MESSAGES_KEEP if k in request} | {"model": model, "stream": True}
    out.setdefault("max_tokens", 8192)
    tools = [{k: v for k, v in t.items() if k in ("name", "description", "input_schema")} for t in _client_tools(request)]
    if tools:
        out["tools"] = tools
    return out


def to_responses(request: dict, model: str) -> dict:
    items: list[dict] = []
    for m in request.get("messages") or []:
        content = m.get("content")
        if isinstance(content, str):
            items.append({"role": m["role"], "content": content})
            continue
        if m["role"] == "assistant":
            said = "".join(b.get("text") or "" for b in content if b.get("type") == "text")
            if said:
                items.append({"role": "assistant", "content": said})
            items += [{"type": "function_call", "call_id": b["id"], "name": b["name"], "arguments": json.dumps(b.get("input") or {})}
                      for b in content if b.get("type") == "tool_use"]
            continue
        for r in content:
            if r.get("type") == "tool_result":
                items.append({"type": "function_call_output", "call_id": r.get("tool_use_id"), "output": _text_of(r.get("content")) or ("error" if r.get("is_error") else "done")})
        parts = []
        for p in _user_parts([b for b in content if b.get("type") != "tool_result"]):
            parts.append({"type": "input_image", "image_url": p["image_url"]["url"]} if p["type"] == "image_url" else {"type": "input_text", "text": p["text"]})
        if parts:
            items.append({"role": "user", "content": parts})
    out: dict = {"model": model, "input": items, "stream": True, "store": False}
    system = _text_of(request.get("system")) if request.get("system") else ""
    if system:
        out["instructions"] = system
    if request.get("max_tokens"):
        out["max_output_tokens"] = request["max_tokens"]
    fns = [{"type": "function", "name": t["name"], "description": t.get("description") or "", "parameters": t["input_schema"]} for t in _client_tools(request)]
    if fns:
        out["tools"] = fns
    return out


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
        self._messages: dict[str, bool] | None = None
        self._retry_at = 0.0
        self._failures = 0
        self._at = 0.0

    @property
    def base(self) -> str:
        return str(self.entry.get("base_url") or "").rstrip("/")

    def url(self, endpoint: str) -> str:
        if self.name == ZEN and self.base.endswith(INFERENCE_OPENAI):
            root = self.base[: -len(INFERENCE_OPENAI)]
            if endpoint == "models":
                return f"{root}/inference/v1/models"
            if endpoint == "messages":
                return f"{root}/inference/anthropic/v1/messages"
        return f"{self.base}/{endpoint}"

    def _key(self) -> str | None:
        return secrets.api_key(setting.secret_name(self.entry))

    def _headers(self) -> dict:
        key = self._key()
        return {"authorization": f"Bearer {key}"} if key else {}

    def configured(self) -> bool:
        return bool(self.base) and (not setting.needs_key(self.entry) or secrets.has(setting.secret_name(self.entry)))

    def list_models(self, fresh: bool = False) -> list[dict]:
        if self._models is not None and not fresh and time.time() - self._at < 60:
            return self._models
        names = [str(n) for n in self.entry.get("models") or [] if str(n).strip()]
        if not names:
            try:
                names = sorted(self._listed())
            except (httpx.HTTPError, ValueError) as exc:
                self._models, self._at = [], time.time()
                raise ProviderError(f"{self.entry.get('name') or self.name} did not list its models ({exc})") from None
        self._models = [{"id": f"{self.name}/{n}", "display_name": n, "provider": self.name, "tools": self.entry.get("tools", True)} for n in names]
        self._at = time.time()
        return self._models

    def _listed(self) -> dict[str, bool]:
        r = httpx.get(self.url("models"), headers=self._headers(), timeout=4)
        r.raise_for_status()
        body = r.json()
        rows = body.get("data") or body.get("models") or [] if isinstance(body, dict) else []
        self._messages = {str(m.get("id")).removeprefix("models/"): says_messages(m) for m in rows if isinstance(m, dict) and m.get("id")}
        return self._messages

    def wire(self, model: str) -> str:
        if self.name != ZEN:
            return "chat"
        if model.startswith("gpt-"):
            return "responses"
        if self._messages is None and time.time() >= self._retry_at:
            try:
                self._listed()
            except (httpx.HTTPError, ValueError):
                self._failures += 1
                self._retry_at = time.time() + min(RETRY_MAX, RETRY_FIRST * 2 ** (self._failures - 1))
        return "messages" if (self._messages or {}).get(model) else "chat"

    def stream(self, request: dict, cancel: threading.Event) -> Iterator[StreamEvent]:
        model = str(request.get("model") or "")
        model = model.split("/", 1)[1] if model.startswith(self.name + "/") else model
        how = self.wire(model)
        if how == "messages":
            yield from self._stream_messages(request, model, cancel)
            return
        if how == "responses":
            yield from self._stream_responses(request, model, cancel)
            return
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

    def _sse(self, path: str, body: dict, headers: dict, cancel: threading.Event) -> Iterator[dict]:
        label = self.entry.get("name") or self.name
        try:
            with httpx.stream("POST", self.url(path.strip("/")), headers=headers | {"content-type": "application/json"}, json=body,
                              timeout=httpx.Timeout(600, connect=10)) as res:
                if res.status_code >= 400:
                    raise ProviderError(f"{label} answered {res.status_code}: {res.read().decode(errors='replace')[:300]}", res.status_code)
                for line in res.iter_lines():
                    if cancel.is_set():
                        yield {"type": "__stopped"}
                        return
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        return
                    try:
                        chunk = json.loads(data)
                    except ValueError:
                        continue
                    if isinstance(chunk, dict):
                        yield chunk
        except httpx.HTTPError as exc:
            raise ProviderError(f"{label} could not be reached at {self.base} ({exc})") from None

    def _stream_messages(self, request: dict, model: str, cancel: threading.Event) -> Iterator[StreamEvent]:
        body = to_messages(request, model)
        key = self._key() or ""
        headers = {"x-api-key": key, "authorization": f"Bearer {key}", "anthropic-version": ANTHROPIC_VERSION} if key else {"anthropic-version": ANTHROPIC_VERSION}
        for ev in self._sse("/messages", body, headers, cancel):
            t = ev.get("type")
            if t == "__stopped":
                yield StreamEvent("stopped")
                return
            if t == "error":
                raise ProviderError(f"{self.entry.get('name') or self.name}: {(ev.get('error') or {}).get('message') or ev}")
            if t == "message_start":
                msg = ev.get("message") or {}
                yield StreamEvent("start", data={"id": msg.get("id") or "", "model": msg.get("model") or model, "usage": msg.get("usage") or {}})
            elif t == "content_block_start":
                yield StreamEvent("block_start", index=int(ev.get("index") or 0), block=ev.get("content_block") or {})
            elif t == "content_block_delta":
                d, i = ev.get("delta") or {}, int(ev.get("index") or 0)
                kind = {"text_delta": ("text", "text"), "thinking_delta": ("thinking", "thinking"), "signature_delta": ("signature", "signature"),
                        "input_json_delta": ("input_json", "partial_json")}.get(d.get("type"))
                if kind:
                    yield StreamEvent(kind[0], index=i, text=d.get(kind[1]) or "")
            elif t == "content_block_stop":
                yield StreamEvent("block_stop", index=int(ev.get("index") or 0))
            elif t == "message_delta":
                yield StreamEvent("message_delta", data={"stop_reason": (ev.get("delta") or {}).get("stop_reason"), "usage": ev.get("usage") or {}})
            elif t == "message_stop":
                yield StreamEvent("stop")
                return
        yield StreamEvent("stop")

    def _stream_responses(self, request: dict, model: str, cancel: threading.Event) -> Iterator[StreamEvent]:
        body = to_responses(request, model)
        yield StreamEvent("start", data={"id": "", "model": model, "usage": {}})
        text_open = False
        calls: dict[int, dict] = {}
        stop, usage = "end_turn", {}
        for ev in self._sse("/responses", body, self._headers(), cancel):
            t = ev.get("type")
            if t == "__stopped":
                yield StreamEvent("stopped")
                return
            if t in ("error", "response.failed"):
                said = ev.get("error") or (ev.get("response") or {}).get("error") or {}
                raise ProviderError(f"{self.entry.get('name') or self.name}: {said.get('message') if isinstance(said, dict) else said}")
            if t == "response.output_text.delta":
                if not text_open:
                    text_open = True
                    yield StreamEvent("block_start", index=0, block={"type": "text", "text": ""})
                yield StreamEvent("text", index=0, text=str(ev.get("delta") or ""))
            elif t == "response.output_item.added" and (ev.get("item") or {}).get("type") == "function_call":
                item, n = ev["item"], int(ev.get("output_index") or 0)
                idx = 1 + len(calls)
                calls[n] = {"index": idx, "id": item.get("call_id") or item.get("id") or f"call_{idx}"}
                yield StreamEvent("block_start", index=idx, block={"type": "tool_use", "id": calls[n]["id"], "name": item.get("name") or "", "input": {}})
            elif t == "response.function_call_arguments.delta" and int(ev.get("output_index") or 0) in calls:
                yield StreamEvent("input_json", index=calls[int(ev.get("output_index") or 0)]["index"], text=str(ev.get("delta") or ""))
            elif t in ("response.completed", "response.incomplete"):
                done = ev.get("response") or {}
                u = done.get("usage") or {}
                usage = {"input_tokens": u.get("input_tokens") or 0, "output_tokens": u.get("output_tokens") or 0}
                if t == "response.incomplete":
                    stop = "max_tokens" if (done.get("incomplete_details") or {}).get("reason") == "max_output_tokens" else "refusal"
                break
        if not text_open:
            yield StreamEvent("block_start", index=0, block={"type": "text", "text": ""})
        yield StreamEvent("block_stop", index=0)
        for c in calls.values():
            yield StreamEvent("block_stop", index=c["index"])
        yield StreamEvent("message_delta", data={"stop_reason": "tool_use" if calls else stop, "usage": usage})
        yield StreamEvent("stop")

    def test(self) -> dict:
        models = self.list_models(fresh=True)
        return {"ok": True, "models": len(models)}
