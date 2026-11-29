import pytest

from app.core import config
from app.engine import browser
from app.engine.commands import CommandError


@pytest.mark.parametrize("url", [f"http://127.0.0.1:{config.PORT}/api/health", f"localhost:{config.PORT}/", f"http://[::1]:{config.PORT}/",
                                 f"http://0.0.0.0:{config.PORT}/", f"http://app.localhost:{config.FRONTEND_PORT}/", "http://127.0.0.1:8492/"])
def test_the_browser_does_not_open_formats_own_addresses(url):
    with pytest.raises(CommandError):
        browser._url(url)


@pytest.mark.parametrize("url", ["localhost:3000", "http://127.0.0.1:8000/", "example.com", "https://example.com:8490/"])
def test_the_browser_still_opens_other_local_and_public_pages(url):
    assert browser._url(url).startswith(("http://", "https://"))
    assert not browser.own_origin(browser._url(url))


@pytest.mark.parametrize("url", [f"http://2130706433:{config.PORT}/", f"http://0x7f000001:{config.PORT}/", f"http://0177.0.0.1:{config.PORT}/",
                                 f"http://127.1:{config.PORT}/", f"http://127.0x0.1:{config.PORT}/", f"http://[::ffff:127.0.0.1]:{config.PORT}/",
                                 f"http://[::ffff:7f00:1]:{config.PORT}/", f"http://127%2E0%2E0%2E1:{config.PORT}/", f"http://LOCALHOST.:{config.PORT}/",
                                 f"http://user@127.0.0.1:{config.PORT}/", f"2130706433:{config.PORT}",
                                 f"http://１２７.0.0.1:{config.PORT}/", f"http://[::]:{config.PORT}/"])
def test_other_spellings_of_formats_own_addresses_are_refused(url):
    with pytest.raises(CommandError):
        browser._url(url)


def test_a_name_that_resolves_to_this_computer_is_refused(monkeypatch):
    import socket
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: [(2, 1, 6, "", ("127.0.0.1", 0))])
    with pytest.raises(CommandError):
        browser._url(f"http://format.test:{config.PORT}/")
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, port: [(2, 1, 6, "", ("192.0.2.7", 0))])
    assert browser._url(f"http://format.test:{config.PORT}/")


class _Route:
    def __init__(self, url):
        self.request = type("R", (), {"url": url, "all_headers": lambda self: {"accept": "*/*"}})()
        self.done = None

    def abort(self, why):
        self.done = ("abort", why)

    def continue_(self, headers=None):
        self.done = ("continue", headers)


def test_the_browser_route_stops_formats_own_addresses_and_marks_other_local_requests():
    from app.core.local_guard import BROWSER_MARK
    own = _Route(f"http://127.0.0.1:{config.PORT}/api/health")
    browser._guard(own)
    assert own.done[0] == "abort"
    other = _Route("http://127.0.0.1:3000/")
    browser._guard(other)
    assert other.done == ("continue", {"accept": "*/*", BROWSER_MARK: "1"})
    assert browser.own_origin(f"http:\\\\127.0.0.1:{config.PORT}/")
    assert browser.loopback("http://[::1]:3000/") and not browser.loopback("https://example.com/")


def test_the_engine_refuses_requests_from_its_own_browser(client):
    from app.core.local_guard import BROWSER_MARK
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/health", headers={BROWSER_MARK: "1"}).status_code == 403
