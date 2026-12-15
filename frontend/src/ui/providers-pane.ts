import { run } from '../engine-client/api';
import { el, esc, q, setAttr, setText } from './dom';

interface ProviderRow {
  id: string; kind: 'preset' | 'custom'; name: string; baseUrl: string; model: string; models: string[]; tools: boolean; needsKey: boolean;
  local: boolean; keySet: boolean; keyHint: string | null; configured: boolean; active: boolean; native: boolean;
}

interface Row { root: HTMLElement; title: HTMLElement; status: HTMLElement; note: HTMLElement; key: HTMLInputElement; address: HTMLInputElement; model: HTMLInputElement; names: HTMLDataListElement; use: HTMLButtonElement; remove: HTMLButtonElement; drawn: string }

export class ProvidersPane {
  readonly root: HTMLElement;
  private list: HTMLElement;
  private msg: HTMLElement;
  private rows = new Map<string, Row>();

  constructor(private changed: () => void) {
    this.root = el(`<div class="ft-providers">
      <p class="ft-set-note">Chat through Claude with your Anthropic key, or through another provider: OpenCode, OpenCode Go, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or your own service that speaks the OpenAI chat format. A provider's models appear in the model menu once its key is set.</p>
      <div class="ft-prov-list"></div>
      <section class="ft-prefs-group ft-prov-add">
        <h3 class="ft-prefs-label">Add a provider</h3>
        <div class="ft-prefs-cols">
          <label class="ft-field"><span>Name</span><input class="ft-input" data-f="name" maxlength="40" placeholder="My provider"></label>
          <label class="ft-field"><span>Model</span><input class="ft-input" data-f="model" maxlength="200" placeholder="Typed, or picked after Test" spellcheck="false"></label>
        </div>
        <label class="ft-field ft-prefs-wide"><span>Base address</span><input class="ft-input" data-f="baseUrl" placeholder="https://example.com/v1" spellcheck="false"></label>
        <label class="ft-field ft-prefs-wide"><span>API key</span><input class="ft-input" data-f="key" type="password" autocomplete="off" placeholder="Leave empty for a server without one"></label>
        <div class="ft-set-actions"><button type="button" class="ft-btn ft-btn-primary ft-prov-save">Add</button></div>
      </section>
      <small class="ft-key-msg ft-prov-msg" aria-live="polite"></small>
    </div>`);
    this.list = q(this.root, '.ft-prov-list');
    this.msg = q(this.root, '.ft-prov-msg');
    q(this.root, '.ft-prov-save').addEventListener('click', () => void this.add());
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      const id = b?.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!b || !id) return;
      if (b.dataset.act === 'save') void this.save(id);
      if (b.dataset.act === 'test') void this.test(id);
      if (b.dataset.act === 'use') void this.use(id);
      if (b.dataset.act === 'remove') void this.remove(id);
    });
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const got = await run<{ providers: ProviderRow[] }>('providers.list').catch(() => ({ providers: [] as ProviderRow[] }));
    const seen = new Set<string>();
    let before: Element | null = this.list.firstElementChild;
    for (const p of got.providers) {
      seen.add(p.id);
      const row = this.rows.get(p.id) ?? this.make(p);
      if (row.root !== before) this.list.insertBefore(row.root, before);
      before = row.root.nextElementSibling;
      this.paint(row, p);
    }
    for (const [id, row] of this.rows) if (!seen.has(id)) { row.root.remove(); this.rows.delete(id); }
  }

  private make(p: ProviderRow): Row {
    const root = el(`<section class="ft-prefs-group ft-key-row" data-id="${esc(p.id)}">
      <div class="ft-key-head"><h3 class="ft-prefs-label"></h3><span class="ft-key-status"></span></div>
      <small class="ft-key-note"></small>
      <div class="ft-prefs-cols">
        <label class="ft-field" data-part="address"><span>Address</span><input class="ft-input" data-f="address" spellcheck="false"></label>
        <label class="ft-field" data-part="key"><span>API key</span><input class="ft-input" data-f="key" type="password" autocomplete="off"></label>
        <label class="ft-field"><span>Model</span><input class="ft-input" data-f="model" maxlength="200" spellcheck="false" list="ft-prov-models-${esc(p.id)}"><datalist id="ft-prov-models-${esc(p.id)}"></datalist></label>
      </div>
      <div class="ft-key-form"><button type="button" class="ft-btn" data-act="save">Save</button><button type="button" class="ft-btn" data-act="test">Test</button><button type="button" class="ft-btn" data-act="use">Use</button><button type="button" class="ft-btn" data-act="remove"></button></div>
    </section>`);
    const row: Row = {
      root, title: q(root, '.ft-prefs-label'), status: q(root, '.ft-key-status'), note: q(root, '.ft-key-note'),
      key: q<HTMLInputElement>(root, '[data-f="key"]'), address: q<HTMLInputElement>(root, '[data-f="address"]'), model: q<HTMLInputElement>(root, '[data-f="model"]'),
      names: q<HTMLDataListElement>(root, 'datalist'), use: q<HTMLButtonElement>(root, '[data-act="use"]'), remove: q<HTMLButtonElement>(root, '[data-act="remove"]'), drawn: '',
    };
    this.rows.set(p.id, row);
    return row;
  }

  private paint(row: Row, p: ProviderRow): void {
    setText(row.title, p.name);
    setText(row.status, p.active ? 'in use' : p.configured ? (p.keySet ? `key ${p.keyHint ?? 'set'}` : 'no key needed') : 'needs a key');
    row.status.classList.toggle('is-set', p.active || p.configured);
    const anywhere = p.id === 'ollama' ? ' · on this device or at any address on your network' : '';
    setText(row.note, p.native ? 'The Claude API, with the key from API keys · models by their own names' : `${p.baseUrl} · models as ${p.id}/name${anywhere}`);
    setAttr(q(row.root, '[data-part="address"]'), 'hidden', p.local && !p.native ? null : '');
    setAttr(q(row.root, '[data-part="key"]'), 'hidden', p.native ? '' : null);
    row.key.placeholder = p.keySet ? `Saved (${p.keyHint ?? 'set'}); type to replace` : p.needsKey ? 'Paste the key' : 'Leave empty for a server without one';
    const state = `${p.baseUrl}|${p.model}`;
    if (state !== row.drawn) {
      row.drawn = state;
      if (document.activeElement !== row.address) row.address.value = p.baseUrl;
      if (document.activeElement !== row.model) row.model.value = p.model;
    }
    row.model.placeholder = p.native ? 'The chat model from the model menu' : 'Typed, or picked after Test';
    row.use.disabled = p.active || !p.configured;
    setText(row.remove, p.kind === 'custom' ? 'Remove' : 'Reset');
  }

  private field(name: string): HTMLInputElement {
    return q<HTMLInputElement>(q(this.root, '.ft-prov-add'), `[data-f="${name}"]`);
  }

  private async call(id: string | null, done: string, action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      setText(this.msg, done);
      await this.refresh();
      this.changed();
      return true;
    } catch (err) {
      setText(this.msg, err instanceof Error ? err.message : String(err));
      if (id) this.rows.get(id)?.root.scrollIntoView({ block: 'nearest' });
      return false;
    }
  }

  private async add(): Promise<void> {
    const params: Record<string, unknown> = { name: this.field('name').value.trim() || 'My provider', baseUrl: this.field('baseUrl').value.trim() };
    if (this.field('key').value.trim()) params.key = this.field('key').value.trim();
    if (this.field('model').value.trim()) params.model = this.field('model').value.trim();
    const ok = await this.call(null, 'Added. Test lists its models; Use chats through it.', () => run('providers.add', params));
    if (ok) for (const f of ['name', 'baseUrl', 'key', 'model']) this.field(f).value = '';
  }

  private async save(id: string): Promise<void> {
    const row = this.rows.get(id);
    if (!row) return;
    const params: Record<string, unknown> = { id, model: row.model.value.trim() };
    if (row.key.value.trim()) params.key = row.key.value.trim();
    if (!row.address.closest('[hidden]')) params.baseUrl = row.address.value.trim();
    if (await this.call(id, 'Saved.', () => run('providers.set', params))) row.key.value = '';
  }

  private async test(id: string): Promise<void> {
    setText(this.msg, 'Testing...');
    type Tested = { ok: boolean; models?: number; modelIds?: string[]; error?: string };
    const got: Tested = await run<Tested>('providers.test', { id }).catch((err): Tested => ({ ok: false, error: String(err instanceof Error ? err.message : err) }));
    const row = this.rows.get(id);
    if (row && got.ok) {
      const names = got.modelIds ?? [];
      const html = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
      if (row.names.innerHTML !== html) row.names.innerHTML = html;
    }
    setText(this.msg, got.ok ? `It answers and offers ${got.models} model${got.models === 1 ? '' : 's'}; pick one in its Model field.` : got.error ?? 'It did not answer.');
    if (got.ok) this.changed();
  }

  private async use(id: string): Promise<void> {
    await this.call(id, 'New chats use this provider.', () => run('providers.use', { id }));
  }

  private async remove(id: string): Promise<void> {
    await this.call(id, 'Done.', () => run('providers.remove', { id }));
  }
}
