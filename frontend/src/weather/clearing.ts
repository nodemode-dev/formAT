import type { Weather } from './choice';
import { clamp, type Ctx, type Paint, type Stage } from './scene';
import { rgb, type Rgb } from './tint';

type Show = 'bow' | 'beams';
type Dye = (x: number, y: number) => number;
interface Sheet { art: HTMLCanvasElement; ctx: Ctx; line: ImageData; dye: Dye; row: number }
interface Veil { paint: Paint; width: number; height: number; out: Rgb; sheets: Sheet[] }

const SHOWS: Record<Weather, Show | null> = { off: null, snow: 'beams', hail: 'bow', rain: 'bow', thunder: 'bow', fog: 'beams', leaves: 'beams', blossom: 'beams', fireflies: null, aurora: null, night: null, lanterns: null, campfire: null, meadow: 'beams', desert: 'beams', sea: null, bubbles: 'bow' };
const BOTH: readonly Show[] = ['bow', 'beams'];
const MOST: Record<Show, number> = { bow: 0.5, beams: 0.36 };
const COARSE = 5;
const CROSS = 1.1;
const BUDGET = 1.5;

const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export class Clearing {
  private readonly lift: Record<Show, number> = { bow: 0, beams: 0 };
  private readonly veils = new Map<Show, Veil>();
  private readonly making = new Map<Show, Veil>();
  private readonly seed = Math.random() * 60;
  private want: Show | null = null;
  private clock = 0;

  get up(): boolean { return this.lift.bow > 0 || this.lift.beams > 0; }

  step(dt: number, clear: number, weather: Weather): void {
    this.want = clear > 0 ? SHOWS[weather] : null;
    this.clock += dt;
    for (const show of BOTH) this.lift[show] = toward(this.lift[show], this.want === show && this.veils.has(show) ? clear : 0, dt / CROSS);
  }

  drop(): void {
    this.lift.bow = this.lift.beams = 0;
    this.want = null;
    this.veils.clear();
    this.making.clear();
  }

  draw(ctx: Ctx, paint: Paint, stage: Stage): void {
    if (!this.want && !this.up) { if (this.veils.size + this.making.size) this.drop(); return; }
    const sway = 0.5 + 0.5 * Math.sin(this.clock * 0.42);
    for (const show of BOTH) {
      if (this.want !== show && !this.lift[show]) continue;
      const veil = this.veil(show, paint, stage), most = this.lift[show] * MOST[show] * (stage.empty ? 1 : 0.72);
      if (!veil || !most) continue;
      ctx.globalAlpha = most * (1 - 0.7 * sway);
      ctx.drawImage(veil.sheets[0].art, 0, 0, stage.width, stage.height);
      ctx.globalAlpha = most * (0.3 + 0.7 * sway);
      ctx.drawImage(veil.sheets[1].art, 0, 0, stage.width, stage.height);
    }
    ctx.globalAlpha = 1;
  }

  private veil(show: Show, paint: Paint, { width, height }: Stage): Veil | undefined {
    const fits = (v?: Veil): v is Veil => !!v && v.paint === paint && v.width === width && v.height === height;
    const had = this.veils.get(show);
    if (fits(had)) return had;
    let next = this.making.get(show);
    if (!fits(next)) this.making.set(show, next = this.begin(show, paint, width, height));
    if (!this.weave(next)) return had;
    this.making.delete(show);
    this.veils.set(show, next);
    return next;
  }

  private begin(show: Show, paint: Paint, width: number, height: number): Veil {
    const out: Rgb = [0, 0, 0];
    const sheets = [0, 1].map((side): Sheet => {
      const art = document.createElement('canvas');
      art.width = Math.max(1, Math.round(width / COARSE));
      art.height = Math.max(1, Math.round(height / COARSE));
      const ctx = art.getContext('2d') as Ctx;
      return { art, ctx, line: ctx.createImageData(art.width, 1), dye: show === 'bow' ? this.bow(paint, width, height, side, out) : this.beams(paint, width, height, side, out), row: 0 };
    });
    return { paint, width, height, out, sheets };
  }

  private weave({ out, sheets }: Veil): boolean {
    const end = performance.now() + BUDGET;
    for (const s of sheets) {
      const { data } = s.line;
      for (; s.row < s.art.height; s.row++) {
        if (performance.now() > end) return false;
        for (let x = 0, i = 0; x < s.art.width; x++, i += 4) {
          const a = s.dye((x + 0.5) * COARSE, (s.row + 0.5) * COARSE);
          data[i] = out[0];
          data[i + 1] = out[1];
          data[i + 2] = out[2];
          data[i + 3] = a > 0 ? a * 255 + Math.random() - 0.5 : 0;
        }
        s.ctx.putImageData(s.line, 0, s.row);
      }
    }
    return true;
  }

  private bow(paint: Paint, width: number, height: number, side: number, out: Rgb): Dye {
    const bands = [1, 2, 3, 4, 5, 6].map((n) => rgb(paint.ink(`--ft-bow-${n}`))), last = bands.length - 1;
    const radius = height * 0.99, cx = width * 0.8, cy = height * 0.13 + radius, deep = radius * 0.086, seed = this.seed + side * 17;
    const band = (t: number): void => {
      const p = clamp(t, 0, 1) * last, i = Math.min(last - 1, Math.floor(p)), k = step(0, 1, p - i);
      for (let c = 0; c < 3; c++) out[c] = bands[i][c] + (bands[i + 1][c] - bands[i][c]) * k;
    };
    return (x, y) => {
      const dx = x - cx, dy = y - cy, t = (radius - Math.hypot(dx, dy)) / deep;
      if (t < -4.4 || t > 3.4) return 0;
      const turn = Math.atan2(dx, -dy), veil = 0.6 + 0.24 * Math.sin(turn * 5.1 + seed) + 0.16 * Math.sin(turn * 11.7 + seed * 1.9);
      const share = veil * (0.62 + 0.38 * step(0.2, 1, y / height)) * step(-20, 70, y);
      if (t < -0.5) {
        const back = (-t - 2.9) / 1.35;
        if (back < 0 || back > 1) return 0;
        band(back);
        return 0.13 * step(0, 0.35, back) * step(1, 0.6, back) * share;
      }
      band(t);
      const main = 0.86 * step(-0.12, 0.2, t) * step(1.24, 0.74, t), inner = 0.075 * step(0.5, 1, t) * step(3.4, 1.1, t);
      const echo = t > 0.95 ? 0.14 * Math.max(0, Math.sin((t - 0.95) * 11)) * step(2, 1, t) : 0;
      return (main + inner + echo) * share;
    };
  }

  private beams(paint: Paint, width: number, height: number, side: number, out: Rgb): Dye {
    const sun = rgb(paint.ink('--ft-sunbeam')), sx = -width * 0.34, sy = -height * 0.62, near = Math.hypot(sx, sy), far = Math.hypot(width * 1.25 - sx, height * 1.1 - sy), seed = this.seed + side * 23;
    return (x, y) => {
      for (let c = 0; c < 3; c++) out[c] = sun[c];
      const dx = x - sx, dy = y - sy, a = Math.atan2(dy, dx), d = (Math.hypot(dx, dy) - near) / (far - near);
      const wide = 0.5 + 0.5 * Math.sin(a * 17 + seed), slim = 0.5 + 0.5 * Math.sin(a * 43 + seed * 2.3 + 1.6 * Math.sin(a * 11)), fine = 0.5 + 0.5 * Math.sin(a * 104 + seed * 3.1);
      const shaft = step(0.3, 0.95, wide * 0.52 + slim * 0.48) * (0.76 + 0.24 * fine);
      return (0.1 + 0.9 * shaft) * (1 - step(0.05, 0.98, d)) * step(0.28, 0.62, a) * step(1.42, 1.05, a) * (0.15 + 0.85 * step(0, 130, y));
    };
  }
}
