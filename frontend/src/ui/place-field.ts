import { findPlace, type Place } from '../weather/local';
import { el, q, setAttr, setText } from './dom';
import { MENU_PAD } from './menu-fit';

const ROWS = 8;
const PAUSE = 70;
const LIST = 'ft-place-list';

export class PlaceField {
  private readonly pop = el(`<div class="ft-dd-pop ft-place-pop" id="${LIST}" role="listbox" aria-label="Towns" hidden></div>`);
  private readonly rows: HTMLButtonElement[];
  private found: Place[] = [];
  private chosen: Place | null = null;
  private asked = '';
  private at = 0;
  private seq = 0;
  private timer = 0;
  private eager = false;

  constructor(private readonly input: HTMLInputElement, private readonly say: (text: string) => void, private readonly pick: (place: Place) => void) {
    this.rows = Array.from({ length: ROWS }, (_, i) => el<HTMLButtonElement>(`<button type="button" class="ft-dd-item" id="${LIST}-${i}" role="option" tabindex="-1" hidden><span><b></b><span></span></span></button>`));
    this.pop.append(...this.rows);
    document.getElementById('overlay-root')?.appendChild(this.pop);
    this.rows.forEach((row, i) => {
      row.addEventListener('pointerenter', () => this.mark(i));
      row.addEventListener('click', () => this.take(i));
    });
    this.pop.addEventListener('pointerdown', (e) => e.preventDefault());
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { this.eager = false; window.clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.look(), PAUSE); });
    input.addEventListener('keydown', (e) => this.key(e));
    input.addEventListener('blur', () => { this.close(); this.rest(); });
    window.addEventListener('resize', () => this.close());
    document.addEventListener('scroll', (e) => { if (e.target !== input && (e.target as Node).contains(input)) this.close(); }, { capture: true, passive: true });
  }

  show(place: Place | null): void {
    this.chosen = place;
    if (document.activeElement !== this.input || this.input.value === '') this.rest();
  }

  private get isOpen(): boolean { return !this.pop.hidden; }

  private rest(): void {
    const name = this.chosen?.name ?? '';
    if (this.input.value !== name) this.input.value = name;
    this.say(this.chosen ? `Sent to MET Norway: ${this.chosen.lat}, ${this.chosen.lon}` : '');
  }

  private async look(): Promise<void> {
    const text = this.input.value.trim(), seq = ++this.seq;
    if (!text) { this.close(); this.say(''); return; }
    try {
      const { matches, note } = await findPlace(text);
      if (seq !== this.seq || document.activeElement !== this.input) return;
      this.found = matches.slice(0, ROWS);
      this.asked = text;
      this.say(note ? `${note}.` : '');
      if (this.eager && this.found.length && !note) this.take(0); else this.fill();
    } catch (e) {
      if (seq === this.seq) this.say(e instanceof Error ? e.message : String(e));
    }
  }

  private fill(): void {
    if (!this.found.length) { this.hide(); return; }
    this.rows.forEach((row, i) => {
      const place = this.found[i];
      if (row.hidden === !!place) row.hidden = !place;
      if (!place) return;
      const cut = place.name.search(/, (?!D\.C\.|-?\d)/), name = cut < 0 ? place.name : place.name.slice(0, cut);
      setText(q(row, 'b'), name);
      setText(q(row, 'b + span'), place.name.slice(name.length));
    });
    this.mark(0);
    if (this.isOpen) return;
    const r = (this.input.parentElement ?? this.input).getBoundingClientRect(), most = ROWS * 30 + 14, below = window.innerHeight - r.bottom - MENU_PAD * 2;
    const up = below < most && r.top > below;
    this.pop.style.left = `${Math.round(r.left)}px`;
    this.pop.style.width = `${Math.round(r.width)}px`;
    this.pop.style.top = up ? 'auto' : `${Math.round(r.bottom + MENU_PAD)}px`;
    this.pop.style.bottom = up ? `${Math.round(window.innerHeight - r.top + MENU_PAD)}px` : 'auto';
    this.pop.style.maxHeight = `${Math.round(up ? r.top - MENU_PAD * 2 : below)}px`;
    this.pop.hidden = false;
    setAttr(this.input, 'aria-expanded', 'true');
  }

  private close(): void {
    window.clearTimeout(this.timer);
    this.seq++;
    this.eager = false;
    this.hide();
  }

  private hide(): void {
    if (!this.isOpen) return;
    this.pop.hidden = true;
    setAttr(this.input, 'aria-expanded', 'false');
    setAttr(this.input, 'aria-activedescendant', null);
  }

  private mark(at: number): void {
    this.at = at;
    this.rows.forEach((row, i) => {
      row.classList.toggle('is-picked', i === at);
      setAttr(row, 'aria-selected', String(i === at));
    });
    setAttr(this.input, 'aria-activedescendant', this.rows[at].id);
    this.rows[at].scrollIntoView({ block: 'nearest' });
  }

  private take(at: number): void {
    const place = this.found[at];
    if (!place) return;
    this.close();
    this.chosen = place;
    this.rest();
    this.input.select();
    this.pick(place);
  }

  private key(e: KeyboardEvent): void {
    if (e.isComposing) return;
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Escape' && this.isOpen) {
      e.preventDefault();
      e.stopPropagation();
      this.close();
      this.rest();
      this.input.select();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const text = this.input.value.trim();
      if (this.isOpen && text === this.asked) { this.take(this.at); return; }
      this.eager = text !== (this.chosen?.name ?? '');
      if (this.eager) { window.clearTimeout(this.timer); void this.look(); }
    } else if (step) {
      e.preventDefault();
      this.eager = false;
      if (this.isOpen) this.mark((this.at + step + this.found.length) % this.found.length); else if (this.input.value.trim()) void this.look();
    }
  }
}
