import { el, q, readPref, setAttr, writePref } from './dom';
import { ui } from './icons-ft';

const KEY = 'format.sidebarWidth';
const MIN = 220, MAX = 420, DEFAULT = 288, COLLAPSE = 140;

export class SidebarSeam {
  readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly tab: HTMLButtonElement;
  private width = DEFAULT;

  constructor(private readonly toggle: (open: boolean) => void) {
    this.root = el(`<div class="ft-seam">
      <div class="ft-seam-bar" role="separator" aria-orientation="vertical" aria-label="Resize the sidebar" tabindex="0" aria-valuemin="${MIN}" aria-valuemax="${MAX}" title="Drag to resize, double-click to reset"></div>
      <button type="button" class="ft-seam-tab">${ui('chevronLeft', 14)}</button>
    </div>`);
    this.bar = q(this.root, '.ft-seam-bar');
    this.tab = q(this.root, '.ft-seam-tab');
    this.paint(parseFloat(readPref(KEY, `${DEFAULT}`)) || DEFAULT);
    this.sync();
    this.tab.addEventListener('click', () => this.toggle(!this.isOpen()));
    this.bar.addEventListener('pointerdown', (e) => this.drag(e));
    this.bar.addEventListener('dblclick', () => { this.paint(DEFAULT); this.save(); });
    this.bar.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 32 : 8;
      const to = e.key === 'ArrowRight' ? this.width + step : e.key === 'ArrowLeft' ? this.width - step : e.key === 'Home' ? MIN : e.key === 'End' ? MAX : e.key === 'Enter' ? DEFAULT : NaN;
      if (Number.isNaN(to)) return;
      e.preventDefault();
      this.paint(to);
      this.save();
    });
  }

  sync(): void {
    const say = this.isOpen() ? 'Fold the sidebar to icons' : 'Show the sidebar';
    setAttr(this.tab, 'title', say);
    setAttr(this.tab, 'aria-label', say);
    setAttr(this.tab, 'aria-expanded', String(this.isOpen()));
  }

  private isOpen(): boolean { return document.documentElement.dataset.ftSidebar !== 'rail'; }

  private paint(to: number): void {
    this.width = Math.round(Math.max(MIN, Math.min(MAX, to)));
    const px = `${this.width}px`, style = document.documentElement.style;
    if (style.getPropertyValue('--ft-sidebar-w') !== px) style.setProperty('--ft-sidebar-w', px);
    setAttr(this.bar, 'aria-valuenow', String(this.width));
  }

  private save(): void { writePref(KEY, String(this.width)); }

  private drag(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    const bar = this.bar, x0 = e.clientX, start = this.width, root = document.documentElement;
    bar.setPointerCapture(e.pointerId);
    root.classList.add('is-seam-drag');
    const end = (): void => {
      root.classList.remove('is-seam-drag');
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      this.save();
    };
    const move = (ev: PointerEvent): void => {
      const raw = start + ev.clientX - x0;
      if (raw < COLLAPSE) { this.paint(start); end(); this.toggle(false); return; }
      this.paint(raw);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }
}
