import type { Breeze, Scrap, Sheet } from './litter';
import { clamp, TAU, type Ctx, type Paint } from './scene';

type Pt = readonly [number, number];
interface Knot { x: number; y: number; nx: number; ny: number }
interface Bud { x: number; y: number; r: number; turn: number }

const REACH = 420;
const LIMBS: ReadonlyArray<{ path: ReadonlyArray<Pt>; from: number; to: number }> = [
  { path: [[46, 30], [-34, 52], [-92, 50], [-158, 72], [-214, 78], [-276, 108], [-326, 122], [-372, 160]], from: 10, to: 1.5 },
  { path: [[-84, 50], [-112, 26], [-154, 14], [-196, -12]], from: 4.4, to: 1.2 },
  { path: [[-150, 69], [-172, 98], [-180, 128], [-206, 158], [-212, 186]], from: 4, to: 1 },
  { path: [[-214, 78], [-250, 64], [-284, 66], [-322, 48], [-352, 50]], from: 3.6, to: 1 },
  { path: [[-300, 114], [-306, 138], [-324, 160], [-328, 184]], from: 2.6, to: 0.9 },
  { path: [[-26, 50], [-48, 82], [-52, 108], [-76, 140]], from: 3.8, to: 1 },
];
const CLUSTERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0.24, 3], [0, 0.45, 3], [0, 0.62, 4], [0, 0.8, 3], [0, 0.98, 3], [1, 0.55, 3], [1, 0.92, 3],
  [2, 0.36, 2], [2, 0.68, 3], [2, 0.98, 2], [3, 0.4, 2], [3, 0.72, 3], [3, 1, 2], [4, 0.56, 2], [5, 0.42, 2], [5, 0.72, 3], [5, 1, 2],
];

const hash = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

const curve = (p: ReadonlyArray<Pt>, at: number): Pt => {
  const n = p.length - 1, q = clamp(at, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)), t = q - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  const mix = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return [mix(0), mix(1)];
};

export class Bough {
  private shown = 0;
  private want = false;
  private readonly limbs: Knot[][];
  private readonly blooms: Scrap[] = [];
  private readonly buds: Bud[] = [];
  private readonly rest: Array<{ x: number; y: number; bank: number }> = [];
  private scale = 1;
  private side = 0;
  private stir = 0;
  private clock = 0;
  private px = 0;
  private py = 0;

  constructor(flowers: ReadonlyArray<number>) {
    this.limbs = LIMBS.map(({ path, from, to }, k) => {
      const n = 7 * path.length;
      return Array.from({ length: n }, (_, i) => {
        const t = i / (n - 1), [x, y] = curve(path, t), a = curve(path, t - 0.02), b = curve(path, t + 0.02), dx = b[0] - a[0], dy = b[1] - a[1], w = ((from + (to - from) * t ** 0.8) * (0.9 + 0.2 * hash(i * 0.7 + k * 13))) / 2 / (Math.hypot(dx, dy) || 1);
        return { x, y, nx: -dy * w, ny: dx * w };
      });
    });
    CLUSTERS.forEach(([limb, t, count], k) => {
      const [x, y] = curve(LIMBS[limb].path, t);
      for (let i = 0; i < count; i++) {
        const h = hash(k * 7 + i * 3.1), a = (i / count) * TAU + h * 2, d = count > 1 ? 9 + 6 * hash(k + i * 5) : 3;
        this.rest.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.8 + 3, bank: (hash(k * 3 + i) - 0.5) * 1.6 });
        this.blooms.push({ x: 0, y: 0, vx: 0, vy: 0, size: 23 + 9 * hash(k * 5 + i * 11), row: flowers[Math.floor(h * 10) % flowers.length], near: 1, spin: h * TAU, tilt: 0.25 + 0.75 * hash(k * 9 + i * 2), bank: 0, dspin: 0, dtilt: 0, dbank: 0, fold: 0.3, phase: h * TAU, pace: 1, manner: 2, lay: 0, lean: 0, rest: 0, cover: 0, lit: 1, fade: 1, old: false, loose: false });
      }
      for (let i = 0; i < (hash(k * 17 + 4) > 0.35 ? 2 : 1); i++) this.buds.push({ x: x - 13 + 26 * hash(k * 2.3 + i), y: y + 13 + 7 * hash(k * 4.7 + i), r: 2.4 + 1.3 * hash(k + i * 9), turn: (hash(k * 6.1 + i) - 0.5) * 1.2 });
    });
  }

  place(width: number, height: number, wanted: boolean, now: boolean): void {
    this.side = width;
    this.scale = clamp(Math.min(width / 1120, height / 780), 0.55, 1);
    this.want = wanted && width > 620 && height > 480;
    if (now) this.shown = this.want ? 1 : 0;
    this.pose();
  }

  private bend(x: number, y: number): void {
    const d = Math.hypot(x - 40, y - 30) / REACH, k = d ** 1.7 * (3.2 + 9 * this.stir), t = this.clock;
    this.px = this.side + (x + k * 0.55 * Math.sin(t * 0.7 - d * 2.2)) * this.scale;
    this.py = (y + k * (Math.sin(t * 0.9 - d * 2.6) + 0.45 * Math.sin(t * 1.9 + x / 60))) * this.scale;
  }

  step(dt: number, clock: number, breeze: Breeze, drop: (x: number, y: number) => void): void {
    this.shown = clamp(this.shown + (this.want ? dt / 1.6 : -dt / 0.5), 0, 1);
    if (this.shown <= 0) return;
    const trail = breeze.trail, last = trail[trail.length - 1];
    let push = Math.min(1, breeze.puff(this.side - 160 * this.scale) / 110) * 0.7;
    if (last && breeze.speed > 140) {
      for (const s of this.blooms) {
        const dx = s.x - last.x, dy = s.y - last.y;
        if (dx * dx + dy * dy > 2300) continue;
        push = Math.max(push, Math.min(1.4, breeze.speed / 700));
        if (Math.random() < dt * Math.min(5, breeze.speed / 160)) drop(s.x, s.y + 6);
      }
    }
    this.stir += (push - this.stir) * Math.min(1, dt * (push > this.stir ? 5 : 0.8));
    this.clock = clock;
    this.pose();
  }

  private pose(): void {
    this.blooms.forEach((s, i) => {
      const r = this.rest[i];
      this.bend(r.x, r.y);
      s.x = this.px;
      s.y = this.py;
      s.bank = r.bank + 0.05 * (1 + this.stir * 3) * Math.sin(this.clock * 1.3 + s.phase);
    });
  }

  paint(ctx: Ctx, paint: Paint, sheet: Sheet, alpha: number): void {
    const a = alpha * this.shown, k = this.scale;
    if (a <= 0) return;
    ctx.globalAlpha = a;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.fillStyle = paint.ink('--ft-bough');
    ctx.beginPath();
    for (const limb of this.limbs) {
      limb.forEach((p, i) => { this.bend(p.x, p.y); if (i) ctx.lineTo(this.px + p.nx * k, this.py + p.ny * k); else ctx.moveTo(this.px + p.nx * k, this.py + p.ny * k); });
      for (let i = limb.length - 1; i >= 0; i--) { const p = limb[i]; this.bend(p.x, p.y); ctx.lineTo(this.px - p.nx * k, this.py - p.ny * k); }
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = paint.ink('--ft-bough-light');
    ctx.lineWidth = 0.9 * k;
    ctx.beginPath();
    for (const limb of this.limbs) {
      limb.forEach((p, i) => { this.bend(p.x, p.y); const up = Math.sign(p.ny || 1) * 0.6 * k; if (i) ctx.lineTo(this.px - p.nx * up, this.py - p.ny * up); else ctx.moveTo(this.px - p.nx * up, this.py - p.ny * up); });
    }
    for (let i = 3; i < 40; i += 3) {
      const p = this.limbs[0][i];
      this.bend(p.x, p.y);
      ctx.moveTo(this.px - p.nx * k * 0.1, this.py - p.ny * k * 0.1);
      ctx.lineTo(this.px + p.nx * k * 0.6, this.py + p.ny * k * 0.6);
    }
    ctx.stroke();
    ctx.strokeStyle = paint.ink('--ft-bough-stem');
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    for (const b of this.buds) {
      this.bend(b.x, b.y);
      const x = this.px, y = this.py;
      ctx.moveTo(x - Math.sin(b.turn) * 7 * k, y - 14 * k);
      ctx.quadraticCurveTo(x - Math.sin(b.turn) * 5 * k, y - 5 * k, x, y);
    }
    ctx.stroke();
    ctx.fillStyle = paint.ink('--ft-petal-deep');
    ctx.beginPath();
    for (const b of this.buds) {
      const r = b.r * k;
      this.bend(b.x, b.y);
      ctx.moveTo(this.px + r, this.py + r);
      ctx.ellipse(this.px, this.py + r, r * 0.86, r * 1.3, b.turn * 0.4, 0, TAU);
    }
    ctx.fill();
    for (const s of this.blooms) { const size = s.size; s.size = size * k; sheet.draw(ctx, s, a, 0.86); s.size = size; }
    sheet.done(ctx);
  }
}
