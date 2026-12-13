from app.engine import events, formcite
from app.engine.commands import CommandError, command


def _do(fn, *args):
    try:
        return fn(*args)
    except formcite.CiteError as exc:
        raise CommandError(str(exc), 409) from None


@command("formcite.status", "FormCite", mutates=False,
         description="Whether FormAT is paired with FormCite, the person's research library on this computer, with what scope, where FormCite listens and whether it is running.")
def status() -> dict:
    return formcite.status()


@command("formcite.pair", "Pair with FormCite", {"scope": {"type": "string", "enum": ["read", "write"], "description": "write (default) also lets Claude add sources and fill collections"}},
         description="Asks FormCite for a service token. The person approves it in FormCite's Connections view; then formcite.poll collects the token.")
def pair(scope: str | None = None) -> dict:
    return _do(formcite.pair, scope or "write")


@command("formcite.poll", "Check the FormCite pairing", mutates=False,
         description="Collects the FormCite token once the person approved the pairing: answers paired, pending, denied or expired.")
def poll() -> dict:
    got = formcite.poll()
    if got.get("status") == "paired":
        events.publish("formcite.changed")
    return got


@command("formcite.forget", "Unpair FormCite",
         description="Forgets FormAT's FormCite token. Revoke it in FormCite too, under Connections.")
def forget() -> dict:
    formcite.forget()
    events.publish("formcite.changed")
    return {"paired": False}


@command("formcite.collections", "FormCite collections", mutates=False,
         description="The collections in the person's FormCite library, to pick a project's research library.")
def collections() -> dict:
    return {"collections": _do(formcite.collections)}
