import { el, q, setAttr } from './dom';
import { ui } from './icons-ft';
import { isDesktop } from './native-menu';

type Edge = 'North' | 'South' | 'East' | 'West' | 'NorthEast' | 'NorthWest' | 'SouthEast' | 'SouthWest';
interface Win {
  minimize(): Promise<void>; toggleMaximize(): Promise<void>; close(): Promise<void>; isMaximized(): Promise<boolean>;
  setDecorations(on: boolean): Promise<void>; startDragging(): Promise<void>; startResizeDragging(edge: Edge): Promise<void>;
}

const EDGES: readonly Edge[] = ['North', 'South', 'East', 'West', 'NorthEast', 'NorthWest', 'SouthEast', 'SouthWest'];
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
let desktopOn = false;
const PRESSABLE = 'button, a, input, textarea, select, [role="button"], [role="tab"], [data-cmd], .ft-menubar, .ft-tabs-list';

export const wantsCustomTitleBar = (): boolean => isDesktop() && !/Mac/.test(navigator.platform);
export const onLinux = (): boolean => /Linux/.test(navigator.platform) && !/Android/.test(navigator.userAgent);

function invoker(): Invoke | null {
  const internals = (window as unknown as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__;
  return typeof internals?.invoke === 'function' ? internals.invoke : null;
}

export function desktopTitlebar(): boolean {
  return onLinux() && desktopOn;
}

async function loadDesktopTitlebar(): Promise<void> {
  const invoke = invoker();
  if (invoke && onLinux()) desktopOn = (await invoke('titlebar_get').catch(() => false)) === true;
}

export function setDesktopTitlebar(on: boolean): void {
  desktopOn = on;
  void invoker()?.('titlebar_set', { desktop: on }).catch(() => undefined);
}

function current(): Win | null {
  const api = (window as unknown as { __TAURI__?: { window?: { getCurrentWindow(): Win } } }).__TAURI__?.window;
  return api ? api.getCurrentWindow() : null;
}

export class CaptionButtons {
  private readonly box: HTMLElement;
  private readonly max: HTMLButtonElement;
  private readonly edges: HTMLElement;
  private on = false;
  private maximized: boolean | null = null;

  constructor(private readonly bar: HTMLElement, drags: HTMLElement[]) {
    this.box = el(`<div class="ft-captions" hidden>
      <button type="button" class="ft-caption-btn" data-cap="min" aria-label="Minimise" title="Minimise">${ui('capMin', 16)}</button>
      <button type="button" class="ft-caption-btn" data-cap="max" aria-label="Maximise" title="Maximise">${ui('capMax', 16)}</button>
      <button type="button" class="ft-caption-btn is-close" data-cap="close" aria-label="Close" title="Close">${ui('close', 16)}</button>
    </div>`);
    this.max = q<HTMLButtonElement>(this.box, '[data-cap="max"]');
    this.box.addEventListener('click', (e) => {
      const cap = (e.target as HTMLElement).closest<HTMLElement>('[data-cap]')?.dataset.cap;
      if (cap === 'min') void current()?.minimize().catch(() => undefined);
      if (cap === 'max') void current()?.toggleMaximize().catch(() => undefined);
      if (cap === 'close') void current()?.close().catch(() => undefined);
    });
    this.bar.appendChild(this.box);
    this.edges = el(`<div class="ft-resize-edges" hidden>${EDGES.map((d) => `<div class="ft-resize-edge" data-edge="${d}"></div>`).join('')}</div>`);
    this.edges.addEventListener('pointerdown', (e) => {
      const edge = (e.target as HTMLElement).dataset.edge as Edge | undefined;
      if (!edge || e.button !== 0) return;
      e.preventDefault();
      void current()?.startResizeDragging(edge).catch(() => undefined);
    });
    document.body.appendChild(this.edges);
    for (const area of drags) {
      area.addEventListener('mousedown', (e) => {
        if (!this.on || e.button !== 0 || (e.target as HTMLElement).closest(PRESSABLE)) return;
        if (e.detail === 2) void current()?.toggleMaximize().catch(() => undefined);
        else void current()?.startDragging().catch(() => undefined);
      });
    }
    window.addEventListener('resize', () => { if (this.on) void this.look(); });
    void loadDesktopTitlebar().then(() => this.sync());
  }

  sync(changed = false): void {
    const want = wantsCustomTitleBar() && !desktopTitlebar() && !!current();
    if (want === this.on && this.maximized !== null) return;
    this.on = want;
    if (this.box.hidden === want) this.box.hidden = !want;
    document.documentElement.classList.toggle('has-caption-buttons', want);
    if (changed && wantsCustomTitleBar()) void current()?.setDecorations(!want).catch(() => undefined);
    void this.look();
  }

  private async look(): Promise<void> {
    const now = this.on ? await current()?.isMaximized().catch(() => false) ?? false : false;
    const hideEdges = !this.on || now;
    if (this.edges.hidden !== hideEdges) this.edges.hidden = hideEdges;
    if (now === this.maximized) return;
    this.maximized = now;
    this.max.innerHTML = ui(now ? 'capRestore' : 'capMax', 16);
    setAttr(this.max, 'aria-label', now ? 'Restore' : 'Maximise');
    setAttr(this.max, 'title', now ? 'Restore' : 'Maximise');
  }
}
