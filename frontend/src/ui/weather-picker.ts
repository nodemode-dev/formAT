import { FALLING, kindOf, levelFree, levelName, LEVELS, MODES, onSky, readChoice, readSky, sayChoice, setChoice, setLevel, type Choice, type Kind, type Level } from '../weather/choice';
import { localNow } from '../weather/local';
import { el, esc, q, setAttr, setText } from './dom';
import { ui } from './icons-ft';
import { closeMenus } from './menu';
import { barFloor, menuCap } from './menu-fit';

const GAP = 6;
const EDGE = 8;

const tile = (w: Kind<Choice>, wide: boolean): string => `<button type="button" class="ft-wx-tile${wide ? ' is-wide' : ''}" role="radio" aria-checked="false" tabindex="-1" data-pick="${w.id}"><span class="ft-wx-icon">${ui(w.icon, wide ? 16 : 22)}</span><span class="ft-wx-name">${esc(w.short)}</span></button>`;

export class WeatherPicker {
  private readonly root: HTMLElement;
  private readonly tiles: HTMLButtonElement[];
  private readonly steps: HTMLButtonElement[];
  private readonly say: HTMLElement;
  private readonly name: HTMLElement;
  private readonly text: HTMLElement;
  private readonly head: HTMLElement;
  private readonly place: HTMLButtonElement;
  private readonly spoken: HTMLElement;
  private anchor: HTMLElement | null = null;
  private back: HTMLElement | null = null;
  private over: Choice | null = null;

  constructor(private readonly choosePlace: () => void) {
    this.root = el(`<div class="ft-wx" role="dialog" aria-label="Weather in chats" hidden>
      <div class="ft-wx-grid" role="radiogroup" aria-label="What falls">${MODES.map((m) => tile(m, true)).join('')}${FALLING.map((w) => tile(w, false)).join('')}</div>
      <div class="ft-wx-say"><div class="ft-wx-head"><b></b><span>Data from MET Norway</span><button type="button" class="ft-wx-place"></button></div><p class="ft-wx-text"></p></div>
      <div class="ft-wx-levels" role="radiogroup" aria-label="How much">${LEVELS.map((l) => `<button type="button" class="ft-wx-level" role="radio" aria-checked="false" tabindex="-1" data-level="${l.id}"><span></span></button>`).join('')}</div>
      <span class="ft-wx-spoken" role="status"></span>
    </div>`);
    this.tiles = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.ft-wx-tile'));
    this.steps = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.ft-wx-level'));
    this.say = q(this.root, '.ft-wx-say');
    this.name = q(this.root, '.ft-wx-head b');
    this.text = q(this.root, '.ft-wx-text');
    this.head = q(this.root, '.ft-wx-head');
    this.place = q<HTMLButtonElement>(this.root, '.ft-wx-place');
    this.spoken = q(this.root, '.ft-wx-spoken');
    this.bind();
    (document.getElementById('overlay-root') as HTMLElement).appendChild(this.root);
    onSky(() => { if (this.isOpen) this.paint(); });
  }

  get isOpen(): boolean { return !this.root.hidden; }

  toggle(anchor: HTMLElement): void {
    if (this.isOpen) this.close(true); else this.open(anchor);
  }

  open(anchor: HTMLElement): void {
    if (this.isOpen) return;
    closeMenus();
    this.anchor = anchor;
    this.back = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    this.over = null;
    this.paint();
    setText(this.spoken, '');
    const r = anchor.getBoundingClientRect(), shown = r.width > 0, floor = Math.max(EDGE, barFloor());
    const top = shown ? r.bottom + GAP : Math.max(floor, document.querySelector('.ft-topbar')?.getBoundingClientRect().bottom ?? 0) + GAP;
    this.root.style.top = `${Math.round(top)}px`;
    this.root.style.right = `${Math.round(shown ? Math.max(EDGE, window.innerWidth - r.right) : EDGE)}px`;
    this.root.style.maxHeight = `${Math.max(menuCap(top), window.innerHeight - top - EDGE)}px`;
    this.root.hidden = false;
    setAttr(anchor, 'aria-expanded', 'true');
    this.tiles.find((t) => t.tabIndex === 0)?.focus({ preventScroll: true });
  }

  close(refocus = false): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    if (this.anchor) setAttr(this.anchor, 'aria-expanded', 'false');
    const to = this.anchor?.offsetParent ? this.anchor : this.back;
    if (refocus && to?.isConnected) to.focus();
    this.anchor = this.back = null;
  }

  private bind(): void {
    this.root.addEventListener('click', (e) => {
      const at = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (at?.dataset.pick) this.pick(at.dataset.pick as Choice);
      else if (at?.dataset.level) this.amount(at.dataset.level as Level);
      else if (at === this.place) { this.close(true); this.choosePlace(); }
    });
    for (const t of this.tiles) {
      const id = t.dataset.pick as Choice;
      t.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') this.look(id); });
      t.addEventListener('focus', () => { if (t.matches(':focus-visible')) this.look(id); });
    }
    q(this.root, '.ft-wx-grid').addEventListener('pointerleave', () => {
      const at = document.activeElement as HTMLElement | null;
      this.look(at?.matches('.ft-wx-tile:focus-visible') ? at.dataset.pick as Choice : null);
    });
    q(this.root, '.ft-wx-levels').addEventListener('focusin', () => this.look(null));
    this.root.addEventListener('keydown', (e) => this.key(e));
    this.root.addEventListener('focusout', (e) => {
      const to = e.relatedTarget;
      if (to instanceof Node && !this.root.contains(to) && to !== this.anchor) this.close();
    });
    document.addEventListener('pointerdown', (e) => {
      const t = e.target as Node;
      if (this.isOpen && !this.root.contains(t) && !this.anchor?.contains(t)) this.close();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopPropagation();
      this.close(true);
    }, true);
    window.addEventListener('resize', () => this.close());
  }

  private pick(id: Choice): void {
    this.over = null;
    if (id === readChoice()) this.paint(); else setChoice(id);
    this.speak();
  }

  private amount(level: Level): void {
    setLevel(level);
    this.speak();
  }

  private speak(): void {
    const choice = readChoice(), { weather, level } = readSky();
    setText(this.spoken, `${kindOf(choice).short}: ${sayChoice(choice)}${levelFree(choice) ? `, ${levelName(weather, level)}` : ''}`);
  }

  private look(id: Choice | null): void {
    if (this.over === id) return;
    this.over = id;
    this.describe();
  }

  private describe(): void {
    const chosen = readChoice(), id = this.over ?? chosen, kind = kindOf(id), local = id === 'local' && chosen === 'local';
    const line = id === chosen ? sayChoice(id) : kind.desc, known = !!localNow()?.place;
    setText(this.name, kind.label.split(',')[0]);
    setText(this.text, line.charAt(0).toUpperCase() + line.slice(1));
    setAttr(this.say, 'title', line.length > 90 ? line : null);
    setText(this.place, known ? 'Change place' : 'Choose a place');
    setAttr(this.head, 'data-on', local && localNow() ? known ? 'data' : 'ask' : null);
  }

  private paint(): void {
    const choice = readChoice(), { weather, level } = readSky(), free = levelFree(choice);
    const had = this.tiles.find((t) => t === document.activeElement);
    for (const t of this.tiles) {
      const id = t.dataset.pick as Choice, on = id === choice;
      setAttr(t, 'aria-checked', String(on));
      setAttr(t, 'data-now', !on && id === weather && id !== 'off' ? '' : null);
      setAttr(t, 'aria-label', `${kindOf(id).label}: ${on ? sayChoice(id) : kindOf(id).desc}`);
      t.tabIndex = (had ? t === had : on) ? 0 : -1;
    }
    for (const s of this.steps) {
      const id = s.dataset.level as Level, on = id === level;
      setText(s.firstElementChild as HTMLElement, levelName(weather, id));
      setAttr(s, 'aria-checked', String(on));
      if (s.disabled === free) s.disabled = !free;
      s.tabIndex = on ? 0 : -1;
    }
    setAttr(this.root, 'data-falls', weather === 'off' ? null : '');
    this.describe();
  }

  private key(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const at = document.activeElement as HTMLButtonElement;
    if (e.key === 'Tab') { this.tab(e); return; }
    if (e.key === 'Enter' || e.key === ' ') { if (e.repeat) e.preventDefault(); return; }
    const group = this.tiles.includes(at) ? this.tiles : this.steps.includes(at) ? this.steps : null;
    if (!group) return;
    const i = group.indexOf(at), n = group.length;
    const to = e.key === 'ArrowRight' ? group[(i + 1) % n] : e.key === 'ArrowLeft' ? group[(i + n - 1) % n] : e.key === 'Home' ? group[0] : e.key === 'End' ? group[n - 1]
      : e.key === 'ArrowDown' ? this.beside(at, 1) : e.key === 'ArrowUp' ? this.beside(at, -1) : null;
    if (!to && !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!to || to === at) return;
    if (this.tiles.includes(to)) for (const t of this.tiles) t.tabIndex = t === to ? 0 : -1;
    to.focus({ preventScroll: true });
  }

  private beside(from: HTMLElement, way: 1 | -1): HTMLButtonElement | null {
    const all = [...this.tiles, ...this.steps.filter((s) => !s.disabled)].map((node) => ({ node, box: node.getBoundingClientRect() }));
    const own = from.getBoundingClientRect(), mid = (b: DOMRect): number => b.left + b.width / 2;
    const ahead = all.filter((a) => way * (a.box.top - own.top) > 4);
    if (!ahead.length) return null;
    const row = way * Math.min(...ahead.map((a) => way * a.box.top));
    return ahead.filter((a) => Math.abs(a.box.top - row) < 4).sort((a, b) => Math.abs(mid(a.box) - mid(own)) - Math.abs(mid(b.box) - mid(own)))[0].node;
  }

  private tab(e: KeyboardEvent): void {
    const stops = Array.from(this.root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter((b) => b.tabIndex >= 0 && b.getClientRects().length > 0);
    const i = stops.indexOf(document.activeElement as HTMLButtonElement);
    if (!stops.length) return;
    e.preventDefault();
    stops[(i + (e.shiftKey ? stops.length - 1 : 1)) % stops.length].focus({ preventScroll: true });
  }
}
