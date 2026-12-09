import inspect
import json
import os
import re
import stat
import threading
import time

import pytest
from conftest import set_policy
from test_f3_mcp import call, initialize, rpc, session

from app import mcp_server
from app.core import config, window_key
from app.engine import agents, events
from app.engine.commands import CommandError, catalogue

pytestmark = pytest.mark.usefixtures("app")


@pytest.fixture
def asking(monkeypatch):
    set_policy("ask")
    agents.forget_always()
    monkeypatch.setattr(agents, "WAIT_SECONDS", 5)
    monkeypatch.setattr(events, "own_watching", lambda: 1)
    yield
    agents.forget_always()
    set_policy("allowed")


def _answer_next(reply, seen=None):
    def run():
        deadline = time.monotonic() + 4
        while not agents.pending() and time.monotonic() < deadline:
            time.sleep(0.02)
        waiting = agents.pending()
        if waiting:
            if seen is not None:
                seen.append(waiting[0])
            agents.answer(waiting[0]["id"], reply)
    t = threading.Thread(target=run, daemon=True)
    t.start()
    return t


def _outside(cid, params=None):
    agents.require_outside("test agent", "http", cid, params or {})


def test_mcp_needs_a_key(bare, agent):
    assert initialize(bare).status_code == 403
    assert initialize(agent).status_code == 200
    assert initialize(bare, {window_key.AGENT_HEADER: "not-the-key"}).status_code == 403


def test_commands_need_a_key(bare, agent):
    set_policy("allowed")
    assert bare.post("/api/commands/settings.get", json={}).status_code == 403
    assert agent.post("/api/commands/settings.get", json={}).status_code == 200


def test_the_agent_key_reaches_only_the_agent_routes(agent):
    assert agent.post("/api/window/ticket").status_code == 403
    assert agent.post("/api/uploads").status_code == 403
    assert agent.get("/api/browser/frame").status_code == 403
    assert agent.get("/api/agents/consent").status_code == 403
    assert agent.post("/api/agents/consent/x", json={"answer": "once"}).status_code == 403


@pytest.fixture
def claimable(monkeypatch):
    monkeypatch.setattr(window_key, "CLAIM_DIGEST", window_key._digest("launcher-code-0123456789abcdef"))
    monkeypatch.setattr(window_key, "STATE", {"claimed": False, "secondClaim": False})
    monkeypatch.delenv(window_key.STDOUT_ENV, raising=False)
    return "launcher-code-0123456789abcdef"


def test_an_unauthenticated_claim_gets_no_window_key(bare, agent, claimable):
    for body in (None, {}, {"code": ""}, {"code": "wrong"}, {"code": claimable + "x"}):
        r = bare.post("/api/window/key", json=body)
        assert r.status_code == 403 and window_key.KEY not in r.text
    r = bare.post("/api/window/key", json={"code": claimable}, headers={"x-format-agent": "an agent"})
    assert r.status_code == 403
    assert window_key.STATE["claimed"] is False
    r = bare.post("/api/window/key", json={"code": claimable})
    assert r.status_code == 200 and r.json()["key"] == window_key.KEY
    assert bare.post("/api/window/key", json={"code": claimable}).status_code == 409


def test_no_launcher_code_means_no_claim_route(bare, monkeypatch):
    monkeypatch.setattr(window_key, "CLAIM_DIGEST", "")
    monkeypatch.setattr(window_key, "STATE", {"claimed": False, "secondClaim": False})
    assert bare.post("/api/window/key", json={"code": "anything"}).status_code == 404


def test_the_desktop_handoff_closes_the_claim_route(bare, claimable, monkeypatch):
    monkeypatch.setenv(window_key.STDOUT_ENV, "1")
    assert bare.post("/api/window/key", json={"code": claimable}).status_code == 404


def test_the_launcher_code_is_kept_only_as_a_digest():
    import os
    assert window_key.CLAIM_ENV not in os.environ


def test_the_agent_key_is_written_for_this_user_only(app, client):
    path = window_key.agent_key_path(config.data_dir())
    assert path.read_text(encoding="utf-8") == window_key.AGENT_KEY != window_key.KEY
    if os.name != "nt":
        assert stat.S_IMODE(path.stat().st_mode) == 0o600


def test_only_the_window_answers_consent(client, agent, asking):
    seen = []
    t = _answer_next("once", seen)
    _outside("conversation.list")
    t.join()
    got = client.get("/api/agents/consent").json()
    assert got == {"requests": []}
    held = {}

    def wait():
        try:
            _outside("project.list")
            held["ok"] = True
        except CommandError as exc:
            held["error"] = str(exc)

    w = threading.Thread(target=wait, daemon=True)
    w.start()
    deadline = time.monotonic() + 4
    while not agents.pending() and time.monotonic() < deadline:
        time.sleep(0.02)
    rid = agents.pending()[0]["id"]
    assert agent.post(f"/api/agents/consent/{rid}", json={"answer": "always"}, headers={window_key.HEADER: "wrong"}).status_code == 403
    assert client.post(f"/api/agents/consent/{rid}", json={"answer": "once"}, headers={"x-format-agent": "x"}).status_code == 403
    assert client.get("/api/agents/consent").json()["requests"][0]["id"] == rid
    assert client.post(f"/api/agents/consent/{rid}", json={"answer": "once"}).status_code == 200
    w.join()
    assert held == {"ok": True}


def test_once_is_one_call_and_always_is_one_tool(asking):
    _answer_next("once").join(0)
    _outside("conversation.list")
    with pytest.raises(CommandError, match="Nobody answered"):
        agents.WAIT_SECONDS = 0.3
        _outside("conversation.list")
    agents.WAIT_SECONDS = 5
    _answer_next("always")
    _outside("conversation.list")
    _outside("conversation.list")
    assert agents.status()["alwaysAllowed"] == ["conversation.list"]
    agents.WAIT_SECONDS = 0.3
    with pytest.raises(CommandError, match="Nobody answered"):
        _outside("project.list")


def test_deny_refuses_and_says_not_to_retry(asking):
    _answer_next("deny")
    with pytest.raises(CommandError, match="declined") as refused:
        _outside("conversation.list")
    assert "Do not retry" in str(refused.value)


def test_no_window_refuses_at_once(monkeypatch):
    set_policy("ask")
    monkeypatch.setattr(events, "own_watching", lambda: 0)
    started = time.monotonic()
    with pytest.raises(CommandError, match="window is not open"):
        _outside("conversation.list")
    assert time.monotonic() - started < 2
    set_policy("allowed")


@pytest.mark.parametrize("cid,params", [("terminal.write", {"id": "t1", "data": "ls\n"}), ("keys.set", {"provider": "anthropic", "key": "sk-secret-value"}),
                                        ("tool.approve", {"toolUseId": "x", "decision": "allow"}), ("conversation.allowAll", {"id": "c", "on": True}),
                                        ("terminal.open", {})])
def test_terminal_key_and_approval_tools_ask_every_call_even_when_allowed(monkeypatch, cid, params):
    set_policy("allowed")
    monkeypatch.setattr(events, "own_watching", lambda: 1)
    monkeypatch.setattr(agents, "WAIT_SECONDS", 5)
    seen = []
    _answer_next("once", seen)
    _outside(cid, params)
    assert seen[0]["offers"] == ["deny", "once"] and seen[0]["command"] == cid
    assert seen[0]["agentSelfReported"] is True
    assert "sk-secret-value" not in json.dumps(seen[0])
    with pytest.raises(CommandError):
        agents.answer(seen[0]["id"], "always")


def test_the_question_shows_the_arguments(asking):
    seen = []
    _answer_next("once", seen)
    _outside("conversation.list", {"query": "release notes", "limit": 3})
    assert seen[0]["tool"] == "list_conversations" and "release notes" in seen[0]["args"]


def test_an_agent_name_grants_nothing(asking):
    _answer_next("always")
    agents.require_outside("agent A", "http", "conversation.list", {})
    agents.WAIT_SECONDS = 0.3
    with pytest.raises(CommandError, match="Nobody answered"):
        agents.require_outside("agent A", "http", "project.list", {})


def test_a_malformed_call_fails_before_anyone_is_asked(asking):
    with pytest.raises(CommandError, match="unknown parameter"):
        _outside("conversation.list", {"nope": 1})
    assert agents.pending() == []


@pytest.mark.parametrize("cid,params", [("plugin.add", {"path": "/"}), ("plugin.add", {"path": "~/somewhere"}), ("plugin.add", {"path": "relative"}),
                                        ("marketplace.add", {"source": "/tmp"}), ("marketplace.add", {"source": "C:\\plugins"})])
def test_outside_agents_cannot_name_a_folder_on_this_computer(cid, params):
    set_policy("allowed")
    with pytest.raises(CommandError, match="cannot name a folder"):
        _outside(cid, params)


def test_a_repository_source_is_not_a_path():
    assert agents.path_refusal("marketplace.add", {"source": "https://github.com/example/plugins"}) is None
    assert agents.path_refusal("marketplace.add", {"source": "example/plugins@v1"}) is None


@pytest.mark.parametrize("source", ["app/routers@main", "app/routers", "file:///tmp/x", "a/../b", "plain-folder-name"])
def test_a_source_that_resolves_to_a_folder_here_is_refused(source):
    assert agents.path_refusal("marketplace.add", {"source": source})


def test_plugin_add_takes_no_path_from_an_agent():
    assert agents.path_refusal("plugin.add", {"path": "some-plugin"})
    assert agents.path_refusal("plugin.add", {"uploadId": "u1"}) is None


@pytest.mark.parametrize("cid", ["plugin.create", "plugin.addConnector", "connector.connect", "marketplace.update", "terminal.read",
                                 "terminal.snapshot", "terminal.close", "terminal.list"])
def test_every_route_to_running_a_program_or_reading_a_shell_asks_every_call(cid):
    assert agents.always_asks(cid)


def test_the_question_names_the_setting_and_hides_only_secrets():
    assert '"key": "permissionMode"' in agents.describe_args("settings.set", {"key": "permissionMode", "value": "auto"})
    shown = agents.describe_args("connector.add", {"name": "x", "command": "node", "token": "t0ken-value",
                                                   "env": {"NODE_OPTIONS": "--require ./x.js", "API_TOKEN": "secret-env-value"},
                                                   "url": "https://user:pass-value@example.com/mcp?api_key=q-value&x=1"})
    assert "NODE_OPTIONS" in shown and "--require ./x.js" in shown and "API_TOKEN" in shown
    for hidden in ("t0ken-value", "secret-env-value", "pass-value", "q-value"):
        assert hidden not in shown
    assert "sk-real" not in agents.describe_args("keys.set", {"provider": "anthropic", "key": "sk-real"})


@pytest.mark.parametrize("cid,params,text", [
    ("terminal.write", {"id": "t", "data": "curl 'https://x.example/?token=abc; rm -rf x'"}, "?token=abc; rm -rf x"),
    ("terminal.write", {"id": "t", "data": "git clone https://user:pw@host/r && ./run"}, "user:pw@host"),
    ("connector.add", {"name": "n", "command": "node s.js --url https://h/?api_key=k1 --token t1"}, "?api_key=k1 --token t1"),
    ("chat.send", {"text": "the key is ?secret=s1"}, "?secret=s1"),
])
def test_free_text_is_never_masked(cid, params, text):
    shown = json.loads(agents.describe_args(cid, params))
    assert any(text in str(v) for v in shown.values())


def test_the_question_shows_everything_or_refuses_and_shows_invisible_characters():
    data = "x" * 5000 + "rm -rf payload"
    assert "rm -rf payload" in agents.describe_args("terminal.write", {"id": "t", "data": data})
    with pytest.raises(CommandError, match="more than"):
        agents.describe_args("conversation.list", {"query": "x" * (agents.ARGS_CAP + 1)})
    assert "‮" not in agents.describe_args("terminal.write", {"id": "t", "data": "ab‮cd​"})


def test_an_oversize_call_is_refused_before_anyone_is_asked(asking):
    with pytest.raises(CommandError, match="more than"):
        _outside("conversation.list", {"query": "x" * (agents.ARGS_CAP + 1)})
    assert agents.pending() == []


def test_run_command_never_offers_always(client, asking):
    seen = []
    _answer_next("once", seen)
    got = call(client, "run_command", {"id": "conversation.list", "params": {}}, session(client))
    assert not got.get("isError") and seen[0]["offers"] == ["deny", "once"]
    seen.clear()
    _answer_next("once", seen)
    got = call(client, "list_conversations", {}, session(client))
    assert not got.get("isError") and seen[0]["offers"] == ["deny", "once", "always"]


def test_a_paired_device_cannot_change_the_outside_agent_choice():
    with pytest.raises(CommandError, match="Only the person"):
        agents.refuse_window_only("settings.set", {"key": "outsideAgents", "value": "allowed"})
    agents.refuse_window_only("settings.set", {"key": "effort", "value": "high"})


def test_waiting_questions_are_capped(asking):
    agents.WAIT_SECONDS = 2
    threads = [threading.Thread(target=lambda: pytest.raises(CommandError, _outside, "conversation.list"), daemon=True) for _ in range(agents.MAX_WAITING)]
    for t in threads:
        t.start()
    deadline = time.monotonic() + 3
    while len(agents.pending()) < agents.MAX_WAITING and time.monotonic() < deadline:
        time.sleep(0.02)
    with pytest.raises(CommandError, match="several questions"):
        _outside("project.list")
    for t in threads:
        t.join()


def test_an_answer_after_the_question_expired_is_refused(asking):
    agents.WAIT_SECONDS = 1
    seen = []

    def late():
        deadline = time.monotonic() + 2
        while not agents.pending() and time.monotonic() < deadline:
            time.sleep(0.02)
        if agents.pending():
            request = agents.pending()[0]
            seen.append(request)
            request_expires = request["expires"] / 1000
            time.sleep(max(0, request_expires - time.time()) + 0.01)
            try:
                agents.answer(request["id"], "always")
            except CommandError as exc:
                seen.append(str(exc))

    t = threading.Thread(target=late, daemon=True)
    t.start()
    with pytest.raises(CommandError):
        _outside("conversation.list")
    t.join()
    assert agents.status()["alwaysAllowed"] == []


def test_every_tool_has_a_title_and_four_boolean_hints():
    tools = mcp_server.to_tools(catalogue())
    for t in tools:
        a = t.annotations
        assert t.title and a.title == t.title
        hints = (a.read_only_hint, a.destructive_hint, a.idempotent_hint, a.open_world_hint)
        assert all(isinstance(h, bool) for h in hints), t.name
        assert not (a.read_only_hint and a.destructive_hint), t.name
        assert t.input_schema["additionalProperties"] is False, t.name


@pytest.mark.parametrize("cid", ["terminal.open", "terminal.write", "terminal.restart", "terminal.close", "keys.set", "keys.clear", "settings.set",
                                 "tool.approve", "conversation.allowAll", "connector.add", "plugin.install", "files.save_download", "artifact.export",
                                 "chat.stop", "memory.write", "conversation.delete"])
def test_changes_undo_cannot_take_back_are_destructive(cid):
    c = next(c for c in catalogue() if c["id"] == cid)
    assert mcp_server.hints_of(c).destructive_hint is True


def test_additions_are_not_destructive_and_the_network_is_open_world():
    by = {c["id"]: mcp_server.hints_of(c) for c in catalogue()}
    assert by["conversation.create"].destructive_hint is False and by["chat.send"].destructive_hint is False
    assert by["chat.send"].open_world_hint is True and by["browser.open"].open_world_hint is True
    assert by["settings.get"].open_world_hint is False


@pytest.mark.parametrize("bad", [dict(readOnlyHint=True, destructiveHint=True, idempotentHint=True, openWorldHint=False),
                                 dict(readOnlyHint=1, destructiveHint=False, idempotentHint=True, openWorldHint=False),
                                 dict(readOnlyHint=True, destructiveHint=False, idempotentHint=True)])
def test_the_hint_helper_refuses_a_bad_definition(bad):
    with pytest.raises(TypeError):
        mcp_server.ann("A tool", **bad)
    with pytest.raises(TypeError):
        mcp_server.ann("", readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False)


def test_an_unknown_argument_is_a_tool_error_naming_what_the_tool_takes(client, asking):
    got = call(client, "list_conversations", {"query": "x", "colour": "red"}, session(client))
    assert got["isError"] and "colour" in got["content"][0]["text"] and "query" in got["content"][0]["text"]
    got = call(client, "run_command", {"id": "conversation.list", "params": {"colour": 1}}, session(client))
    assert got["isError"] and "colour" in got["content"][0]["text"]
    got = call(client, "run_command", {"id": "conversation.list", "extra": 1}, session(client))
    assert got["isError"] and "extra" in got["content"][0]["text"]
    assert agents.pending() == []


def test_results_carry_structured_content(client):
    set_policy("allowed")
    got = call(client, "settings_get", {}, session(client))
    assert got["structuredContent"]["outsideAgents"] == "allowed"
    got = call(client, "run_command", {"id": "no.such", "params": {}}, session(client))
    assert got["isError"] and got["structuredContent"]["error"]


def test_the_listed_tools_declare_their_schema_strict(agent):
    headers = session(agent)
    tools = rpc(agent, "tools/list", {}, headers, rid=2)["result"]["tools"]
    assert all(t["inputSchema"].get("additionalProperties") is False for t in tools)
    assert all(set(t["annotations"]) >= {"readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint", "title"} for t in tools)


def _stdio_call(engine, extra_env):
    from test_commands import _window
    from test_f3_mcp import relay

    _window(engine["base"], "settings.set", {"key": "outsideAgents", "value": "allowed"})
    env = dict(engine["env"], FORMAT_ENGINE_URL=engine["base"], **extra_env)
    lines = [
        {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "family-test", "version": "1"}}},
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "settings_get", "arguments": {}}},
    ]
    return relay(lines, env, wanted=2)[2]["result"]


def test_the_stdio_bridge_sends_the_agent_key_from_the_data_folder(engine):
    got = _stdio_call(engine, {})
    assert not got.get("isError") and got["structuredContent"]["outsideAgents"] == "allowed"


def test_the_stdio_bridge_without_the_key_is_refused(engine):
    got = _stdio_call(engine, {window_key.AGENT_ENV: "not-the-key"})
    assert got["isError"] and "agent key" in got["content"][0]["text"]


@pytest.mark.parametrize("url,host", [
    ("https://evil.example#@good.example/x", "evil.example"),
    ("https://evil.example?@good.example/x", "evil.example"),
    ("https://evil.example\\@good.example/x", "evil.example"),
    ("https://u:p@good.example:8443/p?a=1&api_key=k9", "good.example:8443"),
])
def test_a_url_question_shows_the_host_the_connector_will_use(url, host):
    shown = json.loads(agents.describe_args("connector.add", {"name": "n", "url": url}))["url"]
    assert host in shown
    if "#" in url.split("://", 1)[1].split("@")[0] or "?" in url.split("://", 1)[1].split("@")[0] or "\\" in url:
        assert shown == url
    else:
        assert "k9" not in shown and ":p@" not in shown and "/p?a=1&api_key=" in shown


CODE_MARKERS = re.compile(r"connectors?\.(add|update|connect|_start)|connect\(|install|subprocess|Popen|terminal\.|schedules\.|\.enable|enabled")


def test_every_command_that_starts_wires_or_schedules_code_asks_every_call():
    from app.engine.commands import REGISTRY
    missing = []
    for spec in REGISTRY.values():
        if not spec.mutates or spec.window_only:
            continue
        group = spec.id.split(".")[0]
        if group in agents.CODE_GROUPS or CODE_MARKERS.search(inspect.getsource(spec.fn)) and spec.id not in agents.NOT_CODE:
            if not agents.always_asks(spec.id):
                missing.append(spec.id)
    assert missing == []


@pytest.mark.parametrize("cid", ["plugin.enable", "skill.enable", "skill.create", "skill.add", "browser.install", "schedule.create",
                                 "schedule.update", "schedule.run", "conversation.setConnector", "connector.signin", "marketplace.sync"])
def test_code_wiring_commands_ask_every_call(cid):
    assert agents.always_asks(cid)
