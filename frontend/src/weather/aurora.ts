import { Land } from './land';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { Stars } from './stars';
import { rgb } from './tint';

interface Ribbon { at: number; deep: number; seed: number; pace: number; power: number; art: number }

const COARSE = 5;
const RAY = 72;
const STEP = 22;
const RIBBONS: ReadonlyArray<Ribbon> = [
  { at: 0.3, deep: 0.27, seed: 4.1, pace: 0.7, power: 0.62, art: 1 },
  { at: 0.42, deep: 0.36, seed: 0.4, pace: 1, power: 1, art: 0 },
  { at: 0.56, deep: 0.3, seed: 8.7, pace: 1.25, power: 0.72, art: 0 },
];
const DYES: ReadonlyArray<ReadonlyArray<[number, string, number]>> = [
  [[0, '--ft-aurora-4', 0], [0.2, '--ft-aurora-4', 0.12], [0.45, '--ft-aurora-3', 0.3], [0.68, '--ft-aurora-2', 0.62], [0.87, '--ft-aurora-1', 1], [0.95, '--ft-aurora-1', 0.6], [1, '--ft-aurora-1', 0]],
  [[0, '--ft-aurora-4', 0], [0.3, '--ft-aurora-4', 0.3], [0.62, '--ft-aurora-3', 0.75], [0.88, '--ft-aurora-2', 1], [1, '--ft-aurora-2', 0]],
];

export class Aurora extends Basic {
  private readonly stars = new Stars();
  private readonly land = new Land();
  private readonly art = document.createElement('canvas');
  private readonly ctx = this.art.getContext('2d') as Ctx;
  private readonly seed = Math.random() * 50;
  private rays: HTMLCanvasElement[] = [];
  private paint: Paint | null = null;
  private push = new Float32Array(2);
  private pull = new Float32Array(2);
  private charge = new Float32Array(2);
  private swell = -0.6;
  private wind = 0;
  private clear = 0;

  protected settle(first: boolean): void {
    const { width, height, empty } = this.stage;
    this.art.width = Math.max(2, Math.round(width / COARSE));
    this.art.height = Math.max(2, Math.round(height / COARSE));
    const n = Math.ceil(width / STEP) + 2;
    if (n !== this.push.length) { this.push = new Float32Array(n); this.pull = new Float32Array(n); this.charge = new Float32Array(n); }
    this.stars.place(width, height * (empty ? 0.94 : 1), Math.round(clamp((width * height) / 9500, 30, 130) * (empty ? 1 : 0.6) * this.share));
    this.land.place(width, height);
    if (first) this.clock = Math.random() * 400;
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.push.fill(0);
    this.charge.fill(0);
    this.swell = 0.5;
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 2.6, 1.6);
    this.wind += (air.wind - this.wind) * Math.min(1, dt);
    this.clear += (air.clear - this.clear) * Math.min(1, dt * 0.8);
    this.swell += dt * 0.085;
    if (this.swell > 1.6) this.swell = -0.6 - Math.random() * 0.9;
    const { push, pull, charge } = this, n = push.length, reach = 150;
    if (pointer.inside) {
      const speed = clamp(Math.hypot(pointer.vx, pointer.vy) / 700, 0, 1), mid = pointer.x / STEP;
      for (let i = Math.max(0, Math.floor(mid - reach / STEP)); i <= Math.min(n - 1, Math.ceil(mid + reach / STEP)); i++) {
        const near = Math.max(0, 1 - Math.abs(i - mid) / (reach / STEP)) ** 1.5;
        pull[i] += clamp(pointer.vx, -900, 900) * near * dt * 1.7;
        charge[i] += (Math.max(charge[i], near * (0.25 + 0.75 * speed)) - charge[i]) * Math.min(1, dt * 2.6);
      }
    }
    for (let i = 0; i < n; i++) {
      const beside = (push[Math.max(0, i - 1)] + push[Math.min(n - 1, i + 1)]) / 2;
      pull[i] = (pull[i] + ((beside - push[i]) * 14 - push[i] * 2.2) * dt) * Math.exp(-dt * 1.5);
      charge[i] *= Math.exp(-dt * 0.42);
    }
    for (let i = 0; i < n; i++) push[i] = clamp(push[i] + pull[i] * dt, -90, 90);
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    this.rays = DYES.map((stops) => {
      const art = document.createElement('canvas');
      art.width = 1;
      art.height = RAY;
      const c = art.getContext('2d') as Ctx, dye = c.createLinearGradient(0, 0, 0, RAY);
      for (const [at, token, a] of stops) { const [r, g, b] = rgb(paint.ink(token)); dye.addColorStop(at, `rgba(${r},${g},${b},${a})`); }
      c.fillStyle = dye;
      c.fillRect(0, 0, 1, RAY);
      return art;
    });
  }

  private weave(): void {
    const { ctx: c, push, charge, clock, seed } = this, { empty } = this.stage, w = this.art.width, h = this.art.height, gale = Math.sqrt(this.force.wind), force = clamp(0.72 + 0.3 * this.force.count, 0.8, 1.5);
    c.globalAlpha = 1;
    c.clearRect(0, 0, w, h);
    const last = push.length - 1, shown = empty ? RIBBONS : RIBBONS.slice(0, 2), steps = Math.ceil(w * (this.share < 1 ? 0.5 : 0.86));
    for (const r of shown) {
      const ray = this.rays[r.art], t = clock * r.pace * (0.72 + 0.28 * gale), s = r.seed + seed;
      let was = -w * 0.08;
      for (let i = 0; i < steps; i++) {
        const u = i / steps, a = u * TAU;
        const fold = 0.052 * Math.sin(a * 1.6 + t * 0.11 + s) + 0.026 * Math.sin(a * 3.7 - t * 0.17 + s * 2) + 0.009 * Math.sin(a * 9 + t * 0.31 + s);
        const x = (u * 1.16 - 0.08 + fold) * w, col = clamp((x / w) * last, 0, last - 0.001), k = Math.floor(col), f = col - k;
        const shove = push[k] + (push[k + 1] - push[k]) * f, lit = charge[k] + (charge[k + 1] - charge[k]) * f;
        const wave = Math.exp(-(((u - this.swell) * 4.2) ** 2));
        const y = (r.at * (empty ? 1 : 0.8) + 0.06 * Math.sin(a * 0.9 + t * 0.09 + s) + 0.035 * Math.sin(a * 2.3 - t * 0.14 + s * 1.7) + 0.012 * Math.sin(a * 6.1 + t * 0.4)) * h - (Math.abs(shove) * 0.35) / COARSE;
        const thick = 0.56 + 0.26 * Math.sin(a * 2.1 + t * 0.13 + s * 3) + 0.18 * Math.sin(a * 5.3 - t * 0.22 + s);
        const rays = 0.64 + 0.2 * Math.sin(a * 23 + t * 0.62 + s) + 0.16 * Math.sin(a * 57 - t * 0.9 + s * 2);
        const wide = clamp(Math.abs(x - was) + 0.7, 1.9, 9);
        was = x;
        const alpha = clamp(thick, 0.04, 1) * rays * r.power * (0.24 + 0.2 * wave + 0.34 * lit) * force;
        if (alpha < 0.012) continue;
        const tall = r.deep * h * (0.62 + 0.5 * thick + 0.24 * wave + 0.3 * lit);
        c.globalAlpha = Math.min(1, alpha);
        c.drawImage(ray, x + (shove * (0.4 + 0.6 * r.power)) / COARSE, y - tall, wide, tall);
      }
    }
    c.globalAlpha = 1;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const { width, height, empty } = this.stage, calm = empty ? 1 : 0.6;
    this.stars.draw(ctx, paint, this.clock, this.lift * calm * (0.86 + 0.14 * this.clear));
    this.weave();
    ctx.globalAlpha = this.lift * calm * Number(paint.ink('--ft-aurora-power')) * (1 - 0.35 * this.clear);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.art, 0, 0, width, height);
    ctx.globalAlpha = 1;
    if (empty) this.land.draw(ctx, paint, this.lift);
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
