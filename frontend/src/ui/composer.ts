import { run } from '../engine-client/api';
import { keyHeaders } from '../engine-client/window-key';
import { EFFORT_LABEL, ENGINE_NAMES, engineOf, modelName, type AppState, type ChatEngine, type ConnectorInfo, type Engine, type FileComment, type FileInfo, type Model, type Settings } from '../state/app-state';
import { guessKind, kindLabel, openViewer, preview, type Shown } from './attach-view';
import { signIn } from './customize-view';
import { el, esc, modKey, q, setAttr, setText } from './dom';
import { ui } from './icons-ft';
import { closeMenus, openMenu, type MenuItem } from './menu';
import { SlashMenu, type SlashItem } from './slash-menu';
import { Dictation } from './dictation';
import { VoiceMode } from './voice-mode';

export interface ComposerHooks {
  send(text: string, files: FileInfo[], comments: FileComment[]): Promise<boolean>;
  edit(text: string, id: string): Promise<void>;
  stop(): void;
  isRunning(): boolean;
  openCustomize(): void;
  openKeys(): void;
  openAgent(): void;
  checkModels(fresh: boolean): Promise<void>;
}

interface Pending {
  key: string;
  name: string;
  file?: FileInfo;
  comment?: FileComment;
  error?: string;
  card?: HTMLElement;
  blob?: File;
  local?: string;
}

const LINES = ['opus', 'fable', 'sonnet', 'haiku'];
const NEW_FOR = 30 * 86400000;
const isNew = (m: Model): boolean => { const age = Date.now() - Date.parse(m.released ?? ''); return age >= 0 && age < NEW_FOR; };
const modelsFrom = ({ modelSource, modelsAt }: AppState): string => {
  const from = modelSource === 'anthropic' ? 'From the Anthropic API' : modelSource in ENGINE_NAMES ? `From ${ENGINE_NAMES[modelSource as Engine]}` : 'Nothing answered yet';
  return modelsAt ? `${from}, ${new Date(modelsAt * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : from;
};

const HEAVY = new Set(['max', 'ultra', 'persistent']);
const MODES: Array<[string, string, string]> = [
  ['ask', 'Ask', 'Asks before each tool runs'],
  ['auto', 'Allow all', 'Runs every tool without asking, and allows anything already waiting'],
  ['plan', 'Plan', 'Plans first, changes nothing until you approve'],
];

export class Composer {
  readonly root: HTMLElement;
  private input: HTMLTextAreaElement;
  private sendBtn: HTMLButtonElement;
  private modelBtn: HTMLButtonElement;
  private modeBtn: HTMLButtonElement;
  private slash: SlashMenu;
  private picks: string[] = [];
  private pickRow: HTMLElement;
  private notice: HTMLElement;
  private alertTimer = 0;
  private offline = '';
  private attachRow: HTMLElement;
  private files: Pending[] = [];
  private research = false;
  private output: 'doc' | 'sheet' | 'deck' | 'plugin' | 'skill' | null = null;
  private draftOff = new Set<string>();
  private picker: HTMLInputElement;
  private queueRow: HTMLElement;
  private queued: Array<{ text: string; files: FileInfo[]; comments: FileComment[] }> = [];
  private micBtn: HTMLButtonElement;
  private dictation: Dictation;
  readonly voice: VoiceMode;
  private seq = 0;
  private editBar!: HTMLElement;
  private contextEl!: HTMLElement;
  private editing = false;
  private editId = '';

  startEdit(text: string, id: string): void {
    this.editing = true;
    this.editId = id;
    this.editBar.hidden = false;
    this.input.value = text;
    this.autosize();
    this.input.focus();
  }

  private cancelEdit(): void {
    this.editing = false;
    this.editBar.hidden = true;
    this.input.value = '';
    this.autosize();
  }

  get researchOn(): boolean {
    return this.research;
  }

  takeDraftConnectorsOff(): string[] {
    const off = [...this.draftOff];
    this.draftOff.clear();
    return off;
  }

  private connectorsOff(): Set<string> {
    const chat = this.state.activeId;
    return chat ? new Set(this.state.conversations.get(chat)?.connectors_off ?? []) : this.draftOff;
  }

  private toggleConnector(c: ConnectorInfo, on: boolean): void {
    const chat = this.state.activeId;
    if (!chat) {
      if (on) this.draftOff.delete(c.id);
      else this.draftOff.add(c.id);
      return;
    }
    run('conversation.setConnector', { id: chat, connector: c.id, on }).catch((err) => this.flash(err instanceof Error ? err.message : String(err)));
  }

  setResearch(on: boolean, focus = true): void {
    this.research = on;
    const pill = q(this.root, '.ft-research-pill');
    if (pill.hidden === on) pill.hidden = !on;
    if (focus) this.input.focus();
  }

  setContext(text: string, title: string, high: boolean): void {
    this.contextEl.classList.toggle('is-empty', !text);
    setText(this.contextEl, text);
    setAttr(this.contextEl, 'title', title);
    this.contextEl.classList.toggle('is-high', high);
  }

  constructor(private state: AppState, private hooks: ComposerHooks) {
    this.root = el(`<div class="ft-composer">
      <div class="ft-queue" hidden></div>
      <div class="ft-editing" hidden><span>Editing a message; sending adds a new version and keeps the old one.</span><button type="button" class="ft-text-btn ft-edit-cancel">Cancel</button></div>
      <div class="ft-composer-box">
        <div class="ft-attach-row" hidden></div>
        <textarea class="ft-composer-input" rows="1" placeholder="How can FormAT help?" aria-label="Message"></textarea>
        <div class="ft-composer-send-row"><button type="button" class="ft-send" aria-label="Send" title="Send (Enter)" disabled>${ui('send')}</button></div>
      </div>
      <div class="ft-composer-bar"><div class="ft-bar-row">
        <div class="ft-bar-left">
          <button type="button" class="ft-icon-btn ft-plus" data-menu-anchor aria-label="Add" title="Add files, skills, connectors">${ui('plus')}</button>
          <button type="button" class="ft-icon-btn ft-mic" aria-label="Dictation" aria-pressed="false" title="Dictation">${ui('mic')}</button>
          <button type="button" class="ft-pill ft-output-pill" title="The answer comes as this kind of artifact. Click to turn it off." hidden>${ui('file', 14)}<span></span>${ui('close', 12)}</button>
          <button type="button" class="ft-pill ft-research-pill" title="Research mode is on: the answer searches and reads many sources and comes as a cited report. Click to turn it off." hidden>${ui('research', 14)}<span>Research</span>${ui('close', 12)}</button>
          <span class="ft-skill-picks"></span>
        </div>
        <div class="ft-bar-notice"></div>
        <div class="ft-bar-right">
          <span class="ft-context is-empty"></span>
          <button type="button" class="ft-text-btn ft-model" data-menu-anchor aria-label="Model and effort"><span class="ft-model-name"></span><span class="ft-muted ft-model-effort"></span>${ui('chevronDown', 14)}</button>
          <button type="button" class="ft-text-btn ft-mode" data-menu-anchor aria-label="Permission mode"></button>
        </div>
      </div></div>
      <input type="file" class="ft-hidden-file" multiple hidden>
    </div>`);
    this.input = q(this.root, '.ft-composer-input');
    this.sendBtn = q(this.root, '.ft-send');
    this.modelBtn = q(this.root, '.ft-model');
    this.modeBtn = q(this.root, '.ft-mode');
    this.notice = q(this.root, '.ft-bar-notice');
    this.attachRow = q(this.root, '.ft-attach-row');
    this.picker = q(this.root, '.ft-hidden-file');
    this.queueRow = q(this.root, '.ft-queue');
    this.micBtn = q(this.root, '.ft-mic');
    this.voice = new VoiceMode(() => void this.dictation.start());
    this.dictation = new Dictation(() => this.state.account.voiceLanguage, {
      state: (on, label) => {
        this.micBtn.classList.toggle('is-live', on);
        setAttr(this.micBtn, 'aria-pressed', String(on));
        setAttr(this.micBtn, 'title', label);
      },
      text: (t) => this.insertText(t),
      error: (msg) => this.flash(msg),
    }, () => this.state.account.voiceEngine ?? 'auto');
    this.micBtn.addEventListener('click', () => { this.voice.hush(); this.dictation.toggle(); });
    q(this.root, '.ft-research-pill').addEventListener('click', () => this.setResearch(false));
    q(this.root, '.ft-output-pill').addEventListener('click', () => this.setOutput(null));
    this.editBar = q(this.root, '.ft-editing');
    this.contextEl = q(this.root, '.ft-context');
    q(this.root, '.ft-edit-cancel').addEventListener('click', () => this.cancelEdit());
    this.input.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      this.addFiles(files);
    });
    this.slash = new SlashMenu((item) => this.pickSlash(item));
    this.root.appendChild(this.slash.root);
    this.pickRow = q(this.root, '.ft-skill-picks');
    this.pickRow.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
      if (btn) this.removePick(btn.dataset.pick as string);
    });
    this.input.addEventListener('input', () => {
      this.autosize();
      this.syncSlash();
    });
    this.input.addEventListener('click', () => this.syncSlash());
    this.input.addEventListener('blur', () => this.slash.close());
    this.input.addEventListener('keydown', (e) => {
      if (this.slash.key(e)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Backspace' && this.picks.length && this.input.selectionStart === 0 && this.input.selectionEnd === 0) {
        this.removePick(this.picks[this.picks.length - 1]);
        e.preventDefault();
        return;
      }
      if (e.key !== 'Enter' || e.isComposing) return;
      const modWanted = this.state.account.sendKey === 'modEnter';
      const mod = e.metaKey || e.ctrlKey;
      if (e.shiftKey || (modWanted && !mod)) return;
      e.preventDefault();
      void this.submit();
    });
    this.sendBtn.addEventListener('click', () => {
      if (this.hooks.isRunning() && !this.input.value.trim()) this.hooks.stop();
      else void this.submit();
    });
    this.queueRow.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const row = t.closest<HTMLElement>('[data-q]');
      if (!row) return;
      const i = Number(row.dataset.q);
      if (t.closest('.ft-queue-now')) this.hooks.stop();
      else if (t.closest('.ft-queue-x')) { this.queued.splice(i, 1); this.renderQueue(); }
    });
    state.on('running', () => this.renderRunning());
    state.on('keys', () => this.renderSettings());
    q(this.root, '.ft-plus').addEventListener('click', (e) => this.plusMenu(e.currentTarget as HTMLElement));
    this.modelBtn.addEventListener('click', () => this.modelMenu());
    this.modeBtn.addEventListener('click', () => this.modeMenu());
    this.picker.addEventListener('change', () => {
      this.addFiles([...(this.picker.files ?? [])]);
      this.picker.value = '';
    });
    this.root.addEventListener('dragover', (e) => e.preventDefault());
    this.root.addEventListener('drop', (e) => {
      e.preventDefault();
      this.addFiles([...(e.dataTransfer?.files ?? [])]);
    });
    state.on('settings', () => this.renderSettings());
    state.on('active', () => this.settle());
    state.on('conversations', () => this.renderSettings());
  }

  focus(): void {
    this.input.focus();
  }

  openFilePicker(): void {
    this.picker.click();
  }

  private autosize(): void {
    this.input.style.height = 'auto';
    this.input.style.height = `${Math.min(this.input.scrollHeight, 240)}px`;
    this.renderRunning();
  }

  private insertText(t: string): void {
    const start = this.input.selectionStart ?? this.input.value.length;
    const end = this.input.selectionEnd ?? start;
    const before = this.input.value.slice(0, start);
    const glue = before && !/\s$/.test(before) ? ' ' : '';
    this.input.setRangeText(glue + t, start, end, 'end');
    this.autosize();
    this.input.focus();
  }

  showError(msg: string): void {
    this.flash(msg);
  }

  private flash(msg: string): void {
    setText(this.notice, msg);
    setAttr(this.notice, 'title', msg);
    this.notice.classList.add('is-alert');
    window.clearTimeout(this.alertTimer);
    this.alertTimer = window.setTimeout(() => this.settle(), 6000);
  }

  setOffline(msg: string): void {
    if (msg === this.offline) return;
    this.offline = msg;
    if (msg) this.flash(msg);
    else this.settle();
  }

  private settle(): void {
    window.clearTimeout(this.alertTimer);
    if (this.offline) {
      setText(this.notice, this.offline);
      setAttr(this.notice, 'title', this.offline);
      return;
    }
    this.notice.classList.remove('is-alert');
    this.renderSettings();
  }

  renderRunning(): void {
    const running = this.hooks.isRunning();
    const typed = !!this.input.value.trim() || this.picks.length > 0;
    const uploading = this.files.some((f) => !f.file && !f.error);
    const stopMode = running && !typed;
    this.sendBtn.classList.toggle('is-stop', stopMode);
    setAttr(this.sendBtn, 'aria-label', stopMode ? 'Stop' : running ? 'Queue message' : 'Send');
    setAttr(this.sendBtn, 'title', stopMode ? 'Stop the reply' : running ? 'Queue (sends when the reply finishes)' : 'Send (Enter)');
    const want = stopMode ? 'stop' : 'send';
    if (this.sendBtn.dataset.icon !== want) { this.sendBtn.dataset.icon = want; this.sendBtn.innerHTML = ui(want); }
    this.sendBtn.disabled = !stopMode && (!(typed || this.files.some((f) => f.file || f.comment)) || uploading);
  }

  private slashToken(): { start: number; end: number; query: string } | null {
    const end = this.input.selectionStart ?? 0;
    if (end !== this.input.selectionEnd) return null;
    const m = /(^|\s)\/([a-z0-9-]*(?::[a-z0-9-]*)?)$/i.exec(this.input.value.slice(0, end));
    return m ? { start: end - m[2].length - 1, end, query: m[2] } : null;
  }

  private slashItems(): SlashItem[] {
    const cmd = (id: string, label: string, desc: string, icon: SlashItem['icon'], run: () => void, hint?: string): SlashItem => ({ id: `cmd:${id}`, label, desc, group: 'Commands', icon, run, hint });
    const items: SlashItem[] = [
      cmd('files', 'Add files or photos', 'Attach files from your computer', 'paperclip', () => this.openFilePicker(), `${modKey}U`),
      cmd('research', this.research ? 'Research off' : 'Research', 'Search and read many sources, then write a cited report', 'research', () => this.setResearch(!this.research)),
      cmd('doc', 'Create a document', 'The answer comes as a document you can comment on and export', 'file', () => this.setOutput(this.output === 'doc' ? null : 'doc')),
      cmd('sheet', 'Create a spreadsheet', 'The answer comes as a sheet you can export to Excel or CSV', 'file', () => this.setOutput(this.output === 'sheet' ? null : 'sheet')),
      cmd('deck', 'Create slides', 'The answer comes as a deck you can present or export', 'file', () => this.setOutput(this.output === 'deck' ? null : 'deck')),
      cmd('compact', 'Summarize earlier messages', 'Compact this chat so it can keep going', 'compress', () => {
        if (this.state.activeId) run('chat.compact', { conversationId: this.state.activeId }).catch((err) => this.flash(err instanceof Error ? err.message : String(err)));
      }),
      cmd('skills', 'Manage skills', 'Open Customize to add, write or turn off skills', 'customize', () => this.hooks.openCustomize()),
    ];
    const on = this.state.skills.filter((s) => s.enabled);
    for (const s of on.filter((x) => !x.plugin)) items.push({ id: `skill:${s.name}`, label: `/${s.name}`, desc: s.description, group: 'Skills', icon: 'skills', run: () => this.addPick(s.name) });
    for (const s of on.filter((x) => x.plugin)) items.push({ id: `skill:${s.name}`, label: `/${s.plugin}:${s.name.startsWith(`${s.plugin}-`) ? s.name.slice(`${s.plugin}-`.length) : s.name}`, desc: s.description, group: `Plugin: ${s.plugin}`, icon: 'plugin', run: () => this.addPick(s.name) });
    return items;
  }

  private syncSlash(): void {
    const tok = this.slashToken();
    if (!tok) { this.slash.close(); return; }
    if (!this.slash.isOpen) {
      closeMenus();
      this.slash.setItems(this.slashItems());
    }
    this.slash.open(tok.query);
  }

  private pickSlash(item: SlashItem): void {
    const tok = this.slashToken();
    if (tok) {
      this.input.value = this.input.value.slice(0, tok.start) + this.input.value.slice(tok.end).replace(/^\s/, '');
      this.input.setSelectionRange(tok.start, tok.start);
    }
    this.autosize();
    this.input.focus();
    item.run();
  }

  private addPick(name: string): void {
    if (!this.picks.includes(name)) {
      this.picks.push(name);
      this.renderPicks();
    }
    this.input.focus();
  }

  private removePick(name: string): void {
    this.picks = this.picks.filter((p) => p !== name);
    this.renderPicks();
    this.input.focus();
  }

  private renderPicks(): void {
    const have = new Map([...this.pickRow.querySelectorAll<HTMLElement>('[data-pick]')].map((n) => [n.dataset.pick as string, n]));
    for (const [name, node] of have) if (!this.picks.includes(name)) node.remove();
    for (const name of this.picks) {
      if (have.has(name)) continue;
      const owner = this.state.skills.find((s) => s.name === name)?.plugin;
      const shown = owner && name.startsWith(`${owner}-`) ? `${owner}:${name.slice(owner.length + 1)}` : name;
      const pill = el(`<button type="button" class="ft-pill ft-skill-pill" data-pick="${esc(name)}" title="This message uses the ${esc(shown)} skill. Click to remove it.">${ui('skills', 14)}<span>${esc(shown)}</span>${ui('close', 12)}</button>`);
      this.pickRow.appendChild(pill);
    }
    this.renderRunning();
  }

  useSkill(name: string): void {
    this.addPick(name);
  }

  addComment(c: FileComment): void {
    const name = c.path.startsWith('artifact:') ? (c.path.split('#')[1] || 'the document') : (c.path.split('/').pop() || c.path);
    this.files.push({ key: `c${++this.seq}`, name: `Comment on ${name}`, comment: c });
    this.renderFiles();
    this.renderRunning();
    this.input.focus();
  }

  dropComments(): void {
    if (!this.files.some((f) => f.comment)) return;
    this.files = this.files.filter((f) => !f.comment);
    this.renderFiles();
    this.renderRunning();
  }

  private async submit(): Promise<void> {
    if (this.slash.isOpen) this.slash.close();
    const typed = this.input.value.trim();
    const text = this.picks.length && !this.editing ? `${this.picks.map((p) => `/${p}`).join(' ')}${typed ? ` ${typed}` : ''}` : typed;
    const files = this.files.filter((f) => f.file).map((f) => f.file as FileInfo);
    const comments = this.files.filter((f) => f.comment).map((f) => f.comment as FileComment);
    if ((!text && !files.length && !comments.length) || this.files.some((f) => !f.file && !f.comment && !f.error)) return;
    if (this.editing) {
      if (!text || this.hooks.isRunning()) return;
      this.editing = false;
      this.editBar.hidden = true;
      this.input.value = '';
      this.autosize();
      await this.hooks.edit(text, this.editId);
      return;
    }
    this.input.value = '';
    const sent = this.files;
    this.files = [];
    this.renderFiles();
    sent.forEach((p) => { if (p.local) URL.revokeObjectURL(p.local); });
    if (this.picks.length) { this.picks = []; this.renderPicks(); }
    this.autosize();
    if (this.hooks.isRunning()) {
      this.queued.push({ text, files, comments });
      this.renderQueue();
      return;
    }
    const ok = await this.hooks.send(text, files, comments);
    if (!ok && text && !this.input.value) {
      this.input.value = text;
      this.autosize();
    }
  }

  nextQueued(): { text: string; files: FileInfo[]; comments: FileComment[] } | undefined {
    const next = this.queued.shift();
    this.renderQueue();
    return next;
  }

  private renderQueue(): void {
    this.queueRow.hidden = this.queued.length === 0;
    this.queueRow.innerHTML = this.queued.map((m, i) => `<div class="ft-queue-row" data-q="${i}"><span class="ft-queue-text">${esc(m.text || (m.files.length ? `${m.files.length} file(s)` : `${m.comments.length} comment(s)`))}</span>${i === 0 ? '<button type="button" class="ft-text-btn ft-queue-now">Send now</button>' : ''}<button type="button" class="ft-icon-btn ft-queue-x" aria-label="Remove from queue">${ui('close', 14)}</button></div>`).join('');
  }

  addFiles(files: File[]): void {
    for (const f of files) {
      const p: Pending = { key: `f${++this.seq}`, name: f.name, blob: f, local: URL.createObjectURL(f) };
      this.files.push(p);
      void this.upload(p, f);
    }
    this.renderFiles();
    this.renderRunning();
  }

  private async upload(p: Pending, f: File): Promise<void> {
    const form = new FormData();
    form.append('file', f, f.name);
    try {
      const res = await fetch('/api/uploads', { method: 'POST', body: form, headers: keyHeaders() });
      const body = await res.json();
      if (!res.ok || !body.ok) throw new Error(body.error || `upload failed (${res.status})`);
      p.file = body.file as FileInfo;
    } catch (e) {
      p.error = e instanceof Error ? e.message : String(e);
    }
    this.renderCard(p);
    this.renderRunning();
  }

  private renderCard(p: Pending): void {
    if (!p.card) return;
    if (p.comment) {
      p.card.classList.add('is-comment');
      setText(q(p.card, '.ft-attach-type'), 'COMMENT');
      setAttr(p.card, 'title', `${p.comment.quote ? `“${p.comment.quote.slice(0, 200)}”\n` : ''}${p.comment.note}`);
      return;
    }
    p.card.classList.toggle('is-loading', !p.file && !p.error);
    p.card.classList.toggle('is-error', !!p.error);
    const label = p.error ? 'FAILED' : p.file ? kindLabel(p.file) : 'UPLOADING';
    setText(q(p.card, '.ft-attach-type'), label);
    if (p.error) setAttr(p.card, 'title', p.error);
  }

  private shown(p: Pending): Shown {
    const b = p.blob as File;
    return { name: p.name, kind: p.file?.kind ?? guessKind(b), mime: p.file?.mime ?? b.type, size: p.file?.size ?? b.size, entries: p.file?.entries, local: p.local, blob: b };
  }

  private renderFiles(): void {
    if (this.attachRow.hidden !== (this.files.length === 0)) this.attachRow.hidden = this.files.length === 0;
    const wanted = new Set(this.files.map((p) => p.key));
    [...this.attachRow.children].forEach((c) => { if (!wanted.has((c as HTMLElement).dataset.key ?? '')) c.remove(); });
    for (const p of this.files) {
      if (!p.card) {
        p.card = el(`<div class="ft-attach" data-key="${p.key}" title="${esc(p.name)}"><span class="ft-attach-name">${esc(p.name)}</span><span class="ft-attach-type"></span><button type="button" class="ft-attach-x" aria-label="Remove ${esc(p.name)}">${ui('close', 12)}</button></div>`);
        q(p.card, '.ft-attach-x').addEventListener('click', (e) => {
          e.stopPropagation();
          this.files = this.files.filter((x) => x !== p);
          if (p.local) URL.revokeObjectURL(p.local);
          this.renderFiles();
          this.renderRunning();
        });
        if (p.blob) {
          setAttr(p.card, 'role', 'button');
          setAttr(p.card, 'tabindex', '0');
          setAttr(p.card, 'aria-label', `Preview ${p.name}`);
          preview(p.card, this.shown(p));
          const show = (): void => {
            const list = this.files.filter((x) => x.blob);
            openViewer(list.map((x) => this.shown(x)), list.indexOf(p));
          };
          p.card.addEventListener('click', show);
          p.card.addEventListener('keydown', (e) => { if (e.target === p.card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(); } });
        }
        this.attachRow.appendChild(p.card);
      }
      this.renderCard(p);
    }
  }

  private plusMenu(anchor: HTMLElement): void {
    const empty = (what: string): MenuItem[] => [{ note: `No ${what} yet` }, { label: 'Open Customize', icon: 'customize', action: () => this.hooks.openCustomize() }];
    openMenu(anchor, [
      { label: 'Add files or photos', icon: 'paperclip', hint: `${modKey}U`, action: () => this.openFilePicker() },
      {
        label: 'Skills', icon: 'skills', submenu: () => {
          const on = this.state.skills.filter((s) => s.enabled);
          if (!on.length) return empty('skills');
          return [...on.map((s) => ({ label: s.name, desc: s.description.slice(0, 90), action: () => this.useSkill(s.name) })),
            { divider: true }, { label: 'Manage skills', icon: 'customize' as const, action: () => this.hooks.openCustomize() }];
        },
      },
      {
        label: 'Connectors', icon: 'plug', submenu: () => {
          const all = this.state.connectors;
          if (!all.length) return empty('connectors');
          const off = this.connectorsOff();
          const row = (c: ConnectorInfo): MenuItem => {
            if (!c.enabled) return { label: c.name, desc: 'Disconnected: connect it in Customize', action: () => this.hooks.openCustomize() };
            if (c.status === 'needs_auth') return { label: c.name, desc: 'Sign in to use it', chip: 'Sign in', chipTone: 'warn', action: () => void signIn(c.id).catch((err) => this.flash(err instanceof Error ? err.message : String(err))) };
            return { label: c.name, desc: c.status === 'error' && c.route === 'local' ? 'Not connected' : c.route === 'api' ? 'Through Anthropic' : `${c.tools.filter((t) => t.enabled).length} tool${c.tools.filter((t) => t.enabled).length === 1 ? '' : 's'}`,
              toggle: !off.has(c.id), action: () => this.toggleConnector(c, this.connectorsOff().has(c.id)) };
          };
          return [{ note: this.state.activeId ? 'On or off for this chat' : 'On or off for the chat you start' }, ...all.map(row),
            { divider: true }, { label: 'Manage connectors', icon: 'customize' as const, action: () => this.hooks.openCustomize() }];
        },
      },
      {
        label: 'Create', icon: 'file', submenu: () => ([['doc', 'Document', 'Written section by section, with comments; Word or PDF'], ['sheet', 'Spreadsheet', 'A table you can export to Excel or CSV'],
          ['deck', 'Slides', 'A deck you can present or export to PowerPoint or PDF']] as const).map(([k, label, desc]) => ({ label, desc, checked: this.output === k, action: () => this.setOutput(this.output === k ? null : k) })),
      },
      { divider: true },
      { label: 'Research', icon: 'research', checked: this.research, action: () => this.setResearch(!this.research) },
    ], 'up');
  }

  get outputKind(): 'doc' | 'sheet' | 'deck' | 'plugin' | 'skill' | null {
    return this.output;
  }

  startSkill(name: string): void {
    this.setOutput('skill');
    this.input.value = name ? `Edit the ${name} skill: ` : 'Help me create a skill that ';
    this.autosize();
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  startPlugin(): void {
    this.setOutput('plugin');
    this.input.value = 'Help me create a plugin that ';
    this.autosize();
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  setOutput(kind: 'doc' | 'sheet' | 'deck' | 'plugin' | 'skill' | null): void {
    this.output = kind;
    const pill = q(this.root, '.ft-output-pill');
    setText(q(pill, 'span'), kind === 'doc' ? 'Document' : kind === 'sheet' ? 'Spreadsheet' : kind === 'deck' ? 'Slides' : kind === 'plugin' ? 'Create a plugin' : kind === 'skill' ? 'Skill with Claude' : '');
    if (pill.hidden === !!kind) pill.hidden = !kind;
    this.input.focus();
  }

  private modelMenu(): void {
    const s = this.state.settings;
    const model = this.state.model();
    const set = (key: keyof Settings, value: unknown) => void run('settings.set', { key, value });
    const engine = engineOf(s.model), home = engine ?? 'anthropic', who = this.state.assistant();
    const levels = this.state.levels(), effort = this.state.effort();
    const row = (m: Model, desc: string): MenuItem => ({
      label: m.name, desc, checked: m.id === (model?.id ?? s.model), chip: m.deprecated ? 'Retiring' : isNew(m) ? 'New' : undefined, chipTone: m.deprecated ? 'warn' : 'plain', action: () => set('model', m.id),
    });
    const ours = this.state.models.filter((m) => m.provider === home);
    const leads = engine ? ours.slice(0, 4) : LINES.flatMap((line) => ours.find((m) => m.line === line && !m.deprecated) ?? []);
    const items: MenuItem[] = [
      ...(leads.some((m) => m.id === (model?.id ?? s.model)) ? [] : [{ label: model?.name ?? modelName(s.model), desc: model?.description || s.model, checked: true }]),
      ...leads.map((m) => row(m, m.description)), { divider: true },
    ];
    if (levels.length) {
      items.push({
        label: 'Effort', value: EFFORT_LABEL[effort] ?? effort, submenu: () => [
          { note: 'Higher effort means more thorough answers, but takes longer and uses more tokens.' },
          ...levels.map((e) => ({
            label: EFFORT_LABEL[e] ?? e, desc: model?.effortNotes?.[e], checked: e === effort,
            chip: HEAVY.has(e) ? 'Most usage' : engine ? (e === model?.defaultEffort ? 'Default' : undefined) : e === 'medium' ? 'Recommended' : undefined,
            chipTone: HEAVY.has(e) ? 'warn' as const : 'plain' as const,
            action: () => set('effort', e),
          })),
        ],
      });
    }
    items.push({ label: 'Show thinking', desc: `Summaries of ${who}’s reasoning, above the reply`, checked: s.thinking, action: () => set('thinking', !s.thinking) });
    if (this.voice.available()) items.push({ label: 'Voice mode', desc: `${who === 'Claude' ? 'Claude' : 'FormAT'} reads each reply aloud, then listens for your answer`, checked: this.voice.on, action: () => { this.voice.toggle(); } });
    void this.hooks.checkModels(false);
    items.push({
      label: 'More models', submenu: () => [
        ...(this.state.modelError ? [{ note: `${this.state.modelSource === 'fallback' ? 'Built-in list' : 'The last list that came'}: ${this.state.modelError}` }] : []),
        ...this.state.models.filter((m) => m.provider === home).map((m) => row(m, engine ? m.description || m.id : m.id)),
        { divider: true },
        { label: 'Check for new models', desc: modelsFrom(this.state), icon: 'retry' as const, action: () => void this.hooks.checkModels(true).then(() => this.modelMenu()) },
      ],
    });
    const others = [...new Set(this.state.models.filter((m) => m.provider !== home).map((m) => m.provider))];
    for (const p of others) {
      const ms = this.state.models.filter((m) => m.provider === p);
      items.push({
        label: ms[0]?.providerName ?? p, submenu: () => ms.map((m) => ({ label: m.name, desc: m.id, checked: m.id === s.model, action: () => set('model', m.id) })),
      });
    }
    const chosen = s.chatEngine ?? 'auto';
    const ways: Array<[ChatEngine, string, string]> = [
      ['claude-code', 'Claude Code', 'Your Claude plan, through the claude program'],
      ['codex', 'Codex', 'Your ChatGPT plan or OpenAI key, through the codex program'],
      ['antigravity', 'Antigravity', 'Your Google account, through the agy program'],
      ['auto', 'Automatic', 'Your API key when set, otherwise Claude Code'],
      ['api', 'Anthropic API key', 'Billed to your API key'],
    ];
    items.push({ divider: true }, {
      label: 'Answer through', value: chosen in ENGINE_NAMES ? ENGINE_NAMES[chosen as Engine] : chosen === 'api' ? 'API key' : 'Automatic', submenu: () => [
        ...ways.map(([id, label, desc]): MenuItem => {
          const missing = id in ENGINE_NAMES && !this.state.keys[id]?.set;
          return { label, desc: missing ? 'Not installed: set it up in Settings, Agent' : desc, checked: chosen === id, action: () => { if (missing) this.hooks.openAgent(); else set('chatEngine', id); } };
        }),
        { divider: true }, { label: 'Agent settings...', icon: 'settings' as const, action: () => this.hooks.openAgent() },
      ],
    });
    if (!this.state.anthropicKey && !engine) items.push({ divider: true }, { label: 'Add an API key', icon: 'key', action: () => this.hooks.openKeys() });
    openMenu(this.modelBtn, items, 'up');
  }

  private modeMenu(): void {
    const chat = this.state.activeId;
    const chatOn = !!chat && !!this.state.conversations.get(chat)?.allow_all;
    openMenu(this.modeBtn, [...MODES.map(([id, label, desc]) => ({
      label, desc, checked: this.state.settings.permissionMode === id, icon: 'shield' as const,
      action: () => void run('settings.set', { key: 'permissionMode', value: id }),
    })), ...(chat ? [{ divider: true }, {
      label: 'Allow for this chat', desc: 'Every tool in this chat runs without asking; other chats keep the mode above', checked: chatOn, icon: 'shield' as const,
      action: () => void run('conversation.allowAll', { id: chat, on: !chatOn }),
    }] : [])], 'up');
  }

  renderSettings(): void {
    const s = this.state.settings;
    const model = this.state.model();
    const name = model?.name ?? modelName(s.model);
    setText(q(this.modelBtn, '.ft-model-name'), name);
    const effort = this.state.effort();
    setText(q(this.modelBtn, '.ft-model-effort'), EFFORT_LABEL[effort] ?? effort);
    const mode = MODES.find(([id]) => id === s.permissionMode);
    const chatOn = s.permissionMode === 'ask' && !!this.state.activeId && !!this.state.conversations.get(this.state.activeId)?.allow_all;
    setText(this.modeBtn, chatOn ? 'Chat allowed' : mode ? mode[1] : s.permissionMode);
    const tone = chatOn ? 'chat' : s.permissionMode;
    if (this.modeBtn.dataset.mode !== tone) this.modeBtn.dataset.mode = tone;
    if (this.notice.classList.contains('is-alert')) return;
    const via = this.state.route();
    const line = via === 'api' ? `${name} through the Anthropic API can make mistakes.` : via ? `${name} through ${ENGINE_NAMES[via]} can make mistakes.`
      : engineOf(s.model) ? `${this.state.assistant()} is not installed: set it up in Settings, Agent.` : 'Add an Anthropic API key in Settings, or install Claude Code, Codex or Antigravity.';
    setText(this.notice, line);
    setAttr(this.notice, 'title', line);
  }
}
