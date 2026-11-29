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
