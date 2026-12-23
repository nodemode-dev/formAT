import { Land } from './land';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { Stars, type Star } from './stars';
import { rgb } from './tint';

interface Figure { name: string; at: [number, number]; wide: number; turn: number; dots: ReadonlyArray<[number, number, number]>; joins: ReadonlyArray<[number, number]>; shown: number; stay: number }
interface Link { a: Star; b: Star; life: number; drawn: number }
interface Streak { x: number; y: number; vx: number; vy: number; age: number; long: number }

const MONTH = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const LINK_LIFE = 11;
const MAX_LINKS = 18;
const COARSE = 7;

const FIGURES: ReadonlyArray<Omit<Figure, 'shown' | 'stay'>> = [
  { name: 'Big Dipper', at: [0.16, 0.2], wide: 190, turn: -0.12, dots: [[0, 0.1, 1.5], [0.2, 0, 1.6], [0.36, 0.12, 1.5], [0.55, 0.24, 1.1], [0.62, 0.46, 1.5], [0.97, 0.48, 1.5], [1, 0.2, 1.8]], joins: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  { name: 'Cassiopeia', at: [0.56, 0.13], wide: 120, turn: 0.1, dots: [[0, 0.1, 1.5], [0.24, 0.5, 1.6], [0.5, 0.16, 1.6], [0.74, 0.46, 1.4], [1, 0, 1.2]], joins: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: 'Orion', at: [0.88, 0.7], wide: 104, turn: 0.06, dots: [[0.14, 0.1, 2.2], [0.8, 0, 1.6], [0.36, 0.76, 1.6], [0.5, 0.72, 1.6], [0.63, 0.67, 1.6], [0.2, 1.5, 1.4], [0.94, 1.38, 2.2], [0.46, -0.24, 1]], joins: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 7], [1, 7]] },
];

export const moonAge = (at: number): number => ((((at - NEW_MOON) / 86400000) % MONTH) + MONTH) % MONTH / MONTH;

export class Night extends Basic {
  private readonly stars = new Stars();
  private readonly land = new Land();
  private readonly figures: Figure[] = FIGURES.map((f) => ({ ...f, shown: 0, stay: 0 }));
  private readonly river = document.createElement('canvas');
  private moon: HTMLCanvasElement | null = null;
  private paint: Paint | null = null;
  private links: Link[] = [];
  private near: Star | null = null;
  private streaks: Streak[] = [];
  private due = 3;
  private clear = 0;

  protected settle(): void {
    const { width, height, empty } = this.stage;
    this.stars.place(width, height, Math.round(clamp((width * height) / 5200, 50, 260) * (empty ? 1 : 0.55) * (0.55 + 0.45 * Math.sqrt(this.force.count)) * this.share));
    this.land.place(width, height);
    this.links = [];
    this.near = null;
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.streaks = [];
    this.links = [];
    for (const f of this.figures) f.shown = 0.7;
  }

  private spot(f: Figure, [x, y]: readonly [number, number, number]): [number, number] {
    const { width, height } = this.stage, k = f.wide * clamp(width / 1150, 0.62, 1.15), px = (x - 0.5) * k, py = (y - 0.35) * k, c = Math.cos(f.turn), s = Math.sin(f.turn);
    return [f.at[0] * width + px * c - py * s, f.at[1] * height + px * s + py * c];
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 2, 1.4);
    this.clear += (air.clear - this.clear) * Math.min(1, dt);
    const { width, height, empty } = this.stage;
    for (const f of this.figures) {
      const reach = f.wide * 0.85, over = pointer.inside && Math.hypot(pointer.x - f.at[0] * width, pointer.y - f.at[1] * height) < reach;
      f.stay = over ? 3.2 : Math.max(0, f.stay - dt);
      f.shown = clamp(f.shown + (f.stay > 0 && !this.going ? dt / 0.9 : -dt / 1.6), 0, 1);
    }
    this.join(dt, pointer);
    this.due -= dt * (0.6 + 0.4 * this.force.count);
    if (this.due < 0 && !this.going) {
      this.due = 7 + Math.random() * 11;
      const way = Math.random() < 0.5 ? -1 : 1, speed = 520 + Math.random() * 260, a = 0.32 + Math.random() * 0.3;
      this.streaks.push({ x: width * (way > 0 ? 0.05 + Math.random() * 0.5 : 0.45 + Math.random() * 0.5), y: height * (0.03 + Math.random() * (empty ? 0.24 : 0.4)), vx: Math.cos(a) * speed * way, vy: Math.sin(a) * speed, age: 0, long: 90 + Math.random() * 90 });
    }
    for (const s of this.streaks) { s.age += dt / 1.25; s.x += s.vx * dt; s.y += s.vy * dt; }
    this.streaks = this.streaks.filter((s) => s.age < 1);
  }

  private join(dt: number, pointer: Pointer): void {
    for (const s of this.stars.items) s.lit = Math.max(0, s.lit - dt * 0.35);
    for (const l of this.links) { l.life -= dt / LINK_LIFE; l.drawn = Math.min(1, l.drawn + dt * 3.4); l.a.lit = Math.max(l.a.lit, Math.min(1, l.life * 3) * 0.7); l.b.lit = Math.max(l.b.lit, Math.min(1, l.life * 3) * 0.7); }
    this.links = this.links.filter((l) => l.life > 0);
    if (!pointer.inside || this.going) { this.near = null; return; }
    for (const p of pointer.path) {
      let best: Star | null = null, close = 22;
      for (const s of this.stars.items) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < close) { close = d; best = s; } }
      if (!best || best === this.near) continue;
      const from = this.near;
      this.near = best;
      best.lit = 1;
      if (!from || !this.links.length && from.lit < 0.02 || Math.hypot(from.x - best.x, from.y - best.y) > 260) continue;
      if (this.links.some((l) => (l.a === from && l.b === best) || (l.a === best && l.b === from))) continue;
      this.links.push({ a: from, b: best, life: 1, drawn: 0 });
      if (this.links.length > MAX_LINKS) this.links.shift();
    }
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    const { width, height } = this.stage, c = this.river.getContext('2d') as Ctx, w = this.river.width = Math.max(2, Math.round(width / COARSE)), h = this.river.height = Math.max(2, Math.round(height / COARSE));
    const img = c.createImageData(w, h), [r, g, b] = rgb(paint.ink('--ft-star-river')), most = Number(paint.ink('--ft-star-river-power'));
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const u = x / w, v = y / h, off = v - (0.86 - 0.72 * u + 0.05 * Math.sin(u * 5)), lane = Math.exp(-((off / 0.17) ** 2)), cloud = 0.62 + 0.22 * Math.sin(u * 13 + v * 7) + 0.16 * Math.sin(u * 31 - v * 19);
      const rift = 1 - 0.55 * Math.exp(-(((off + 0.02 * Math.sin(u * 17)) / 0.035) ** 2)) * (0.5 + 0.5 * Math.sin(u * 9 + 1));
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b;
      img.data[i + 3] = clamp(lane * cloud * rift * most * 255 + Math.random() * 1.6 - 0.8, 0, 255);
    }
    c.putImageData(img, 0, 0);
    this.moon = this.rise(paint, 96);
  }

  private rise(paint: Paint, r: number): HTMLCanvasElement {
    const art = document.createElement('canvas'), size = r * 5;
    art.width = art.height = size;
    const c = art.getContext('2d') as Ctx, m = size / 2, age = moonAge(Date.now()), lit = (1 - Math.cos(age * TAU)) / 2, [gr, gg, gb] = rgb(paint.ink('--ft-moon-glow'));
    const glow = c.createRadialGradient(m, m, r * 0.9, m, m, m);
    glow.addColorStop(0, `rgba(${gr},${gg},${gb},${0.12 + 0.2 * lit})`);
    glow.addColorStop(0.35, `rgba(${gr},${gg},${gb},${0.05 + 0.07 * lit})`);
    glow.addColorStop(1, `rgba(${gr},${gg},${gb},0)`);
    c.fillStyle = glow;
    c.fillRect(0, 0, size, size);
    c.save();
    c.beginPath();
    c.arc(m, m, r, 0, TAU);
    c.clip();
    c.fillStyle = paint.ink('--ft-moon-dark');
    c.fillRect(0, 0, size, size);
    const face = document.createElement('canvas');
    face.width = face.height = size;
    const f = face.getContext('2d') as Ctx, side = age < 0.5 ? 1 : -1, bulge = Math.cos(age * TAU);
    f.fillStyle = paint.ink('--ft-moon');
    f.beginPath();
    f.arc(m, m, r, -Math.PI / 2, Math.PI / 2, side < 0);
    f.ellipse(m, m, Math.abs(bulge) * r, r, 0, Math.PI / 2, -Math.PI / 2, side > 0 ? bulge > 0 : bulge < 0);
    f.closePath();
    f.fill();
    f.globalCompositeOperation = 'source-atop';
    f.fillStyle = paint.ink('--ft-moon-sea');
    for (const [x, y, w, h, a] of [[-0.34, -0.3, 0.3, 0.24, 0.8], [0.22, -0.34, 0.2, 0.17, 0.85], [0.42, -0.06, 0.2, 0.24, 0.75], [-0.52, 0.12, 0.26, 0.4, 0.6], [-0.12, 0.44, 0.2, 0.14, 0.6], [0.66, -0.36, 0.09, 0.12, 0.8], [0.06, -0.02, 0.12, 0.08, 0.5]]) {
      f.globalAlpha = a * 0.55;
      f.filter = `blur(${r * 0.045}px)`;
      f.beginPath();
      f.ellipse(m + x * r, m + y * r, w * r, h * r, 0.3, 0, TAU);
      f.fill();
    }
    f.filter = 'none';
    f.globalAlpha = 0.5;
    f.strokeStyle = paint.ink('--ft-moon-sea');
    f.lineWidth = r * 0.018;
    for (const [x, y, w] of [[0.1, 0.72, 0.09], [-0.24, 0.02, 0.06], [0.3, 0.5, 0.05], [-0.02, -0.68, 0.05], [0.5, 0.34, 0.04]]) { f.beginPath(); f.arc(m + x * r, m + y * r, w * r, 0, TAU); f.stroke(); }
    c.filter = `blur(${r * 0.02}px)`;
    c.drawImage(face, 0, 0);
    c.restore();
    c.strokeStyle = paint.ink('--ft-moon-rim');
    c.lineWidth = r * 0.02;
    c.beginPath();
    c.arc(m, m, r, 0, TAU);
    c.stroke();
    return art;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    const { width, height, empty } = this.stage;
    if (this.paint !== paint || Math.abs(this.river.width - Math.round(width / COARSE)) > 1 || Math.abs(this.river.height - Math.round(height / COARSE)) > 1) this.mix(paint);
    const power = this.lift * (empty ? 1 : 0.55);
    ctx.globalAlpha = power * (1 + 0.3 * this.clear);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.river, 0, 0, width, height);
    this.stars.draw(ctx, paint, this.clock, power);
    this.drawFigures(ctx, paint, power);
    this.drawLinks(ctx, paint, power);
    this.drawStreaks(ctx, paint, power);
    const r = clamp(Math.min(width, height) * 0.043, 20, 38), mx = width * 0.83, my = Math.max(r * 2, height * 0.15);
    if (this.moon) {
      ctx.globalAlpha = power;
      ctx.drawImage(this.moon, mx - r * 2.5, my - r * 2.5, r * 5, r * 5);
    }
    ctx.globalAlpha = 1;
    if (empty) this.land.draw(ctx, paint, this.lift);
  }

  private drawFigures(ctx: Ctx, paint: Paint, power: number): void {
    ctx.lineCap = 'round';
    for (const f of this.figures) {
      const spots = f.dots.map((d) => this.spot(f, d)), on = f.shown * f.shown * (3 - 2 * f.shown);
      ctx.fillStyle = paint.ink('--ft-star');
      f.dots.forEach(([, , size], i) => {
        ctx.globalAlpha = power * (0.72 + 0.28 * on);
        ctx.beginPath();
        ctx.arc(spots[i][0], spots[i][1], size * (0.92 + 0.25 * on), 0, TAU);
        ctx.fill();
      });
      if (on < 0.01) continue;
      ctx.strokeStyle = paint.ink('--ft-star-line');
      ctx.lineWidth = 1;
      ctx.globalAlpha = power * on * 0.62;
      ctx.beginPath();
      for (const [a, b] of f.joins) {
        const [ax, ay] = spots[a], [bx, by] = spots[b], long = Math.hypot(bx - ax, by - ay), gap = Math.min(0.3, 6 / long), to = gap + (1 - 2 * gap) * on;
        ctx.moveTo(ax + (bx - ax) * gap, ay + (by - ay) * gap);
        ctx.lineTo(ax + (bx - ax) * to, ay + (by - ay) * to);
      }
      ctx.stroke();
      const low = Math.max(...spots.map((s) => s[1])), mid = spots.reduce((sum, s) => sum + s[0], 0) / spots.length;
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.globalAlpha = power * on * 0.7;
      ctx.fillText(f.name, mid, low + 20);
    }
    ctx.globalAlpha = 1;
  }

  private drawLinks(ctx: Ctx, paint: Paint, power: number): void {
    ctx.strokeStyle = paint.ink('--ft-star-line');
    ctx.lineWidth = 1.1;
    for (const { a, b, life, drawn } of this.links) {
      ctx.globalAlpha = power * 0.75 * Math.min(1, life * 3);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + (b.x - a.x) * drawn, a.y + (b.y - a.y) * drawn);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawStreaks(ctx: Ctx, paint: Paint, power: number): void {
    const [r, g, b] = rgb(paint.ink('--ft-star'));
    for (const s of this.streaks) {
      const a = Math.sin(s.age * Math.PI) * 0.8 * power, d = Math.hypot(s.vx, s.vy), tx = s.x - (s.vx / d) * s.long, ty = s.y - (s.vy / d) * s.long, tail = ctx.createLinearGradient(s.x, s.y, tx, ty);
      tail.addColorStop(0, `rgba(${r},${g},${b},${a})`);
      tail.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
