import json
import time
import types

import httpx
import pytest

from app.engine import oauth

REAL_CLIENT = httpx.Client


@pytest.fixture
def connector(monkeypatch):
    saved = {"client_id": "c", "token_endpoint": "https://auth.example.com/token", "access_token": "old", "refresh_token": "keep",
             "expires_at": time.time() - 10, "lifetime": 3600}
    row = {"id": "conn1", "oauth": json.dumps(saved)}

    def save(sql, args):
        row["oauth"] = args[0]
    monkeypatch.setattr(oauth, "store", types.SimpleNamespace(row=lambda *a: dict(row), run=save))
    return row


def answer(monkeypatch, handler):
    monkeypatch.setattr(oauth.httpx, "Client", lambda **kw: REAL_CLIENT(transport=httpx.MockTransport(handler), **kw))


def fail_to_connect(request):
    raise httpx.ConnectError("network is down", request=request)


@pytest.mark.parametrize("handler", [fail_to_connect, lambda r: httpx.Response(503, text="<html>busy</html>"), lambda r: httpx.Response(429, json={})])
def test_a_refresh_that_could_not_reach_the_server_keeps_the_sign_in(connector, monkeypatch, handler):
    answer(monkeypatch, handler)
    assert oauth.access_token(connector) == ""
    assert json.loads(connector["oauth"])["refresh_token"] == "keep"


def test_a_refused_refresh_still_signs_out(connector, monkeypatch):
    answer(monkeypatch, lambda r: httpx.Response(400, json={"error": "invalid_grant"}))
    assert oauth.access_token(connector) == ""
    assert "refresh_token" not in json.loads(connector["oauth"])


def test_a_refresh_that_works_saves_the_new_token(connector, monkeypatch):
    answer(monkeypatch, lambda r: httpx.Response(200, json={"access_token": "new", "expires_in": 3600}))
    assert oauth.access_token(connector) == "new"
    assert json.loads(connector["oauth"])["refresh_token"] == "keep"
