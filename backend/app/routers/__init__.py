import asyncio
import os
import sys

from app.core import config, instance, secrets, window_key
from app.engine import (agents, browser, claude_code, cmd_account, cmd_app, cmd_apps, cmd_artifact, formapps, cmd_chat, cmd_connector, cmd_conversation, cmd_demo, cmd_engine, cmd_files, cmd_formcite, cmd_memory, cmd_message, cmd_project,
                        cmd_providers, cmd_settings, cmd_skill, cmd_terminal, cmd_weather, connectors, demos, devices, documents, events, marketplaces, native, plugins, sandbox, schedules, store, terminal, tools)
from app.routers import commands, consent, files, stream, system, terminal_socket

ROUTERS = [system.router, commands.router, consent.router, stream.router, terminal_socket.router, files.router, devices.router, browser.router]
COMMAND_MODULES = (agents, browser, claude_code, cmd_account, cmd_app, cmd_apps, cmd_artifact, cmd_chat, cmd_connector, cmd_conversation, cmd_demo, cmd_engine, cmd_files, cmd_formcite, cmd_memory, cmd_message, cmd_project, cmd_providers, cmd_settings,
                   cmd_skill, cmd_terminal, cmd_weather, devices, documents, marketplaces, native, plugins, sandbox, schedules)


async def startup() -> None:
    try:
        instance.claim(config.data_dir())
    except instance.AlreadyRunning as err:
        print(err, file=sys.stderr, flush=True)
        os._exit(2)
    window_key.write_agent_key(config.data_dir())
    secrets.migrate()
    loop = asyncio.get_running_loop()
    events.bind(loop)
    terminal.bind(loop)
    devices.bind(loop)
    store.conn()
    for left in store.rows("SELECT id FROM conversations WHERE incognito = 1"):
        try:
            cmd_conversation.delete(left["id"])
        except Exception:
            store.run("DELETE FROM conversations WHERE id = ?", (left["id"],))
    demos.seed()
    schedules.start()
    marketplaces.start()


async def shutdown() -> None:
    devices.stop_server()
    browser.stop()
    schedules.stop()
    terminal.close_all()
    tools.stop_all()
    formapps.stop_all()
    connectors.MANAGER.close_all()
