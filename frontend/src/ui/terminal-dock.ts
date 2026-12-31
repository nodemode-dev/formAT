import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { run } from '../engine-client/api';
import { socketTicket } from '../engine-client/window-key';
import { el, esc, modKey, q, setAttr, setText } from './dom';
import { ui } from './icons-ft';
import { openMenu, type MenuItem } from './menu';
import { notify } from './save';
import { hasAndroidBridge, termuxAllow, termuxProbe, termuxRun, termuxState } from './android';

export const AGENT_PROGRAMS = [['claude', 'Claude Code'], ['codex', 'Codex'], ['opencode', 'OpenCode'], ['grok', 'Grok Build'], ['cursor', 'Cursor'], ['antigravity', 'Antigravity'], ['ollama', 'Ollama']] as const;
export type ProgramKind = (typeof AGENT_PROGRAMS)[number][0];
const QUICK = ['claude', 'codex', 'antigravity'] as const;
const titleOf = (kind: ProgramKind): string => AGENT_PROGRAMS.find(([k]) => k === kind)?.[1] ?? kind;

interface ProgramRow { installed: boolean; finding: string; version?: string | null; said: string; install?: string }
interface ProviderRow { id: string; name: string; configured: boolean; active: boolean }

interface Tab {
  id: string;
  title: string;
  term: Terminal;
  fit: FitAddon;
  host: HTMLElement;
  tab: HTMLElement;
  socket: WebSocket | null;
  agent: boolean;
  install?: ProgramKind;
}

function token(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export class TerminalDock {
  readonly root: HTMLElement;
  private tabsEl: HTMLElement;
  private stage: HTMLElement;
  private tabs = new Map<string, Tab>();
  private active: string | null = null;
  private ro: ResizeObserver;
  private programs: Record<string, ProgramRow> | null = null;
  private installing: ProgramKind | null = null;

  constructor(onClose: () => void, private appKey: (e: KeyboardEvent) => boolean = () => false, private openProviders: () => void = () => undefined, private lead: () => ProgramKind = () => 'claude') {
    this.root = el(`<section class="ft-dock" aria-label="Terminal">
      <div class="ft-dock-head">
        <div class="ft-dock-tabs" role="tablist"></div>
        <span class="ft-dock-spacer"></span>
        <div class="ft-dock-quick" role="group" aria-label="Open an agent">${QUICK.map((kind) => `<button type="button" class="ft-text-btn ft-dock-prog" data-kind="${kind}" title="Open ${titleOf(kind)} in a tab">${titleOf(kind)}</button>`).join('')}</div>
        <button type="button" class="ft-text-btn ft-dock-agents" aria-haspopup="menu" title="Open or install Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity or Ollama in a tab, or chat through a provider">${ui('terminal', 16)}<span>Agents</span></button>
        <button type="button" class="ft-icon-btn ft-dock-new" aria-label="New terminal" title="New terminal">${ui('plus', 16)}</button>
        <button type="button" class="ft-text-btn ft-dock-restart" aria-label="Restart terminal" title="Restart this terminal's shell">${ui('retry', 16)}<span>Restart</span></button>
        <button type="button" class="ft-text-btn ft-dock-close" aria-label="Hide terminal" title="Hide terminal (${modKey}J); the shells keep running">${ui('hide', 16)}<span>Hide</span></button>
      </div>
      <div class="ft-dock-stage"></div>
    </section>`);
    this.tabsEl = q(this.root, '.ft-dock-tabs');
    this.stage = q(this.root, '.ft-dock-stage');
    const quick = q(this.root, '.ft-dock-quick');
    quick.hidden = hasAndroidBridge();
    quick.addEventListener('click', (e) => {
      const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as ProgramKind | undefined;
      if (kind) void this.quick(kind);
    });
    q(this.root, '.ft-dock-new').addEventListener('click', () => void this.open());
    q(this.root, '.ft-dock-agents').addEventListener('click', (e) => void this.agentsMenu(e.currentTarget as HTMLElement));
    q(this.root, '.ft-dock-close').addEventListener('click', onClose);
    q(this.root, '.ft-dock-restart').addEventListener('click', () => void this.restart());
    this.ro = new ResizeObserver(() => this.fitActive());
    this.ro.observe(this.stage);
    document.addEventListener('nm:ui-settings-changed', () => {
      const theme = this.theme();
      for (const t of this.tabs.values()) t.term.options.theme = theme;
    });
  }

  async ensure(first?: { kind: ProgramKind; install: boolean }): Promise<void> {
    const listed = await run<{ terminals: Array<{ id: string; title: string; kind?: string; alive?: boolean }> }>('terminal.list').catch(() => ({ terminals: [] }));
    for (const t of listed.terminals) {
      if (t.kind === 'agent') this.adopt(t);
      else if (t.alive !== false && !this.tabs.has(t.id)) this.mount(t, false, true);
    }
    if (first) {
      if (first.install) await this.install(first.kind);
      else await this.program(first.kind);
      if (![...this.tabs.values()].some((t) => !t.agent)) await this.open();
    } else if (![...this.tabs.values()].some((t) => !t.agent)) {
      const found = await this.status().catch(() => null);
      const kind = this.lead();
      if (!found?.[kind]?.installed || !(await this.program(kind, true))) await this.open();
    } else this.fitActive();
    this.focus();
  }

  private async status(fresh = false): Promise<Record<string, ProgramRow>> {
    if (!this.programs || fresh) {
      const got = await run<{ programs: Record<string, ProgramRow> }>('claudecode.status');
      this.programs = got.programs;
      this.paintQuick();
    }
    return this.programs;
  }

  private paintQuick(): void {
    this.root.querySelectorAll<HTMLElement>('.ft-dock-prog').forEach((b) => {
      const kind = b.dataset.kind as ProgramKind, row = this.programs?.[kind];
      const missing = !!this.programs && !row?.installed;
      b.classList.toggle('is-missing', missing);
      setAttr(b, 'title', missing ? `${titleOf(kind)} is not installed: installs it in a tab` : `Open ${titleOf(kind)} in a tab${row?.version ? ` (${row.version})` : ''}`);
    });
  }

  private async quick(kind: ProgramKind): Promise<void> {
    const found = await this.status().catch(() => null);
    if (!found) { notify('FormAT could not check which agent programs are installed.'); return; }
    if (found[kind]?.installed) await this.program(kind);
    else await this.install(kind);
    this.focus();
  }

  private size(): { cols: number; rows: number } {
    const t = this.active ? this.tabs.get(this.active) : null;
    return { cols: t?.term.cols ?? 100, rows: t?.term.rows ?? 24 };
  }

  async program(kind: ProgramKind, quiet = false): Promise<boolean> {
    try {
      const info = await run<{ id: string; title: string }>('terminal.program', { kind, ...this.size() });
      this.mount(info, false, true);
      return true;
    } catch (err) {
      if (!quiet) notify(err instanceof Error ? err.message : String(err));
      this.programs = null;
      return false;
    }
  }

  async install(kind: ProgramKind): Promise<void> {
    if (this.installing) {
      const t = [...this.tabs.values()].find((x) => x.install === this.installing);
      if (t) this.select(t.id);
      return;
    }
    this.installing = kind;
    try {
      const info = await run<{ id: string; title: string }>('terminal.install', { kind, ...this.size() });
      this.mount(info, false, true, kind);
    } catch (err) {
      this.installing = null;
      notify(err instanceof Error ? err.message : String(err));
    }
  }

  private async installed(t: Tab): Promise<void> {
    const kind = t.install;
    if (!kind || this.installing !== kind) return;
    this.installing = null;
    const found = await this.status(true).catch(() => null);
    if (found?.[kind]?.installed) await this.program(kind);
  }

  private async termuxItems(): Promise<MenuItem[]> {
    const state = termuxState();
    if (!state) return [];
    const head: MenuItem[] = [{ divider: true }, { note: 'Termux agents' }];
    const steps = (list: string[]): MenuItem[] => list.map((s, i) => ({ label: `Step ${i + 1}`, desc: s, disabled: true }));
    if (!state.installed) return [...head, { label: 'Termux is not installed', desc: 'Install Termux to run Claude Code, Codex, OpenCode and Grok Build on this device', disabled: true }];
    if (!state.permitted) {
      return [...head, ...steps(state.steps), { label: 'Allow Run commands in Termux', desc: 'Asks Android for the permission now', action: () => void termuxAllow().then((ok) => notify(ok ? 'Allowed. Open Agents again to see what Termux has.' : 'Not allowed.')) }];
    }
    const probed = await termuxProbe();
    if (!probed?.answered) return [...head, { label: 'Termux did not answer', desc: probed?.note || 'Set allow-external-apps', disabled: true }, ...steps(probed?.steps ?? state.steps)];
    const found = probed.agents ?? [];
    if (!found.length) return [...head, { label: 'No agents in Termux yet', desc: 'Install one in Termux, for example: npm install -g @anthropic-ai/claude-code', disabled: true }];
    return [...head, ...found.map((a): MenuItem => ({ label: a.label, desc: `Starts ${a.program} in a Termux session`, action: () => void termuxRun(a.id).then((ok) => { if (!ok) notify(`Termux did not start ${a.label}.`); }) }))];
  }

  private async agentsMenu(anchor: HTMLElement): Promise<void> {
    if (hasAndroidBridge()) {
      const items: MenuItem[] = [{ note: 'Providers' }, ...(await this.providerItems()), ...(await this.termuxItems())];
      openMenu(anchor, items, 'up', 0, 'Agents');
      return;
    }
    const found = this.programs ?? (await this.status().catch(() => null));
    if (!found) {
      notify('FormAT could not check which agent programs are installed.');
      return;
    }
    const items: MenuItem[] = [];
    const missing: MenuItem[] = [];
    for (const [kind, title] of AGENT_PROGRAMS) {
      const row = found[kind];
      if (row?.finding === 'server') items.push({ label: title, desc: 'Server at its address; chat with it as a provider', action: () => this.openProviders() });
      else if (row?.installed) items.push({ label: title, desc: row.version ? `Version ${row.version}` : 'Installed', action: () => void this.program(kind) });
      else if (this.installing === kind) missing.push({ label: title, desc: 'Installing in its own tab', chip: 'Installing', chipTone: 'plain', disabled: true });
      else {
        const broken = row?.finding === 'broken';
        missing.push({ label: title, desc: broken ? 'Found but does not start; install it again' : row?.install || 'Not installed', chip: 'Install', chipTone: broken ? 'warn' : 'plain', action: () => void this.install(kind) });
      }
    }
    if (missing.length) items.push({ divider: true }, { note: 'Not found' }, ...missing);
    items.push({ divider: true }, { note: 'Providers' }, ...(await this.providerItems()));
    openMenu(anchor, items, 'up', 0, 'Agent programs');
    void this.status(true).catch(() => undefined);
  }

  private async providerItems(): Promise<MenuItem[]> {
    const got = await run<{ providers: ProviderRow[] }>('providers.list').catch(() => ({ providers: [] as ProviderRow[] }));
    const ready = got.providers.filter((p) => p.configured).map((p): MenuItem => ({
      label: p.name, desc: p.active ? 'New chats use it' : 'Chat through it', checked: p.active,
      action: () => void run('providers.use', { id: p.id }).catch((err) => notify(err instanceof Error ? err.message : String(err))),
    }));
    return [...ready, { label: 'Provider settings...', desc: 'Keys, models and your own providers', action: () => this.openProviders() }];
  }

  adopt(info: { id: string; title: string }): void {
    if (this.tabs.has(info.id)) return;
    this.mount(info, true, this.active === null);
  }

  focus(): void {
    if (this.active) this.tabs.get(this.active)?.term.focus();
  }

  private theme() {
    return {
      background: token('--surface-0', '#111111'),
      foreground: token('--text-primary', '#f7f7f7'),
      cursor: token('--accent-color', '#f97316'),
      cursorAccent: token('--surface-0', '#111111'),
      selectionBackground: token('--accent-color-dim', '#f9731633'),
    };
  }

  async open(): Promise<void> {
    const info = await run<{ id: string; title: string }>('terminal.open', { cols: 100, rows: 24 });
    this.mount(info, false, true);
  }

  private mount(info: { id: string; title: string }, agent: boolean, show: boolean, install?: ProgramKind): void {
    const term = new Terminal({
      fontFamily: token('--font-mono', 'monospace'), fontSize: 13, lineHeight: 1.25, cursorBlink: !agent, disableStdin: agent,
      scrollback: 5000, allowProposedApi: false, theme: this.theme(), overviewRuler: { width: 0 },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    const host = el(`<div class="ft-term" data-id="${esc(info.id)}" hidden></div>`);
    const tab = el(`<button type="button" class="ft-dock-tab${agent ? ' is-agent' : ''}" role="tab" data-id="${esc(info.id)}" title="${agent ? "Claude's commands in this chat, read only" : ''}"><span class="ft-dock-tab-title"></span><span class="ft-dock-tab-x" aria-label="Close terminal">${ui('close', 12)}</span></button>`);
    setText(q(tab, '.ft-dock-tab-title'), info.title);
    tab.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.ft-dock-tab-x')) void this.close(info.id);
      else this.select(info.id);
    });
    this.stage.appendChild(host);
    this.tabsEl.appendChild(tab);
    const t: Tab = { id: info.id, title: info.title, term, fit, host, tab, socket: null, agent, install };
    this.tabs.set(info.id, t);
    term.attachCustomKeyEventHandler((e) => !this.appKey(e));
    term.open(host);
    if (agent) term.write('\x1b[?25l');
    if (show) this.select(info.id, !agent);
    this.connect(t);
  }

  private connect(t: Tab): void {
    void socketTicket().catch(() => '').then((ticket) => {
      if (this.tabs.get(t.id) === t) this.attach(t, ticket);
    });
  }

  private attach(t: Tab, ticket: string): void {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${proto}//${location.host}/api/terminal/${t.id}?ticket=${encodeURIComponent(ticket)}`);
    t.socket = socket;
    socket.addEventListener('open', () => this.sendSize(t));
    socket.addEventListener('message', (msg) => {
      const data = String(msg.data);
      if (data.startsWith('{"type": "exit"}') || data === '{"type":"exit"}') {
        t.term.write('\r\n\x1b[2m[shell exited]\x1b[0m\r\n');
        void this.installed(t);
        return;
      }
      t.term.write(data);
    });
    t.term.onData((data) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'input', data }));
    });
  }

  private sendSize(t: Tab): void {
    if (t.socket?.readyState === WebSocket.OPEN) t.socket.send(JSON.stringify({ type: 'resize', cols: t.term.cols, rows: t.term.rows }));
  }

  private fitActive(): void {
    const t = this.active ? this.tabs.get(this.active) : null;
    if (!t || t.host.hidden || this.stage.clientHeight < 20) return;
    const before = `${t.term.cols}x${t.term.rows}`;
    t.fit.fit();
    if (`${t.term.cols}x${t.term.rows}` !== before) this.sendSize(t);
  }

  private select(id: string, focus = true): void {
    this.active = id;
    for (const [tid, t] of this.tabs) {
      const on = tid === id;
      if (t.host.hidden === on) t.host.hidden = !on;
      t.tab.classList.toggle('is-on', on);
      t.tab.setAttribute('aria-selected', String(on));
    }
    const agent = !!this.tabs.get(id)?.agent;
    const restart = q<HTMLButtonElement>(this.root, '.ft-dock-restart');
    if (restart.disabled !== agent) restart.disabled = agent;
    this.fitActive();
    if (focus) this.focus();
  }

  async restart(): Promise<void> {
    const t = this.active ? this.tabs.get(this.active) : null;
    if (!t || t.agent) return;
    await run('terminal.restart', { id: t.id }).catch(() => undefined);
    this.sendSize(t);
    t.term.focus();
  }

  private async close(id: string): Promise<void> {
    const t = this.tabs.get(id);
    if (!t) return;
    t.socket?.close();
    t.term.dispose();
    t.host.remove();
    t.tab.remove();
    this.tabs.delete(id);
    if (t.install && this.installing === t.install) this.installing = null;
    await run('terminal.close', { id }).catch(() => undefined);
    if (this.active === id) {
      const next = [...this.tabs.keys()].pop();
      this.active = null;
      if (next) this.select(next);
    }
  }
}
