from app.engine import connectors
from app.engine.commands import CommandError, command

CID = {"type": "string", "required": True, "description": "the connector's id or name"}


def _do(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except connectors.ConnectorError as exc:
        raise CommandError(str(exc), exc.status) from None


@command("connector.list", "Connectors", mutates=False,
         description="MCP servers added to Format: name, URL or command, route (api: sent to Anthropic's MCP connector; local: run by the engine), status, and their tools with on and off.")
def list_() -> dict:
    return {"connectors": connectors.list_()}


@command("connector.add", "Add a connector",
         {"name": {"type": "string", "required": True, "description": "lowercase, digits, - and _"},
          "url": {"type": "string", "description": "a remote MCP server (Streamable HTTP or SSE)"},
          "command": {"type": "string", "description": "a local MCP server to start, as a command line"},
          "token": {"type": "string", "description": "a bearer token, if the server needs one"},
          "env": {"type": "object", "description": "environment variables for a local server"},
          "headers": {"type": "object", "description": "request headers sent to a server reached by URL; a connector with headers is run by the engine"},
          "auth": {"type": "string", "enum": ["none", "needed", "now"], "description": "for a URL: none (No sign-in), needed (Sign in when needed: connect without credentials, sign in when the server asks), now (Sign in now)"},
          "oauthClient": {"type": "string", "enum": ["register", "own"], "description": "with sign-in: register (Format registers itself with the server) or own (your OAuth client ID and secret)"},
          "clientId": {"type": "string"}, "clientSecret": {"type": "string", "description": "only if the server requires one"},
          "transport": {"type": "string", "enum": ["http", "sse"], "description": "http (Streamable HTTP, the default) or sse (older servers; a URL ending in /sse picks it)"}},
         description="Adds an MCP server by URL or by command. A public https URL goes to Claude through Anthropic's MCP connector; a URL on this computer or a private network, and every command, is run by the engine, and its tools ask for approval like commands do. With auth needed or now, connector.signin gives the server's sign-in page. Then connector.connect lists its tools.")
def add(name: str, url: str | None = None, command: str | None = None, token: str | None = None, env: dict | None = None, headers: dict | None = None, auth: str | None = None,
        oauthClient: str | None = None, clientId: str | None = None, clientSecret: str | None = None, transport: str | None = None) -> dict:
    return _do(connectors.add, name, url or "", command or "", token or "", env, headers, auth or "none", oauthClient or "register", clientId or "", clientSecret or "", transport or "")


@command("connector.installBundle", "Install an MCP bundle", {"uploadId": {"type": "string", "required": True, "description": "an uploaded .mcpb file, from POST /api/uploads"},
                                                              "config": {"type": "object", "description": "values for the bundle's user_config settings, by key"},
                                                              "inspect": {"type": "boolean", "description": "true to only read the bundle's name and settings"}},
         description="Installs a desktop extension bundle (.mcpb): unpacks it in FormAT's data folder and adds its server as a local connector, with ${__dirname}, ${HOME} and ${user_config.*} filled in. Its tools ask for approval like any local connector's.")
def install_bundle(uploadId: str, config: dict | None = None, inspect: bool | None = None) -> dict:
    from app.engine import bundles
    try:
        return bundles.inspect(uploadId) if inspect else bundles.install(uploadId, config or {})
    except bundles.BundleError as exc:
        raise CommandError(f"connector.installBundle: {exc}") from None


@command("connector.addFormSlot", "Connect FormSlot", {"binary": {"type": "string", "description": "the formslot program, when it is not on the PATH"}},
         description="Adds FormSlot, the Form family's codebase memory, as a local connector running `formslot mcp`: Claude can then find code the person's repositories already have (slot_find, slot_source, slot_context_pack) before writing a second copy, and recall their rules and decisions. Needs FormSlot installed.")
def add_formslot(binary: str | None = None) -> dict:
    import os
    import shlex
    import shutil
    found = binary or os.environ.get("FORMAT_FORMSLOT_BIN") or shutil.which("formslot")
    if not found or not os.path.isfile(os.path.expanduser(found)):
        raise CommandError("connector.addFormSlot: FormSlot is not installed here; install it from formai.tools, or give binary, the full path of the formslot program", 404)
    return _do(connectors.add, "formslot", "", f"{shlex.quote(os.path.expanduser(found))} mcp", "", None, None, "none", "register", "", "", "")


@command("connector.signin", "Sign in to a connector", {"id": CID},
         description="Starts the server's OAuth sign-in (discovery, client registration or your own client, PKCE) and returns url, the page to open; after you approve there, the server sends you back to Format, which stores the sign-in and connects. Disconnect signs out.")
def signin(id: str) -> dict:
    return _do(connectors.signin, id)


@command("connector.update", "Change a connector",
         {"id": CID, "enabled": {"type": "boolean", "description": "false disconnects it (Claude loses its tools), true connects it again"},
          "toolPermissions": {"type": "object", "description": "tool names, or * for every tool, mapped to allow (Always allow), ask (Needs approval) or block (Blocked)"},
          "disabledTools": {"type": "array", "items": {"type": "string"}, "description": "older form: tool names Claude may not use"},
          "token": {"type": "string"}},
         description="Disconnects or connects a connector, sets each tool's permission (Always allow runs it without a card, Needs approval asks first, Blocked hides it from Claude; a public server with a tool that needs approval is run by the engine so the card can wait), or replaces its token.")
def update(id: str, enabled: bool | None = None, disabledTools: list | None = None, token: str | None = None, toolPermissions: dict | None = None) -> dict:
    return _do(connectors.update, id, enabled, disabledTools, token, toolPermissions)


@command("connector.directory", "Connector directory", mutates=False,
         description="Remote MCP servers whose makers publish them, each with its URL as given on the maker's page (docs), category, sign-in (oauth, token or none), when it was checked, and whether a connector with that URL is already added. Connect one with connector.add (auth needed for oauth), then connector.connect or connector.signin.")
def directory() -> dict:
    from app.engine.connector_directory import DIRECTORY
    have = {c["url"].rstrip("/"): c for c in connectors.list_() if c["url"]}
    return {"connectors": [e | {"added": e["url"].rstrip("/") in have, "connectorId": (have.get(e["url"].rstrip("/")) or {}).get("id", "")} for e in DIRECTORY]}


@command("connector.connect", "Connect or reconnect", {"id": CID},
         description="Connects to the server (starting it, for a command) and lists its tools; run it again to reconnect. Returns the connector with status connected or error.")
def connect(id: str) -> dict:
    return _do(connectors.connect, id)


@command("connector.delete", "Remove a connector", {"id": CID}, description="Removes a connector and closes its connection.")
def delete(id: str) -> dict:
    _do(connectors.delete, id)
    return {"deleted": id}
