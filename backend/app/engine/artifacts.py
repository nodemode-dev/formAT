from app.engine import events, store

MAX_BYTES = 2_000_000


class ArtifactError(Exception):
    pass


def _summary(a: dict) -> dict:
    count = store.row("SELECT COUNT(*) AS n, MAX(version) AS v FROM artifact_versions WHERE artifact_id = ?", (a["id"],)) or {}
    return {"id": a["id"], "conversationId": a["conversation_id"], "title": a["title"], "kind": a["kind"],
            "created": a["created"], "updated": a["updated"], "versions": count.get("n") or 0, "latest": count.get("v") or 0}


def get(artifact_id: str) -> dict | None:
    a = store.row("SELECT * FROM artifacts WHERE id = ?", (artifact_id,))
    return _summary(a) if a else None


def version(artifact_id: str, number: int | None = None) -> dict | None:
    if number is None:
        return store.row("SELECT * FROM artifact_versions WHERE artifact_id = ? ORDER BY version DESC LIMIT 1", (artifact_id,))
    return store.row("SELECT * FROM artifact_versions WHERE artifact_id = ? AND version = ?", (artifact_id, int(number)))


def versions(artifact_id: str) -> list[dict]:
    return store.rows("SELECT version, message_id AS messageId, created, LENGTH(content) AS size FROM artifact_versions WHERE artifact_id = ? ORDER BY version",
                      (artifact_id,))


def list_(conversation_id: str | None = None) -> list[dict]:
    if conversation_id:
        rows = store.rows("SELECT * FROM artifacts WHERE conversation_id = ? ORDER BY updated DESC", (conversation_id,))
    else:
        rows = store.rows("SELECT * FROM artifacts ORDER BY updated DESC LIMIT 500")
    titles = {c["id"]: c["title"] for c in store.rows("SELECT id, title FROM conversations")}
    return [_summary(a) | {"chatTitle": titles.get(a["conversation_id"], "")} for a in rows]


def publish(conversation_id: str, message_id: str | None, title: str, content: str, artifact_id: str | None = None, kind: str = "html") -> dict:
    title = (title or "").strip()[:120]
    if not isinstance(content, str) or not content.strip():
        raise ArtifactError("the page is empty")
    if len(content.encode()) > MAX_BYTES:
        raise ArtifactError(f"the page is larger than {MAX_BYTES // 1_000_000} MB; keep it to one self-contained HTML file")
    now = store.now()
    if artifact_id:
        a = store.row("SELECT * FROM artifacts WHERE id = ? AND conversation_id = ?", (artifact_id, conversation_id))
        if a is None:
            raise ArtifactError(f"no artifact {artifact_id} in this chat; omit artifact_id to publish a new one")
        number = (store.row("SELECT MAX(version) AS v FROM artifact_versions WHERE artifact_id = ?", (artifact_id,)) or {}).get("v") or 0
        number += 1
        store.run("UPDATE artifacts SET updated = ?, title = ? WHERE id = ?", (now, title or a["title"], artifact_id))
    else:
        if not title:
            raise ArtifactError("a new artifact needs a title")
        artifact_id, number = store.new_id(), 1
        store.run("INSERT INTO artifacts(id, conversation_id, title, kind, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
                  (artifact_id, conversation_id, title, kind, now, now))
    store.run("INSERT INTO artifact_versions(artifact_id, version, message_id, content, created) VALUES (?, ?, ?, ?, ?)",
              (artifact_id, number, message_id, content, now))
    summary = get(artifact_id) or {}
    events.publish("artifact.changed", artifact=summary, version=number)
    return summary | {"version": number}


STORAGE_CAP = 20_000_000
KEY_MAX = 200


def storage(artifact_id: str, op: str, key: str | None = None, value=None) -> dict:
    import json
    if get(artifact_id) is None:
        raise ArtifactError(f"no artifact {artifact_id}")
    prefix = f"artifact-storage.{artifact_id}."
    if op == "list":
        rows = store.rows("SELECT key, LENGTH(value) AS size FROM meta WHERE substr(key, 1, ?) = ? ORDER BY key", (len(prefix), prefix))
        return {"keys": [r["key"][len(prefix):] for r in rows], "used": sum(r["size"] for r in rows), "cap": STORAGE_CAP}
    if not isinstance(key, str) or not key or len(key) > KEY_MAX:
        raise ArtifactError(f"a storage key is 1 to {KEY_MAX} characters")
    if op == "get":
        row = store.row("SELECT value FROM meta WHERE key = ?", (prefix + key,))
        return {"key": key, "value": json.loads(row["value"]) if row else None}
    if op == "delete":
        store.run("DELETE FROM meta WHERE key = ?", (prefix + key,))
        return {"key": key, "deleted": True}
    if op == "set":
        text = json.dumps(value)
        used = (store.row("SELECT COALESCE(SUM(LENGTH(value)), 0) AS n FROM meta WHERE substr(key, 1, ?) = ? AND key != ?", (len(prefix), prefix, prefix + key)) or {}).get("n") or 0
        if used + len(text) > STORAGE_CAP:
            raise ArtifactError(f"this page's storage is full ({STORAGE_CAP // 1_000_000} MB)")
        store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (prefix + key, text))
        return {"key": key, "saved": True}
    raise ArtifactError("op is get, set, delete or list")


BRIDGE = """<script>(function(){var n=0,w={};addEventListener('message',function(e){var d=e.data;if(e.source!==parent||!d||d.formatStorageReply===undefined)return;var p=w[d.formatStorageReply];if(!p)return;delete w[d.formatStorageReply];d.error?p[1](new Error(d.error)):p[0](d.result);});function call(op,key,value){return new Promise(function(ok,no){var id=++n;w[id]=[ok,no];parent.postMessage({formatStorage:id,op:op,key:key,value:value},'*');});}window.formatStorage={get:function(k){return call('get',k).then(function(r){return r.value;});},set:function(k,v){return call('set',k,v).then(function(){return true;});},delete:function(k){return call('delete',k).then(function(){return true;});},list:function(){return call('list').then(function(r){return r.keys;});}};window.formatTools={call:function(name,args){return call('tool',name,args||{}).then(function(r){return r.text;});}};})();</script>"""


def tool_allowed(artifact_id: str, name: str) -> bool:
    import json
    row = store.row("SELECT value FROM meta WHERE key = ?", (f"artifact-tools.{artifact_id}",))
    return name in (json.loads(row["value"]) if row else [])


def allow_tool(artifact_id: str, name: str, on: bool) -> list[str]:
    import json
    if get(artifact_id) is None:
        raise ArtifactError(f"no artifact {artifact_id}")
    row = store.row("SELECT value FROM meta WHERE key = ?", (f"artifact-tools.{artifact_id}",))
    names = set(json.loads(row["value"]) if row else [])
    names = names | {name} if on else names - {name}
    store.run("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (f"artifact-tools.{artifact_id}", json.dumps(sorted(names))))
    return sorted(names)


def call_tool(artifact_id: str, name: str, args: dict) -> dict:
    from app.engine import connectors
    a = get(artifact_id)
    if a is None:
        raise ArtifactError(f"no artifact {artifact_id}")
    if not str(name).startswith("mcp__"):
        raise ArtifactError("a page may call only connector tools, named mcp__<connector>__<tool>")
    if not tool_allowed(artifact_id, name):
        raise ArtifactError(f"NOT_ALLOWED {name}")
    text, is_error = connectors.call(name, args if isinstance(args, dict) else {}, a["conversationId"])
    if is_error:
        raise ArtifactError(text[:2000])
    return {"text": text[:200_000]}


def with_bridge(html: str) -> str:
    low = html[:4000].lower()
    at = low.find("<head>")
    if at >= 0:
        return html[: at + 6] + BRIDGE + html[at + 6:]
    return BRIDGE + html


def delete(artifact_id: str) -> bool:
    a = store.row("SELECT conversation_id FROM artifacts WHERE id = ?", (artifact_id,))
    if a is None:
        return False
    store.run("DELETE FROM artifact_versions WHERE artifact_id = ?", (artifact_id,))
    store.run("DELETE FROM meta WHERE substr(key, 1, ?) = ?", (len(f"artifact-storage.{artifact_id}."), f"artifact-storage.{artifact_id}."))
    store.run("DELETE FROM meta WHERE key = ?", (f"artifact-tools.{artifact_id}",))
    store.run("DELETE FROM artifacts WHERE id = ?", (artifact_id,))
    events.publish("artifact.deleted", id=artifact_id, conversationId=a["conversation_id"])
    return True
