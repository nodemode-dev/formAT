import type { AppState } from '../state/app-state';
import { el, esc, readPref, setAttr, setText, writePref } from './dom';
import { ui } from './icons-ft';
import { openChatWindow } from './desktop-windows';

const PREF = 'format-chat-tabs';
const NEW = 'new';

export interface ChatTabHooks {
  openChat: (id: string) => void;
  newChat: () => void;
  forget?: (id: string) => void;
}

export class ChatTabs {
  readonly root: HTMLElement;
  private list: HTMLElement;
  private tabs: string[];
  private current = NEW;
  private nodes = new Map<string, HTMLElement>();
  private loaded = false;

  constructor(private state: AppState, private hooks: ChatTabHooks) {
    this.root = el(`<div class="ft-tabs" role="tablist" aria-label="Open chats"><div class="ft-tabs-list"></div>
      <button type="button" class="ft-tabs-add" title="New chat tab" aria-label="New chat tab">${ui('plus', 14)}</button></div>`);
    this.list = this.root.querySelector('.ft-tabs-list') as HTMLElement;
    let saved: unknown = [];
    try { saved = JSON.parse(readPref(PREF, '[]')); } catch { saved = []; }
    this.tabs = Array.isArray(saved) ? saved.filter((t): t is string => typeof t === 'string' && !!t).slice(0, 30) : [];
    if (!this.tabs.includes(NEW)) this.tabs.push(NEW);
    this.root.querySelector('.ft-tabs-add')?.addEventListener('click', () => this.addNew());
    this.list.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const tab = target.closest<HTMLElement>('[data-tab]');
      if (!tab) return;
      if (target.closest('.ft-tab-close')) { this.close(tab.dataset.tab as string); return; }
      this.go(tab.dataset.tab as string);
    });
    this.list.addEventListener('auxclick', (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (tab && e.button === 1) { e.preventDefault(); this.close(tab.dataset.tab as string); }
    });
    state.on('active', () => this.follow());
    state.on('conversations', () => this.prune());
    state.on('running', () => this.paint());
    this.paint();
  }

  restore(): void {
    const opened = /(?:^#|&)open=([A-Za-z0-9_-]{4,80})(?:&|$)/.exec(location.hash);
    if (opened) {
      history.replaceState(history.state, '', location.pathname + location.search);
      this.hooks.openChat(opened[1]);
    }
  }

  key(e: KeyboardEvent): boolean {
    const mod = e.metaKey || e.ctrlKey;
    if (e.ctrlKey && e.key === 'Tab') { this.step(e.shiftKey ? -1 : 1); return true; }
    if (!mod || e.altKey) return false;
    const k = e.key.toLowerCase();
    if (/^[1-9]$/.test(k) && !e.shiftKey) {
      const n = Number(k);
      const id = n === 9 ? this.tabs[this.tabs.length - 1] : this.tabs[n - 1];
      if (id) this.go(id);
      return !!id;
    }
    return false;
  }

  openInWindow(id: string): void {
    openChatWindow(id, this.state.conversations.get(id)?.title || 'FormAT');
  }

  run(action: 'new' | 'close' | 'next' | 'prev' | 'window'): void {
    if (action === 'new') this.addNew();
    else if (action === 'close') this.close(this.current);
    else if (action === 'next') this.step(1);
    else if (action === 'prev') this.step(-1);
    else if (this.current !== NEW) this.openInWindow(this.current);
  }

  private go(id: string): void {
    if (id === NEW) this.hooks.newChat();
    else this.hooks.openChat(id);
  }

  private addNew(): void {
    if (!this.tabs.includes(NEW)) this.tabs.splice(this.tabs.indexOf(this.current) + 1, 0, NEW);
    this.hooks.newChat();
  }

  private step(by: number): void {
    const at = this.tabs.indexOf(this.current);
    const next = this.tabs[(at + by + this.tabs.length) % this.tabs.length];
    if (next && next !== this.current) this.go(next);
  }

  private close(id: string): void {
    const at = this.tabs.indexOf(id);
    if (at < 0) return;
    if (this.state.conversations.get(id)?.incognito) this.hooks.forget?.(id);
    this.tabs.splice(at, 1);
    if (!this.tabs.length) this.tabs = [NEW];
    if (id === this.current) {
      const next = this.tabs[Math.min(at, this.tabs.length - 1)];
      this.current = '';
      this.go(next);
    }
    this.save();
    this.paint();
  }

  private follow(): void {
    const id = this.state.activeId ?? NEW;
    if (!this.tabs.includes(id)) {
      const at = this.tabs.indexOf(this.current);
      if (id !== NEW && this.current === NEW && at >= 0) this.tabs[at] = id;
      else this.tabs.splice(at < 0 ? this.tabs.length : at + 1, 0, id);
    }
    this.current = id;
    this.save();
    this.paint();
  }

  private prune(): void {
    if (!this.state.conversations.size && !this.loaded) return;
    this.loaded = true;
    const kept = this.tabs.filter((t) => t === NEW || this.state.conversations.has(t));
    if (kept.length !== this.tabs.length) {
      this.tabs = kept.length ? kept : [NEW];
      this.save();
    }
    this.paint();
  }

  private save(): void {
    writePref(PREF, JSON.stringify(this.tabs.filter((t) => t !== NEW || this.tabs.length === 1)));
  }

  private paint(): void {
    for (const [id, node] of this.nodes) {
      if (!this.tabs.includes(id)) { node.remove(); this.nodes.delete(id); }
    }
    this.tabs.forEach((id, i) => {
      let node = this.nodes.get(id);
      if (!node) {
        node = el(`<div class="ft-tab" role="tab" data-tab="${esc(id)}"><span class="ft-tab-dot" aria-hidden="true"></span><span class="ft-tab-title"></span>
          <button type="button" class="ft-tab-close" aria-label="Close tab" title="Close tab">${ui('close', 12)}</button></div>`);
        this.nodes.set(id, node);
      }
      if (this.list.children[i] !== node) this.list.insertBefore(node, this.list.children[i] ?? null);
      const title = id === NEW ? 'New chat' : (this.state.conversations.get(id)?.title || 'Chat');
      setText(node.querySelector('.ft-tab-title') as HTMLElement, title);
      setAttr(node, 'title', title);
      setAttr(node, 'aria-selected', String(id === this.current));
      setAttr(node, 'data-working', this.state.running.has(id) ? '1' : null);
    });
  }
}
