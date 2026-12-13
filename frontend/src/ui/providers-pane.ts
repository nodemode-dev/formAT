import { run } from '../engine-client/api';
import { el, esc, q, setText } from './dom';

interface ProviderRow { id: string; name: string; baseUrl: string; models: string[]; builtIn: boolean; needsKey: boolean; keySet: boolean; keyHint: string | null; tools: boolean; configured: boolean }

export class ProvidersPane {
  readonly root: HTMLElement;
  private list: HTMLElement;
  private msg: HTMLElement;
  private drawn = '';

  constructor(private changed: () => void) {
    this.root = el(`<div class="ft-providers">
      <p class="ft-set-note">Add any service that speaks the OpenAI chat format, such as OpenAI, OpenRouter, Groq, Mistral or LM Studio. Its models appear in the model menu. Ollama on this computer is listed from the start.</p>
      <div class="ft-prov-list"></div>
      <section class="ft-prefs-group ft-prov-add">
        <h3 class="ft-prefs-label">Add a provider</h3>
        <div class="ft-prefs-cols">
          <label class="ft-field"><span>Short name</span><input class="ft-input" data-f="id" maxlength="31" placeholder="openrouter" spellcheck="false"></label>
          <label class="ft-field"><span>Shown as</span><input class="ft-input" data-f="name" maxlength="40" placeholder="OpenRouter"></label>
        </div>
        <label class="ft-field ft-prefs-wide"><span>Base address</span><input class="ft-input" data-f="baseUrl" placeholder="https://openrouter.ai/api/v1" spellcheck="false"></label>
        <label class="ft-field ft-prefs-wide"><span>API key</span><input class="ft-input" data-f="key" type="password" autocomplete="off" placeholder="Leave empty for a local server"></label>
        <label class="ft-field ft-prefs-wide"><span>Models</span><input class="ft-input" data-f="models" placeholder="Leave empty to read them from the service, or list names with commas" spellcheck="false"></label>
        <div class="ft-set-actions"><button type="button" class="ft-btn ft-btn-primary ft-prov-save">Add</button></div>
      </section>
      <small class="ft-key-msg ft-prov-msg" aria-live="polite"></small>
    </div>`);
    this.list = q(this.root, '.ft-prov-list');
    this.msg = q(this.root, '.ft-prov-msg');
    q(this.root, '.ft-prov-save').addEventListener('click', () => void this.save());
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      const id = b?.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!b || !id) return;
      if (b.dataset.act === 'test') void this.test(id);
      if (b.dataset.act === 'remove') void this.remove(id);
    });
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const got = await run<{ providers: ProviderRow[] }>('providers.list').catch(() => ({ providers: [] as ProviderRow[] }));
    const html = got.providers.map((p) => `<section class="ft-prefs-group ft-key-row" data-id="${esc(p.id)}">
      <div class="ft-key-head"><h3 class="ft-prefs-label">${esc(p.name)}</h3><span class="ft-key-status">${p.configured ? (p.keySet ? `key ${esc(p.keyHint ?? 'set')}` : 'no key needed') : 'needs a key'}</span></div>
      <small class="ft-key-note">${esc(p.baseUrl)} · models as ${esc(p.id)}/name${p.models.length ? ` · ${esc(p.models.join(', '))}` : ''}</small>
      <div class="ft-key-form"><button type="button" class="ft-btn" data-act="test">Test</button><button type="button" class="ft-btn" data-act="remove">${p.builtIn ? 'Reset' : 'Remove'}</button></div>
    </section>`).join('');
    if (html !== this.drawn) { this.drawn = html; this.list.innerHTML = html; }
  }

  private field(name: string): HTMLInputElement {
    return q<HTMLInputElement>(this.root, `[data-f="${name}"]`);
  }

  private async save(): Promise<void> {
    const models = this.field('models').value.split(',').map((m) => m.trim()).filter(Boolean);
    const params: Record<string, unknown> = { id: this.field('id').value.trim().toLowerCase(), baseUrl: this.field('baseUrl').value.trim() };
    if (this.field('name').value.trim()) params.name = this.field('name').value.trim();
    if (this.field('key').value.trim()) params.key = this.field('key').value.trim();
    if (models.length) params.models = models;
    try {
      await run('providers.add', params);
      for (const f of ['id', 'name', 'baseUrl', 'key', 'models']) this.field(f).value = '';
      setText(this.msg, 'Added. Its models are in the model menu once it answers.');
      await this.refresh();
      this.changed();
    } catch (err) {
      setText(this.msg, err instanceof Error ? err.message : String(err));
    }
  }

  private async test(id: string): Promise<void> {
    setText(this.msg, 'Testing...');
    type Tested = { ok: boolean; models?: number; error?: string };
    const got: Tested = await run<Tested>('providers.test', { id }).catch((err): Tested => ({ ok: false, error: String(err instanceof Error ? err.message : err) }));
    setText(this.msg, got.ok ? `${id} answers and offers ${got.models} model${got.models === 1 ? '' : 's'}.` : got.error ?? 'It did not answer.');
    if (got.ok) this.changed();
  }

  private async remove(id: string): Promise<void> {
    try {
      await run('providers.remove', { id });
      setText(this.msg, `Removed ${id}.`);
      await this.refresh();
      this.changed();
    } catch (err) {
      setText(this.msg, err instanceof Error ? err.message : String(err));
    }
  }
}
