import pytest

from app.engine import claude_code


@pytest.mark.parametrize("settings", [{"permissionMode": "auto"}, {"toolAllow": ["bash"]}, {}])
def test_the_deny_list_wins_on_the_claude_code_engine(settings):
    assert claude_code.decision_for("bash", settings | {"toolDeny": ["bash"]}) == "deny"


def test_the_claude_code_engine_still_allows_and_asks():
    assert claude_code.decision_for("bash", {"permissionMode": "auto"}) == "allow"
    assert claude_code.decision_for("bash", {"toolAllow": ["bash"]}) == "allow"
    assert claude_code.decision_for("edit", {"toolAllow": ["bash"], "toolDeny": ["bash"]}) == "ask"
