import { run } from '../engine-client/api';
import { EFFORT_LABEL, ENGINE_NAMES, engineOf, modelName, type AppState, type ChatEngine, type Engine } from '../state/app-state';
import { hasAndroidBridge } from './android';
import { el, esc, q, setAttr, setText } from './dom';

interface EngineRow {
  id: Engine; title: string; installed: boolean; version: string | null; said: string; install: string | null;
  signedIn: boolean | null; error: string | null; models: number; sandbox: { note: string };
}

export interface EngineHooks {
  terminal(engine: Engine, install: boolean): void;
  research(): boolean;
  setResearch(on: boolean): void;
  checkModels(fresh: boolean): Promise<void>;
  checkKeys(): Promise<void>;
}

const PLANS: Record<Engine, string> = {
  'claude-code': 'Your Claude plan, through the claude program',
  codex: 'Your ChatGPT plan or OpenAI key, through the codex program',
  antigravity: 'Your Google account, through the agy program',
};
const ORDER = Object.keys(ENGINE_NAMES) as Engine[];

export class EnginePane {
  readonly root: HTMLElement;
  private rows: EngineRow[] = [];
  private seq = 0;
  private msg: HTMLElement;
  private model: HTMLSelectElement;
  private effort: HTMLSelectElement;

  constructor(private state: AppState, private hooks: EngineHooks) {
    const option = (id: string, title: string, desc: string, status: string): string => `<div class="ft-eng" data-eng="${id}">
      <button type="button" class="ft-eng-pick" role="radio" aria-checked="false" data-act="pick"><span class="ft-eng-dot" aria-hidden="true"></span><span class="ft-eng-text"><b>${esc(title)}</b><small>${esc(desc)}</small></span></button>
      ${status}</div>`;
    this.root = el(`<div class="ft-engines">
      <p class="ft-set-note">Choose who answers your chats. Each program uses its own sign-in, and FormAT keeps the model and effort you last used with each. Approval cards, Plan mode, artifacts, connectors, skills and Research work with all three.</p>
      <section class="ft-prefs-group">
        <h3 class="ft-prefs-label">Who answers</h3>
        <div class="ft-eng-list" role="radiogroup" aria-label="Who answers">
          ${ORDER.map((id) => option(id, ENGINE_NAMES[id], PLANS[id], '<span class="ft-eng-status" aria-live="polite">checking</span><button type="button" class="ft-btn ft-eng-act" data-act="open">Open</button>')).join('')}
          ${option('auto', 'Automatic', 'Your Anthropic API key when it is set, otherwise Claude Code', '')}
          ${option('api', 'Anthropic API key', 'Billed to your key', '')}
        </div>
        <div class="ft-set-actions"><button type="button" class="ft-btn ft-eng-check">Check again</button><span class="ft-saved ft-eng-msg" aria-live="polite"></span></div>
      </section>
      <section class="ft-prefs-group">
        <h3 class="ft-prefs-label">Model, effort and thinking</h3>
        <div class="ft-prefs-cols">
          <label class="ft-field"><span>Model</span><select class="ft-input ft-eng-model"></select></label>
          <label class="ft-field"><span>Effort</span><select class="ft-input ft-eng-effort"></select></label>
        </div>
        <small class="ft-set-note ft-eng-effort-note"></small>
        <div class="ft-prefs-cols">
          <label class="ft-field ft-check"><input type="checkbox" class="ft-eng-thinking"><span>Show thinking above the reply</span></label>
          <label class="ft-field ft-check"><input type="checkbox" class="ft-eng-web"><span>Web search</span></label>
          <label class="ft-field ft-check"><input type="checkbox" class="ft-eng-research"><span>Research mode in the composer</span></label>
        </div>
        <small class="ft-set-note ft-eng-search-note"></small>
        <small class="ft-set-note ft-eng-box"></small>
      </section>
    </div>`);
    if (hasAndroidBridge()) this.root.querySelectorAll<HTMLElement>('.ft-eng-act').forEach((b) => { b.hidden = true; });
    this.msg = q(this.root, '.ft-eng-msg');
    this.model = q<HTMLSelectElement>(this.root, '.ft-eng-model');
    this.effort = q<HTMLSelectElement>(this.root, '.ft-eng-effort');
    q(this.root, '.ft-eng-list').addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-eng]')?.dataset.eng as ChatEngine | undefined;
      if (!act || !id) return;
      if (act === 'pick') this.set('chatEngine', id);
      else if (id !== 'auto' && id !== 'api') this.hooks.terminal(id, !this.row(id)?.installed);
    });
    q(this.root, '.ft-eng-list').addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      const picks = [...this.root.querySelectorAll<HTMLButtonElement>('.ft-eng-pick')], at = picks.indexOf(document.activeElement as HTMLButtonElement);
      if (!step || at < 0) return;
      e.preventDefault();
      picks[(at + step + picks.length) % picks.length].focus();
    });
    q(this.root, '.ft-eng-check').addEventListener('click', () => void this.refresh(true));
    this.model.addEventListener('change', () => this.set('model', this.model.value));
    this.effort.addEventListener('change', () => this.set('effort', this.effort.value));
    for (const [name, key] of [['.ft-eng-thinking', 'thinking'], ['.ft-eng-web', 'webTools']] as const) {
      const box = q<HTMLInputElement>(this.root, name);
      box.addEventListener('change', () => this.set(key, box.checked));
    }
    const research = q<HTMLInputElement>(this.root, '.ft-eng-research');
    research.addEventListener('change', () => this.hooks.setResearch(research.checked));
    state.on('settings', () => this.paint());
    state.on('keys', () => this.paint());
    this.paint();
  }

  private row(id: string): EngineRow | undefined {
    return this.rows.find((r) => r.id === id);
  }

  private set(key: string, value: unknown): void {
    setText(this.msg, '');
    void run('settings.set', { key, value }).catch((err) => { setText(this.msg, err instanceof Error ? err.message : String(err)); this.paint(); });
  }

  shown(): void {
    q<HTMLInputElement>(this.root, '.ft-eng-research').checked = this.hooks.research();
    void this.refresh(false);
  }

  private async refresh(fresh: boolean): Promise<void> {
    const seq = ++this.seq;
    const button = q<HTMLButtonElement>(this.root, '.ft-eng-check');
    if (fresh) { button.disabled = true; setText(this.msg, 'Asking each program...'); }
    try {
      const got = await run<{ engines: EngineRow[] }>('engine.status', fresh ? { fresh } : {});
      if (seq !== this.seq) return;
      this.rows = got.engines;
      if (fresh) setText(this.msg, 'Checked.');
      if (fresh || this.rows.some((r) => r.installed !== !!this.state.keys[r.id]?.set)) await this.hooks.checkKeys();
      if (fresh || !this.state.models.some((m) => m.provider === engineOf(this.state.settings.model))) await this.hooks.checkModels(false);
      this.paint();
    } catch (err) {
      if (seq === this.seq) setText(this.msg, err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === this.seq) button.disabled = false;
    }
  }

  private options(select: HTMLSelectElement, rows: Array<[string, string]>, value: string): void {
    const want = JSON.stringify(rows);
    if (select.dataset.v !== want) {
      select.dataset.v = want;
      select.innerHTML = rows.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
    }
    if (select.value !== value) select.value = value;
    if (select.disabled !== !rows.length) select.disabled = !rows.length;
  }

  private paint(): void {
    const s = this.state.settings, chosen = s.chatEngine ?? 'auto';
    this.root.querySelectorAll<HTMLElement>('[data-eng]').forEach((box) => {
      const id = box.dataset.eng as ChatEngine, on = id === chosen;
      box.classList.toggle('is-on', on);
      setAttr(q(box, '.ft-eng-pick'), 'aria-checked', String(on));
      setAttr(q(box, '.ft-eng-pick'), 'tabindex', on ? '0' : '-1');
      if (id === 'auto' || id === 'api') return;
      const row = this.row(id), status = q(box, '.ft-eng-status'), act = q<HTMLButtonElement>(box, '.ft-eng-act');
      if (!row) return;
      const ready = row.installed && row.signedIn !== false && !(row.error && !row.models);
      setText(status, !row.installed ? 'not installed' : row.signedIn === false ? 'sign in first' : row.error && !row.models ? 'did not answer' : `${row.version ?? 'installed'} · ${row.models} models`);
      setAttr(status, 'title', row.installed ? row.error ?? row.said : row.said);
      status.classList.toggle('is-set', ready);
      setText(act, !row.installed ? 'Install' : row.signedIn === false ? 'Sign in' : 'Open');
      setAttr(act, 'title', !row.installed ? row.install ?? row.said : row.signedIn === false ? `Opens ${row.title} in the terminal, where it asks you to sign in` : `Opens ${row.title} in the terminal`);
    });
    const engine = engineOf(s.model), home = engine ?? 'anthropic', model = this.state.model();
    const models = this.state.models.filter((m) => m.provider === home || m.id === s.model).map((m): [string, string] => [m.id, m.name]);
    const now = model?.id ?? s.model;
    if (!models.some(([id]) => id === now)) models.unshift([now, modelName(now)]);
    this.options(this.model, models, now);
    const levels = this.state.levels(), effort = this.state.effort();
    this.options(this.effort, levels.map((e): [string, string] => [e, `${EFFORT_LABEL[e] ?? e}${e === model?.defaultEffort ? ' (default)' : ''}`]), effort);
    setText(q(this.root, '.ft-eng-effort-note'), levels.length ? model?.effortNotes?.[effort] ?? 'Higher effort means more thorough answers, but takes longer and uses more tokens.' : 'This model has no effort setting.');
    const tick = (name: string, on: boolean): void => { const box = q<HTMLInputElement>(this.root, name); if (box.checked !== on) box.checked = on; };
    tick('.ft-eng-thinking', s.thinking !== false);
    tick('.ft-eng-web', s.webTools !== false);
    const own = engine === 'antigravity', web = q<HTMLInputElement>(this.root, '.ft-eng-web');
    if (web.disabled !== own) web.disabled = own;
    setText(q(this.root, '.ft-eng-search-note'), `Research uses High effort and writes a cited report. ${own ? 'Antigravity decides by itself when to search the web, so that switch does not reach it.' : 'It turns web search on for that message.'}`);
    const via = this.state.route();
    setText(q(this.root, '.ft-eng-box'), (via && via !== 'api' && this.row(via)?.sandbox.note) || 'The sandbox for commands is under Tools.');
  }
}
