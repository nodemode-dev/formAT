import { run } from '../engine-client/api';
import type { AppState } from '../state/app-state';
import { el, esc, q, setText } from './dom';
import { ui } from './icons-ft';

interface Made { kind: 'artifact' | 'file'; id?: string; path?: string; title: string; artifactKind?: string; chatId: string; chatTitle: string; size?: number }
interface Library { knowledge: Array<{ id: string; name: string }>; made: Made[] }
interface Own { model?: string; effort?: string; memory?: boolean; citeCollection?: string; accountMemory?: boolean }

export class ProjectExtras {
  readonly root: HTMLElement;
  private pid = '';
  private list: HTMLElement;
  private model: HTMLSelectElement;
  private memory: HTMLInputElement;
  private account: HTMLInputElement;
  private cite: HTMLSelectElement;
  private msg: HTMLElement;
  private drawn = '';
  private seq = 0;

  constructor(private state: AppState, private changed: () => void) {
    this.root = el(`<div class="ft-proj-extras">
      <section class="ft-proj-card">
        <h2 class="ft-proj-sub">Settings</h2>
        <label class="ft-field"><span>Model for this project's chats</span><select class="ft-input ft-proj-model"></select></label>
        <label class="ft-check"><input type="checkbox" class="ft-proj-memory"><span>Memory in this project's chats</span></label>
        <label class="ft-check"><input type="checkbox" class="ft-proj-account"><span>Use what Claude remembers from chats outside projects (read only)</span></label>
        <label class="ft-field"><span>Research library (FormCite collection)</span><select class="ft-input ft-proj-cite"><option value="">None</option></select></label>
        <span class="ft-proj-msg ft-proj-set-msg" aria-live="polite"></span>
      </section>
      <section class="ft-proj-card">
        <h2 class="ft-proj-sub">Library</h2>
        <p class="ft-proj-none">What this project's chats made: artifacts and the files in their folders. Add one to the project's knowledge to keep it for every chat.</p>
        <ul class="ft-proj-files ft-proj-lib"></ul>
      </section>
    </div>`);
    this.list = q(this.root, '.ft-proj-lib');
    this.model = q<HTMLSelectElement>(this.root, '.ft-proj-model');
    this.memory = q<HTMLInputElement>(this.root, '.ft-proj-memory');
    this.msg = q(this.root, '.ft-proj-set-msg');
    this.model.addEventListener('change', () => void this.save({ model: this.model.value }));
    this.memory.addEventListener('change', () => void this.save({ memory: this.memory.checked }));
    this.account = q<HTMLInputElement>(this.root, '.ft-proj-account');
    this.account.addEventListener('change', () => void this.save({ accountMemory: this.account.checked }));
    this.cite = q<HTMLSelectElement>(this.root, '.ft-proj-cite');
    this.cite.addEventListener('change', () => void this.save({ citeCollection: this.cite.value }));
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-add]');
      if (!b) return;
      const [kind, chat, ref] = (b.dataset.add as string).split('|');
      const call = kind === 'artifact' ? run('project.addArtifact', { id: this.pid, artifactId: ref }) : run('project.addChatFile', { id: this.pid, conversationId: chat, path: ref });
      void call.then(() => { setText(this.msg, 'Added to the knowledge.'); this.changed(); }).catch((err) => setText(this.msg, err instanceof Error ? err.message : String(err)));
    });
  }

  show(pid: string, own: Own | undefined): void {
    this.pid = pid;
    const opts = `<option value="">The chat's own model</option>` + this.state.models.map((m) => `<option value="${esc(m.id)}">${esc(m.displayName ?? m.name)}</option>`).join('');
    if (this.model.dataset.opts !== opts) { this.model.dataset.opts = opts; this.model.innerHTML = opts; }
    const want = own?.model ?? '';
    if (this.model.value !== want) this.model.value = want;
    const mem = own?.memory !== false;
    if (this.memory.checked !== mem) this.memory.checked = mem;
    const acc = own?.accountMemory !== false;
    if (this.account.checked !== acc) this.account.checked = acc;
    if (this.account.disabled !== !mem) this.account.disabled = !mem;
    void run<{ collections: Array<{ id: string; name: string }> }>('formcite.collections').then((got) => {
      const opts = `<option value="">None</option>` + got.collections.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
      if (this.cite.dataset.opts !== opts) { this.cite.dataset.opts = opts; this.cite.innerHTML = opts; }
      if (this.cite.value !== (own?.citeCollection ?? '')) this.cite.value = own?.citeCollection ?? '';
      if (this.cite.disabled) this.cite.disabled = false;
    }).catch(() => { if (!this.cite.disabled) this.cite.disabled = true; });
    void this.load(pid);
  }

  private async save(changes: Record<string, unknown>): Promise<void> {
    try {
      await run('project.settings', { id: this.pid, ...changes });
      setText(this.msg, 'Saved.');
    } catch (err) {
      setText(this.msg, err instanceof Error ? err.message : String(err));
    }
  }

  private async load(pid: string): Promise<void> {
    const seq = ++this.seq;
    const lib = await run<Library>('project.library', { id: pid }).catch(() => null);
    if (!lib || seq !== this.seq) return;
    const html = lib.made.slice(0, 100).map((m) => {
      const ref = m.kind === 'artifact' ? m.id : m.path;
      return `<li class="ft-proj-file"><span class="ft-files-icon">${ui(m.kind === 'artifact' ? 'artifacts' : 'file', 16)}</span><span class="ft-proj-file-name" title="${esc(m.title)} · ${esc(m.chatTitle)}">${esc(m.title)}</span><span class="ft-files-size">${esc(m.chatTitle)}</span><button type="button" class="ft-icon-btn" data-add="${esc(m.kind)}|${esc(m.chatId)}|${esc(ref ?? '')}" aria-label="Add ${esc(m.title)} to the knowledge" title="Add to the project's knowledge">${ui('plus', 14)}</button></li>`;
    }).join('') || '<li class="ft-proj-none">Nothing made yet.</li>';
    if (html !== this.drawn) { this.drawn = html; this.list.innerHTML = html; }
  }
}
