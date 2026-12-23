import { Land } from './land';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { Stars } from './stars';
import { rgb, type Rgb } from './tint';

interface Tongue { x: number; y: number; vx: number; vy: number; life: number; pace: number; size: number }
interface Ember { x: number; y: number; vx: number; vy: number; life: number; pace: number; size: number; phase: number }

const SPARK = 48;
const TOASTED = 7.5;
const BURNT = 15;
const FRESH = 5;
const TONGUES: ReadonlyArray<[number, number, number]> = [[-0.86, 0.5, 0.4], [0.9, 0.46, 2.2], [-0.44, 0.76, 4.1], [0.5, 0.72, 5.6], [0.02, 1, 1.3]];
const LAYERS = [
  { from: '--ft-flame-2', to: '--ft-flame-1', high: 1.18, wide: 0.27, alpha: 0.88 },
  { from: '--ft-flame-3', to: '--ft-flame-2', high: 0.8, wide: 0.2, alpha: 0.9 },
  { from: '--ft-flame-core', to: '--ft-flame-3', high: 0.46, wide: 0.13, alpha: 0.95 },
];

function haze([r, g, b]: Rgb): HTMLCanvasElement {
  const n = 420, art = document.createElement('canvas'), c = art.getContext('2d') as Ctx, img = c.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n) - n / 2, Math.floor(i / n) - n / 2) / (n / 2), a = d < 1 ? 0.34 * (1 - d) ** 1.9 * 255 : 0;
    img.data.set([r, g, b, a > 0 ? a + Math.random() - 0.5 : 0], i * 4);
  }
  art.width = art.height = n;
  c.putImageData(img, 0, 0);
  return art;
}

const mixed = (a: Rgb, b: Rgb, t: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;

export class Campfire extends Basic {
  private readonly stars = new Stars();
  private readonly land = new Land();
  private flames: Tongue[] = [];
  private embers: Ember[] = [];
  private blobs: HTMLCanvasElement[] = [];
  private haze: HTMLCanvasElement | null = null;
  private pit: HTMLCanvasElement | null = null;
  private paint: Paint | null = null;
  private at = { x: 0, y: 0, size: 0 };
  private feed = 0;
  private spit = 0;
  private stir = 0;
  private lean = 0;
  private wind = 0;
  private hold = 0;
  private hand = { x: 0, y: 0 };
  private toast = 0;
  private away = 0;

  protected settle(): void {
    const { width, height, roof, empty } = this.stage, side = Math.max(0, roof.left);
    const size = empty ? clamp(Math.min(width * 0.16, (height - roof.bottom) * 0.46), 44, 132) : clamp(side * 0.42, 0, 74);
    this.at = { x: empty ? width * 0.5 : side * 0.5, y: height - size * 0.4 - 6, size: size < 34 ? 0 : size };
    this.stars.place(width, height * 0.92, Math.round(clamp((width * height) / 13000, 18, 90) * (empty ? 1 : 0.5) * this.share));
    this.land.place(width, height);
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.hold = 0;
    this.flames = [];
    this.embers = [];
    for (let i = 0; i < 90; i++) this.burn(1 / 30);
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.6, 1.2);
    this.wind += (air.wind - this.wind) * Math.min(1, dt * 1.4);
    const { x, y, size } = this.at, speed = Math.hypot(pointer.vx, pointer.vy), dx = pointer.x - x, dy = pointer.y - (y - size * 0.5), d = Math.hypot(dx, dy);
    if (pointer.inside && d < size * 0.8 && speed > 90) this.stir = Math.min(1, this.stir + (speed / 900) * dt * 3);
    this.stir *= Math.exp(-dt * 1.3);
    const push = pointer.inside && d < size * 1.9 ? clamp(pointer.vx / 700, -1, 1) * (1 - d / (size * 1.9)) : 0;
    this.lean += (push * 1.3 + this.wind * 0.55 + 0.08 * Math.sin(this.clock * 0.7) - this.lean) * Math.min(1, dt * 2.6);
    this.burn(dt);
    this.roast(dt, pointer, d);
  }

  private burn(dt: number): void {
    const { x, y, size } = this.at, { width, empty } = this.stage, fed = Math.sqrt(this.force.count);
    if (size && !this.going) {
      this.feed += dt * 46 * (0.6 + 0.4 * this.share);
      for (; this.feed > 1; this.feed--) {
        const off = (Math.random() + Math.random() - 1) * size * 0.36, mid = 1 - Math.abs(off) / (size * 0.36);
        this.flames.push({ x: x + off, y: y - size * 0.13, vx: -off * 0.5, vy: -size * (0.62 + 0.75 * mid) * (0.72 + 0.28 * fed), life: 0, pace: 1 / (0.75 + 0.5 * mid + Math.random() * 0.25), size: size * (0.2 + 0.15 * mid + 0.06 * Math.random()) * (0.85 + 0.15 * fed) });
      }
    }
    for (const f of this.flames) {
      f.life += dt * f.pace;
      f.vx += (this.lean * size * 1.5 * f.life + Math.sin(this.clock * 3.1 + f.y * 0.05) * size * 0.12 - f.vx) * Math.min(1, dt * 2.6);
      f.x += f.vx * dt;
      f.y += f.vy * dt * (1 - 0.35 * f.life);
    }
    this.flames = this.flames.filter((f) => f.life < 1);
    this.spit -= dt * (0.35 + 0.65 * this.force.count) * (1 + 9 * this.stir) * this.share;
    while (this.spit < 0 && !this.going) {
      this.spit += 0.22;
      const far = !size || Math.random() < 0.22;
      if (!empty && far && Math.random() < 0.5) continue;
      this.embers.push({ x: far ? Math.random() * width : x + (Math.random() - 0.5) * size * 0.5, y: far ? this.stage.height + 6 : y - size * (0.3 + Math.random() * 0.4), vx: (Math.random() - 0.5) * 30, vy: -(46 + Math.random() * 62) * (0.8 + 0.2 * this.force.speed), life: 0, pace: 1 / (3.4 + Math.random() * 4.6), size: 0.7 + Math.random() * 1.2, phase: Math.random() * TAU });
      if (this.embers.length > 190) this.embers.shift();
    }
    for (const e of this.embers) {
      e.life += dt * e.pace;
      const swirl = 26 * Math.sin(this.clock * 0.9 + e.phase + e.y * 0.011) + 13 * Math.sin(this.clock * 2.1 + e.phase * 2);
      e.vx += (swirl + this.lean * 60 + this.wind * 90 - e.vx) * Math.min(1, dt * 1.3);
      e.vy += (-(34 + 26 * (1 - e.life)) - e.vy) * Math.min(1, dt * 0.5);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    this.embers = this.embers.filter((e) => e.life < 1 && e.y > -10);
  }

  private roast(dt: number, pointer: Pointer, d: number): void {
    const { x, y, size } = this.at, near = !!size && this.stage.empty && pointer.inside && !this.going && d < size * 1.75 && pointer.y > this.stage.roof.bottom + 46;
    this.hold = clamp(this.hold + (near ? dt / 0.35 : -dt / 0.5), 0, 1);
    if (this.hold <= 0) { this.away += dt; if (this.away > FRESH) this.toast = 0; return; }
    this.away = 0;
    const k = Math.min(1, dt * 11);
    if (this.hold < 0.1 && near) this.hand = { x: pointer.x, y: pointer.y };
    if (near) { this.hand.x += (pointer.x - this.hand.x) * k; this.hand.y += (pointer.y - this.hand.y) * k; }
    const heat = clamp(1.25 - Math.hypot(this.hand.x - x, this.hand.y - (y - size * 0.75)) / (size * 1.1), 0, 1);
    this.toast = Math.min(BURNT, this.toast + dt * heat);
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    this.haze = haze(rgb(paint.ink('--ft-flame-glow')));
    this.blobs = ['--ft-flame-1', '--ft-flame-2', '--ft-flame-3'].map((token) => {
      const art = document.createElement('canvas'), c = art.getContext('2d') as Ctx, tone = rgb(paint.ink(token));
      art.width = art.height = SPARK * 2;
      const g = c.createRadialGradient(SPARK, SPARK, 0, SPARK, SPARK, SPARK);
      g.addColorStop(0, `rgba(${tone},.85)`);
      g.addColorStop(0.35, `rgba(${tone},.5)`);
      g.addColorStop(0.7, `rgba(${tone},.12)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, SPARK * 2, SPARK * 2);
      return art;
    });
    this.pit = this.logs(paint);
  }

  private logs(paint: Paint): HTMLCanvasElement {
    const art = document.createElement('canvas'), c = art.getContext('2d') as Ctx;
    art.width = 480;
    art.height = 200;
    c.translate(240, 128);
    const stone = (x: number, y: number, w: number, h: number, turn: number): void => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      const g = c.createLinearGradient(0, -h, 0, h);
      g.addColorStop(0, paint.ink('--ft-stone-light'));
      g.addColorStop(0.45, paint.ink('--ft-stone'));
      g.addColorStop(1, paint.ink('--ft-stone-deep'));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, w, h, 0, 0, TAU);
      c.fill();
      c.restore();
    };
    for (const [x, y, w, h] of [[-118, 18, 24, 16], [-74, 8, 21, 13], [78, 9, 22, 14], [120, 19, 23, 16], [-30, 4, 20, 11], [32, 4, 20, 11]]) stone(x, y, w, h, x * 0.001);
    const log = (x: number, y: number, long: number, thick: number, turn: number): void => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      const g = c.createLinearGradient(0, -thick, 0, thick);
      g.addColorStop(0, paint.ink('--ft-log-light'));
      g.addColorStop(0.4, paint.ink('--ft-log'));
      g.addColorStop(1, paint.ink('--ft-log-deep'));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(-long / 2, -thick, long, thick * 2, thick * 0.7);
      c.fill();
      c.strokeStyle = paint.ink('--ft-log-deep');
      c.lineWidth = 1.6;
      c.globalAlpha = 0.55;
      c.beginPath();
      for (const v of [-0.4, 0.05, 0.5]) { c.moveTo(-long * 0.42, v * thick); c.bezierCurveTo(-long * 0.1, v * thick - 3, long * 0.12, v * thick + 3, long * 0.34, v * thick - 1); }
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = paint.ink('--ft-log-end');
      c.beginPath();
      c.ellipse(long / 2 - 3, 0, thick * 0.55, thick * 0.94, 0, 0, TAU);
      c.fill();
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(long / 2 - 3, 0, thick * 0.28, thick * 0.5, 0, 0, TAU);
      c.stroke();
      c.restore();
    };
    log(-12, 14, 190, 13, -0.24);
    log(16, 14, 188, 13, Math.PI + 0.25);
    log(0, 26, 176, 14, 0.03);
    for (const [x, y, w, h] of [[-96, 36, 27, 17], [-48, 44, 25, 15], [4, 47, 27, 15], [55, 44, 25, 15], [101, 35, 26, 17]]) stone(x, y, w, h, x * -0.001);
    return art;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const { empty } = this.stage, { x, y, size } = this.at, calm = this.lift * (empty ? 1 : 0.62), slow = 0.9 + 0.06 * Math.sin(this.clock * 0.83) + 0.04 * Math.sin(this.clock * 1.31 + 1);
    this.stars.draw(ctx, paint, this.clock, calm * 0.8);
    if (empty) this.land.draw(ctx, paint, this.lift);
    if (size) {
      const wide = size * (empty ? 8.4 : 4), power = Number(paint.ink('--ft-flame-power'));
      ctx.globalAlpha = calm * slow * power * 0.8;
      if (this.haze) ctx.drawImage(this.haze, x - wide / 2, y - size * 0.5 - wide * 0.36, wide, wide * 0.72);
      if (this.pit) { const w = size * 2.6; ctx.globalAlpha = this.lift; ctx.drawImage(this.pit, x - w / 2, y - w * 0.25, w, (w * 200) / 480); }
      for (const f of this.flames) {
        const up = f.life, band = up < 0.26 ? 2 : up < 0.6 ? 1 : 0, r = f.size * (1.05 - 0.62 * up) * (up < 0.12 ? 0.6 + up * 3.4 : 1);
        ctx.globalAlpha = this.lift * power * Math.min(1, up * 7) * (1 - up) ** 0.75 * 0.3;
        ctx.drawImage(this.blobs[band], f.x - r, f.y - r * 1.35, r * 2, r * 2.7);
      }
      this.blaze(ctx, paint);
    }
    ctx.fillStyle = paint.ink('--ft-ember');
    for (const e of this.embers) {
      const a = Math.min(1, e.life * 9) * (1 - e.life) ** 0.8 * calm;
      if (e.size > 1.2) { ctx.globalAlpha = a * 0.5; ctx.drawImage(this.blobs[1], e.x - 7, e.y - 7, 14, 14); }
      ctx.globalAlpha = a * (0.86 + 0.14 * Math.sin(this.clock * 1.7 + e.phase));
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (1 - 0.45 * e.life), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private blaze(ctx: Ctx, paint: Paint): void {
    const { x, y, size } = this.at, fed = 0.74 + 0.26 * Math.sqrt(this.force.count) + 0.14 * this.stir, t = this.clock, foot = y + size * 0.02;
    LAYERS.forEach(({ from, to, high, wide, alpha }, n) => {
      const rise = size * high * fed * this.lift, skin = ctx.createLinearGradient(0, foot, 0, foot - rise);
      skin.addColorStop(0, paint.ink(from));
      skin.addColorStop(0.55, paint.ink(from));
      skin.addColorStop(1, paint.ink(to));
      ctx.fillStyle = skin;
      ctx.globalAlpha = this.lift * alpha;
      ctx.beginPath();
      for (const [at, tall, seed] of TONGUES) {
        const s = seed + n * 1.7, reach = rise * tall * (0.86 + 0.1 * Math.sin(t * 2.3 + s) + 0.07 * Math.sin(t * 3.7 + s * 2)), half = size * wide * (0.42 + 0.3 * tall), bx = x + at * size * wide * 1.5;
        const drift = (this.lean * 0.5 - at * 0.42) * reach, sway = size * 0.075 * Math.sin(t * 2.6 - 1.2 + s), tip = size * 0.1 * Math.sin(t * 2.6 + s + 0.9);
        ctx.moveTo(bx - half * 0.62, foot);
        ctx.bezierCurveTo(bx - half * 1.25 + sway * 0.4, foot - reach * 0.28, bx - half * 0.42 + drift * 0.5 + sway, foot - reach * 0.6, bx + drift + tip, foot - reach);
        ctx.bezierCurveTo(bx + half * 0.16 + drift * 0.6 + sway, foot - reach * 0.68, bx + half * 1.3 + sway * 0.4, foot - reach * 0.34, bx + half * 0.62, foot);
        ctx.quadraticCurveTo(bx, foot + size * 0.07, bx - half * 0.62, foot);
      }
      ctx.moveTo(x + size * wide * 1.62, foot - size * 0.02);
      ctx.ellipse(x, foot - size * 0.02, size * wide * 1.62, size * 0.085, 0, 0, TAU);
      ctx.fill();
    });
  }

  frontDue(): boolean { return this.onlyWhile(this.hold > 0.01); }

  paintFront(ctx: Ctx, paint: Paint): void {
    if (this.hold <= 0.01) return;
    const { x, y } = this.hand, side = x >= this.at.x ? 1 : -1, fx = this.stage.width * 0.5 + side * this.at.size * 3.6, fy = this.stage.height + 20, turn = Math.atan2(fy - y, fx - x), done = clamp(this.toast / TOASTED, 0, 1), over = clamp((this.toast - TOASTED) / (BURNT - TOASTED), 0, 1);
    const pale = rgb(paint.ink('--ft-mallow')), gold = rgb(paint.ink('--ft-mallow-toast')), dark = rgb(paint.ink('--ft-mallow-burnt'));
    const body = over > 0 ? mixed(gold, dark, over * 0.85) : mixed(pale, gold, done), low = over > 0 ? mixed(gold, dark, Math.min(1, over + 0.25)) : mixed(pale, gold, Math.min(1, done * 1.5 + 0.12));
    ctx.save();
    ctx.globalAlpha = this.hold * this.lift;
    ctx.strokeStyle = paint.ink('--ft-twig');
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo((fx + x) / 2, (fy + y) / 2 - 10, x, y);
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const w = 19 * (1 + 0.1 * done), h = 15 * (1 + 0.12 * done), g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, body);
    g.addColorStop(1, low);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 5);
    ctx.fill();
    ctx.globalAlpha *= 0.28;
    ctx.strokeStyle = paint.ink('--ft-mallow-burnt');
    ctx.lineWidth = 1;
    ctx.stroke();
    if (done > 0.45) {
      ctx.globalAlpha = this.hold * this.lift * (done - 0.45) * 0.8;
      ctx.fillStyle = paint.ink('--ft-mallow-burnt');
      for (const [px, py, r] of [[-5, 3, 2], [2, 4.6, 1.7], [5.4, 1.4, 1.4], [-1, -4, 1.2]]) { ctx.beginPath(); ctx.ellipse(px, py, r * 1.5, r, 0.4, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }
}
