import { onSky, readSky, type Sky, type Weather } from './choice';
import { Aurora } from './aurora';
import { Blossom } from './blossom';
import { Bubbles } from './bubbles';
import { Campfire } from './campfire';
import { Clearing } from './clearing';
import { Desert } from './desert';
import { Fireflies } from './fireflies';
import { Fog } from './fog';
import { Hail } from './hail';
import { Lanterns } from './lanterns';
import { Leaves } from './leaves';
import { Meadow } from './meadow';
import { air, breathe, rest, watch } from './mood';
import { Night } from './night';
import { Rain } from './rain';
import { clamp, FORCE, type Paint, type Pointer, type Scene, type Stage } from './scene';
import { Sea } from './sea';
import { Snow } from './snow';
import { Thunder } from './thunder';

const SCENES: Record<Exclude<Weather, 'off'>, () => Scene> = {
  snow: () => new Snow(),
  hail: () => new Hail(),
  rain: () => new Rain(),
  thunder: () => new Thunder(),
  fog: () => new Fog(),
  leaves: () => new Leaves(),
  blossom: () => new Blossom(),
  fireflies: () => new Fireflies(),
  aurora: () => new Aurora(),
  night: () => new Night(),
  lanterns: () => new Lanterns(),
  campfire: () => new Campfire(),
  meadow: () => new Meadow(),
  desert: () => new Desert(),
  sea: () => new Sea(),
  bubbles: () => new Bubbles(),
};

const MIN_FRAME = 11;
const SLOW_FRAME = 30;
const MAX_LEAVING = 3;
const GRAIN = 192;

export class WeatherLayer {
  private readonly back = document.createElement('canvas');
  private readonly front = document.createElement('canvas');
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly pointer: Pointer = { inside: false, x: 0, y: 0, vx: 0, vy: 0, path: [] };
  private readonly clearing = new Clearing();
  private weather: Weather = 'off';
  private scene: Scene | null = null;
  private leaving: Scene[] = [];
  private stage: Stage | null = null;
  private paint: Paint | null = null;
  private origin = { x: 0, y: 0, k: 1 };
  private ratio = 1;
  private lean = false;
  private slow = 0;
  private raf = 0;
  private last = 0;
  private from: { x: number; y: number } | null = null;
  private seen: MutationObserver | null = null;

  constructor(private readonly host: HTMLElement, private readonly roof: HTMLElement) {
    this.back.className = 'ft-weather-back';
    this.front.className = 'ft-weather-front';
    for (const c of [this.back, this.front]) c.setAttribute('aria-hidden', 'true');
    onSky((sky) => this.choose(sky));
    this.choose(readSky());
  }

  private choose({ weather, level }: Sky): void {
    const same = weather === this.weather;
    if (same) {
      this.scene?.tune(FORCE[level]);
      this.wake();
      return;
    }
    if (this.weather === 'off') this.open();
    this.weather = weather;
    if (this.scene) { this.scene.leave(); this.leaving = [...this.leaving, this.scene].slice(-MAX_LEAVING); }
    this.scene = weather === 'off' ? null : SCENES[weather]();
    this.scene?.tune(FORCE[level]);
    if (this.still.matches) this.leaving = [];
    this.measure();
  }

  private open(): void {
    if (this.back.isConnected) return;
    this.host.dataset.weather = 'on';
    this.host.prepend(this.back);
    this.host.append(this.front);
    if (this.seen) return;
    this.seen = new MutationObserver(() => this.measure());
    this.seen.observe(this.host, { attributes: true, attributeFilter: ['class', 'hidden'] });
    const chip = this.host.querySelector('.ft-greeting-project');
    if (chip) this.seen.observe(chip, { attributes: true, attributeFilter: ['class'] });
    const sizes = new ResizeObserver(() => this.measure());
    for (const node of [this.host, this.roof, ...Array.from(this.host.children).filter((n) => n !== this.back && n !== this.front), ...this.roof.querySelectorAll('.ft-bar-left, .ft-bar-notice, .ft-bar-right')]) sizes.observe(node);
    this.host.addEventListener('pointermove', (e) => this.moved(e), { passive: true });
    this.host.addEventListener('pointerleave', () => { this.pointer.inside = false; });
    this.host.addEventListener('pointercancel', () => { this.pointer.inside = false; });
    window.addEventListener('resize', () => this.measure());
    document.addEventListener('visibilitychange', () => this.wake());
    document.addEventListener('nm:ui-settings-changed', () => { this.paint = null; this.wake(); });
    this.still.addEventListener('change', () => this.measure());
  }

  private shut(): void {
    this.back.remove();
    this.front.remove();
    this.back.width = this.front.width = 0;
    this.stage = null;
    this.paint = null;
    this.clearing.drop();
    rest();
    delete this.host.dataset.weather;
  }

  private moved(e: PointerEvent): void {
    const { x, y, k } = this.origin, p = this.pointer;
    p.x = (e.clientX - x) * k;
    p.y = (e.clientY - y) * k;
    p.inside = true;
    if (this.raf) p.path.push({ x: p.x, y: p.y });
  }

  private measure(): void {
    if (!this.back.isConnected) return;
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (!width || !height) { this.stage = null; return; }
    const at = this.host.getBoundingClientRect(), box = this.roof.getBoundingClientRect(), k = width / at.width;
    this.origin = { x: at.left, y: at.top, k };
    const empty = this.host.classList.contains('is-empty');
    const roof = { left: (box.left - at.left) * k, right: (box.right - at.left) * k, top: (box.top - at.top) * k, bottom: (box.bottom - at.top) * k };
    this.stage = { width, height, roof, empty, chip: empty && !!this.host.querySelector('.ft-greeting-project.is-on') };
    this.fit();
    for (const s of this.all()) s.place(this.stage);
    this.wake();
  }

  private fit(): void {
    if (!this.stage) return;
    const { width, height } = this.stage, ratio = clamp(window.devicePixelRatio / this.origin.k, 0.75, this.lean ? 1 : 2);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (this.back.width === w && this.back.height === h) return;
    this.ratio = ratio;
    this.paint = null;
    for (const c of [this.back, this.front]) { c.width = w; c.height = h; }
  }

  private all(): Scene[] { return this.scene ? [...this.leaving, this.scene] : this.leaving; }

  private wake(): void {
    if (this.still.matches) { this.pose(); return; }
    if (this.raf || !this.stage || document.hidden) return;
    watch(true);
    this.last = 0;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private pose(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.leaving = [];
    this.clearing.drop();
    watch(false);
    rest();
    if (!this.scene) { this.shut(); return; }
    if (!this.stage) return;
    this.scene.still();
    this.draw(true);
  }

  private tick(now: number): void {
    this.raf = 0;
    if (!this.stage || document.hidden || this.still.matches) { watch(false); this.wake(); return; }
    this.raf = requestAnimationFrame((t) => this.tick(t));
    if (!this.last) { this.last = now; return; }
    const gap = now - this.last;
    if (gap < MIN_FRAME) return;
    this.last = now;
    this.pace(gap);
    const dt = Math.min(0.034, gap / 1000), p = this.pointer;
    this.glide(gap / 1000);
    breathe(dt);
    this.clearing.step(dt, air.clear, this.weather);
    for (const s of this.all()) s.step(dt, p, air);
    p.path.length = 0;
    const parting = this.leaving.length > 0;
    this.leaving = this.leaving.filter((s) => !s.gone);
    if (!this.scene && !this.leaving.length && !this.clearing.up) { cancelAnimationFrame(this.raf); this.raf = 0; watch(false); this.shut(); return; }
    this.draw(!!this.scene?.frontDue(dt) || parting);
  }

  private glide(dt: number): void {
    const p = this.pointer, path = p.path, n = path.length;
    let vx = 0, vy = 0;
    if (n && this.from) { vx = (path[n - 1].x - this.from.x) / dt; vy = (path[n - 1].y - this.from.y) / dt; }
    this.from = p.inside ? { x: p.x, y: p.y } : null;
    const k = Math.min(1, dt * (n ? 24 : 9));
    p.vx += (vx - p.vx) * k;
    p.vy += (vy - p.vy) * k;
  }

  private pace(gap: number): void {
    if (this.lean) return;
    this.slow = clamp(this.slow + (gap > SLOW_FRAME && gap < 400 ? 1 : -1.5), 0, 60);
    if (this.slow < 60) return;
    this.lean = true;
    this.fit();
    for (const s of this.all()) s.thin();
  }

  private draw(front: boolean): void {
    const back = this.back.getContext('2d'), fore = this.front.getContext('2d');
    if (!back || !fore || !this.stage) return;
    const paint = this.paint ??= this.mix(fore), { width, height } = this.stage;
    back.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    back.clearRect(0, 0, width, height);
    for (const s of this.leaving) s.paintBack(back, paint);
    this.clearing.draw(back, paint, this.stage);
    this.scene?.paintBack(back, paint);
    if (!front) return;
    fore.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    fore.clearRect(0, 0, width, height);
    for (const s of this.all()) s.paintFront(fore, paint);
  }

  private mix(ctx: CanvasRenderingContext2D): Paint {
    const css = getComputedStyle(this.host), known = new Map<string, string>();
    const read = (name: string): string => {
      const had = known.get(name);
      if (had !== undefined) return had;
      const value = css.getPropertyValue(name).trim();
      known.set(name, value);
      return value;
    };
    const shade = read('--ft-snow-shade');
    const grain = [0.2, 0.3, 0.42].map((share) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = GRAIN;
      const t = tile.getContext('2d') as CanvasRenderingContext2D;
      t.fillStyle = shade;
      for (let i = 0; i < GRAIN * GRAIN * share * 0.5; i++) {
        t.globalAlpha = 0.25 + Math.random() * 0.55;
        t.fillRect(Math.random() * GRAIN | 0, Math.random() * GRAIN | 0, Math.random() < 0.25 ? 2 : 1, 1);
      }
      const pattern = ctx.createPattern(tile, 'repeat') as CanvasPattern;
      pattern.setTransform(new DOMMatrix().scale(1 / this.ratio));
      return pattern;
    });
    return { snow: read('--ft-snow'), shade, edge: read('--ft-snow-edge'), flake: read('--ft-flake'), rain: read('--ft-rain'), water: read('--ft-water'), deep: read('--ft-water-deep'), grain, ink: read };
  }
}
