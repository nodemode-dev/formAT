import { run } from '../engine-client/api';
import { el, esc, q, setAttr, setText } from './dom';
import { ui } from './icons-ft';

interface FormApp { id: string; name: string; folder?: string; command?: string; port?: number; started: boolean; listening: boolean; url: string | null; folderHint?: string; portal?: string | null }

export class AppsPane {
  readonly root: HTMLElement;
  private pick: HTMLSelectElement;
  private startBtn: HTMLButtonElement;
  private frame: HTMLIFrameElement;
  private msg: HTMLElement;
  private pop: HTMLAnchorElement;
  private apps: FormApp[] = [];
  private shown = '';

  constructor(private onClose: () => void) {
    this.root = el(`<aside class="ft-apps" aria-label="Form apps">
      <div class="ft-art-head">
        <select class="ft-art-ver ft-apps-pick" aria-label="App"></select>
        <button type="button" class="ft-btn ft-apps-start">Start</button>
        <span class="ft-art-spacer"></span>
        <a class="ft-icon-btn ft-apps-pop" target="_blank" rel="noopener" title="Open in a new tab" aria-label="Open in a new tab">${ui('external', 16)}</a>
        <button type="button" class="ft-icon-btn ft-apps-close" title="Close" aria-label="Close the app">${ui('close', 16)}</button>
      </div>
      <div class="ft-art-body">
        <iframe class="ft-art-frame is-front ft-apps-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads" referrerpolicy="no-referrer" title="Form app"></iframe>
        <p class="ft-art-msg ft-apps-msg" hidden></p>
      </div>
    </aside>`);
    this.pick = q<HTMLSelectElement>(this.root, '.ft-apps-pick');
    this.startBtn = q<HTMLButtonElement>(this.root, '.ft-apps-start');
    this.frame = q<HTMLIFrameElement>(this.root, '.ft-apps-frame');
    this.msg = q(this.root, '.ft-apps-msg');
    this.pop = q<HTMLAnchorElement>(this.root, '.ft-apps-pop');
    q(this.root, '.ft-apps-close').addEventListener('click', () => this.onClose());
    this.pick.addEventListener('change', () => this.paint());
    this.startBtn.addEventListener('click', () => void this.toggle());
  }

  async show(): Promise<void> {
    const got = await run<{ apps: FormApp[] }>('apps.list').catch(() => ({ apps: [] as FormApp[] }));
    this.apps = got.apps;
    const opts = this.apps.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}${a.listening ? '' : ' (stopped)'}</option>`).join('');
    if (this.pick.dataset.opts !== opts) {
      const keep = this.pick.value;
      this.pick.dataset.opts = opts;
      this.pick.innerHTML = opts;
      if (keep && this.apps.some((a) => a.id === keep)) this.pick.value = keep;
      else { const live = this.apps.find((a) => a.listening); if (live) this.pick.value = live.id; }
    }
    this.paint();
  }

  async openChat(conversationId: string): Promise<void> {
    this.say('Starting FormSubstrate on this chat\'s folder...');
    try {
      await run('apps.openChat', { conversationId });
    } catch (err) {
      await this.show();
      this.say(err instanceof Error ? err.message : String(err));
      return;
    }
    await this.show();
    if (this.apps.some((a) => a.id === 'formsubstrate') && this.pick.value !== 'formsubstrate') { this.pick.value = 'formsubstrate'; this.paint(); }
  }

  hide(): void {
    if (this.shown) { this.shown = ''; this.frame.src = 'about:blank'; }
  }

  private current(): FormApp | undefined {
    return this.apps.find((a) => a.id === this.pick.value);
  }

  private say(text: string): void {
    setText(this.msg, text);
    if (this.msg.hidden === !!text) this.msg.hidden = !text;
  }

  private paint(): void {
    const a = this.current();
    setText(this.startBtn, a?.started ? 'Stop' : 'Start');
    const url = a && a.listening ? a.url : null;
    setAttr(this.pop, 'href', url);
    if (!a) { this.say('No Form apps yet. Set one up with Customize or ask Claude: "start FormCite beside the chat".'); return; }
    if (!url) { this.say(a.folder || a.portal ? `${a.name} is not running. Start runs ${a.portal ? 'the copy FormPortal installed' : 'it here without its own window'}.` : `${a.name} needs its folder: ask Claude to set it up, or run apps.set with its folder (${a.folderHint ?? 'where its launcher is'}).`); }
    else this.say('');
    const want = url ?? '';
    if (want !== this.shown) { this.shown = want; this.frame.src = want || 'about:blank'; }
  }

  private async toggle(): Promise<void> {
    const a = this.current();
    if (!a) return;
    this.say(a.started ? `Stopping ${a.name}...` : `Starting ${a.name}...`);
    try {
      await run(a.started ? 'apps.stop' : 'apps.start', { id: a.id });
    } catch (err) {
      this.say(err instanceof Error ? err.message : String(err));
      return;
    }
    await this.show();
  }
}
