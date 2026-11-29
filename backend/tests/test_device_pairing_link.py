import json

import pytest
from conftest import set_policy

from app.engine import devices


@pytest.fixture
def listening(monkeypatch):
    monkeypatch.setattr(devices, "running", lambda: True)
    monkeypatch.setattr(devices, "lan_addresses", lambda: ["192.0.2.10"])
    set_policy("allowed")
    yield devices._secret()


def test_the_window_gets_the_pairing_link(client, listening):
    result = client.post("/api/commands/devices.status", json={}).json()["result"]
    assert listening in result["pairUrl"] and result["qr"]


@pytest.mark.parametrize("headers", [{"x-format-agent": "some agent"}, None])
def test_an_outside_agent_never_gets_the_pairing_link(client, bare, listening, headers):
    via = client if headers else bare
    r = via.post("/api/commands/devices.status", json={}, headers=headers or {})
    assert r.status_code == 200
    assert r.json()["result"]["on"] is True
    assert listening not in r.text and r.json()["result"]["pairUrl"] is None


def test_an_mcp_agent_never_gets_the_pairing_link(client, listening):
    from test_f3_mcp import call, session

    got = call(client, "run_command", {"id": "devices.status", "params": {}}, session(client))
    assert not got.get("isError")
    assert listening not in json.dumps(got)
    assert json.loads(got["content"][0]["text"])["pairUrl"] is None
