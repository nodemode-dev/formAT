import type { Drift } from './drift';
import { clamp, TAU, type Ctx, type Paint, type Pointer } from './scene';

export interface Round { x: number; y: number; r: number; turn: number; bumps: number }
interface Part extends Round { want: number; hop: number; rate: number; fromX: number; fromY: number; lean: number }
type BitKind = 'nose' | 'hat' | 'scarf' | 'arm' | 'coal';
interface Bit { kind: BitKind; x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; rest: number; seed: number; wool: number }

const GROWS = ['armLeft', 'armRight', 'button0', 'button1', 'button2', 'eyeLeft', 'eyeRight', 'mouth', 'nose', 'scarf', 'hat'] as const;
type Detail = (typeof GROWS)[number];

const WOOLS = [['--ft-wool', '--ft-wool-deep'], ['--ft-wool-pine', '--ft-wool-pine-deep']] as const;
const REST = 0.9;
const EACH = 0.27;
const POP = 0.36;
const SNUG = 0.8;
const SWAY = 8;
const TIPS = 0.5;
const GRACE = 1.5;
const HARD = 480;
const MAX_BITS = 26;

const pop = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.9 * (t - 1) ** 3 + 1.9 * (t - 1) ** 2);
const blend = (a: number, b: number, k: number): number => a + (b - a) * k;

const dotted = new WeakMap<Paint, Map<string, CanvasPattern>>();
let fine = 1;

export const sharp = (ctx: Ctx): number => fine = ctx.getTransform().a || 1;

export function dots(ctx: Ctx, paint: Paint, token: string): CanvasPattern {
  let made = dotted.get(paint);
  if (!made) dotted.set(paint, made = new Map());
  const had = made.get(token);
  if (had) return had;
  const tile = document.createElement('canvas'), t = tile.getContext('2d') as Ctx;
  tile.width = tile.height = 96;
  t.fillStyle = paint.ink(token);
  for (let i = 0; i < 1900; i++) { t.globalAlpha = 0.4 + Math.random() * 0.6; t.fillRect(Math.random() * 96 | 0, Math.random() * 96 | 0, Math.random() < 0.25 ? 2 : 1, 1); }
  const pattern = ctx.createPattern(tile, 'repeat') as CanvasPattern;
  pattern.setTransform(new DOMMatrix().scale(1 / fine));
  made.set(token, pattern);
  return pattern;
}

export function paintBall(ctx: Ctx, paint: Paint, b: Round): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.beginPath();
  for (let i = 0; i <= 54; i++) {
    const a = (i / 54) * TAU, k = a - b.turn, r = b.r * (1 + 0.02 * Math.sin(k * 3 + b.bumps) + 0.014 * Math.sin(k * 5 + b.bumps * 2) + 0.008 * Math.sin(k * 9));
    if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.fillStyle = paint.snow;
  ctx.fill();
  ctx.strokeStyle = paint.shade;
  ctx.globalAlpha *= 0.4;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.globalAlpha /= 0.4;
  ctx.clip();
  paint.grain.forEach((grain, band) => {
    const off = b.r * (0.2 + band * 0.17);
    ctx.beginPath();
    ctx.rect(-b.r * 1.2, -b.r * 1.2, b.r * 2.4, b.r * 2.4);
    ctx.arc(-off, -off, b.r * 1.06, 0, TAU, true);
    ctx.fillStyle = grain;
    ctx.fill('evenodd');
  });
  ctx.globalAlpha *= 0.42;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.7, b.r * 0.035);
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = b.turn + b.bumps + i * 2.4, d = b.r * (0.3 + 0.09 * i), span = 0.16 + 0.07 * ((i * 5) % 4);
    ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    ctx.arc(0, 0, d, a, a + span);
  }
  ctx.stroke();
  ctx.restore();
}

export class Sprite {
  private readonly sheet = document.createElement('canvas');
  private key = '';
  private paint: Paint | null = null;

  draw(ctx: Ctx, paint: Paint, ratio: number, key: string, half: number, zoom: number, render: (ctx: Ctx) => void): void {
    const full = `${key}|${ratio}`;
    if (full !== this.key || paint !== this.paint) {
      this.key = full;
      this.paint = paint;
      this.sheet.width = this.sheet.height = Math.ceil(half * 2 * ratio);
      const t = this.sheet.getContext('2d') as Ctx;
      t.setTransform(ratio, 0, 0, ratio, half * ratio, half * ratio);
      render(t);
    }
    ctx.drawImage(this.sheet, -half * zoom, -half * zoom, (this.sheet.width / ratio) * zoom, (this.sheet.height / ratio) * zoom);
  }
}

function stone(ctx: Ctx, paint: Paint, x: number, y: number, r: number, tall: number, seed: number): void {
  if (r <= 0.05) return;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = seed + (i / 7) * TAU, k = r * (0.92 + 0.13 * Math.sin(seed * 7 + i * 2.6));
    if (i) ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * tall);
    else ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k * tall);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.35;
  ctx.fillStyle = ctx.strokeStyle = paint.ink('--ft-coal');
  ctx.fill();
  ctx.stroke();
  if (r < 1.1) return;
  ctx.fillStyle = paint.snow;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * tall * 0.38, r * 0.26, r * 0.2, -0.6, 0, TAU);
  ctx.fill();
}

function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, bend: number): void {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, mx = (x0 + x1) / 2 + nx * bend, my = (y0 + y1) / 2 + ny * bend, w = (w0 + w1) / 4;
  ctx.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2);
  ctx.quadraticCurveTo(mx + nx * w, my + ny * w, x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
  ctx.quadraticCurveTo(mx - nx * w, my - ny * w, x0 - nx * w0 / 2, y0 - ny * w0 / 2);
  ctx.closePath();
}

function paintArm(ctx: Ctx, paint: Paint, long: number, seed: number): void {
  const w = Math.max(1.1, long * 0.075), k = 0.5 + 0.5 * Math.sin(seed * 9), fork = long * (0.6 + 0.08 * k), tip = -long * 0.05;
  ctx.fillStyle = paint.ink('--ft-twig');
  ctx.beginPath();
  limb(ctx, 0, 0, long, tip, w, w * 0.42, -long * (0.05 + 0.05 * k));
  limb(ctx, fork, -long * 0.055, long * 0.93, -long * (0.29 + 0.07 * k), w * 0.55, w * 0.3, long * 0.03);
  limb(ctx, fork + long * 0.14, -long * 0.045, long * 0.99, long * (0.15 + 0.05 * k), w * 0.5, w * 0.28, -long * 0.02);
  limb(ctx, long * 0.3, -long * 0.03, long * 0.37, long * 0.1, w * 0.45, w * 0.25, 0);
  ctx.fill();
  ctx.strokeStyle = paint.snow;
  ctx.lineCap = 'round';
  ctx.lineWidth = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(long * 0.36, -w * 0.5 - long * 0.028);
  ctx.quadraticCurveTo(long * 0.46, -w * 0.62 - long * 0.036, long * 0.55, -w * 0.5 - long * 0.034);
  ctx.moveTo(long * 0.72, -w * 0.4 - long * 0.052);
  ctx.lineTo(long * 0.79, -w * 0.4 - long * 0.053);
  ctx.stroke();
}

function paintNose(ctx: Ctx, paint: Paint, r: number, dx: number, dy: number): void {
  const reach = Math.hypot(dx, dy), long = r * (0.2 + 0.82 * Math.min(1, reach)), w = r * 0.155, a = Math.atan2(dy, dx);
  ctx.save();
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(0, -w);
  ctx.bezierCurveTo(long * 0.3, -w * 1.05, long * 0.7, -w * 0.42, long, -w * 0.1);
  ctx.quadraticCurveTo(long * 1.05, w * 0.12, long * 0.97, w * 0.2);
  ctx.bezierCurveTo(long * 0.66, w * 0.62, long * 0.3, w * 1.02, 0, w);
  ctx.bezierCurveTo(-w * 0.95, w * 0.8, -w * 0.95, -w * 0.8, 0, -w);
  ctx.closePath();
  ctx.fillStyle = paint.ink('--ft-carrot');
  ctx.fill();
  ctx.fillStyle = dots(ctx, paint, '--ft-carrot-deep');
  ctx.beginPath();
  const down = Math.cos(a) < 0 ? -1 : 1;
  ctx.moveTo(-w * 0.6, w * 0.45 * down);
  ctx.quadraticCurveTo(long * 0.4, w * 0.2 * down, long * 0.96, w * 0.02 * down);
  ctx.quadraticCurveTo(long, w * 0.12 * down, long * 0.95, w * 0.16 * down);
  ctx.bezierCurveTo(long * 0.66, w * 0.56 * down, long * 0.3, w * 0.98 * down, 0, w * 0.96 * down);
  ctx.quadraticCurveTo(-w * 0.45, w * 0.9 * down, -w * 0.6, w * 0.45 * down);
  ctx.fill();
  ctx.strokeStyle = paint.ink('--ft-carrot-deep');
  ctx.lineWidth = Math.max(0.5, r * 0.028);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [at, side, len] of [[0.16, -1, 0.8], [0.34, 1, 0.75], [0.5, -1, 0.6], [0.68, 1, 0.5]]) {
    const edge = w * (1 - at * 0.8) * side;
    ctx.moveTo(long * at, edge);
    ctx.quadraticCurveTo(long * (at + 0.05), edge * (1 - len * 0.5), long * (at + 0.02), edge * (1 - len));
  }
  ctx.stroke();
  ctx.restore();
}

function paintHat(ctx: Ctx, paint: Paint, r: number, wool: number): void {
  const [cloth, deep] = WOOLS[wool % WOOLS.length], shade = dots(ctx, paint, deep);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, r * 0.04);
  ctx.bezierCurveTo(-r * 0.8, -r * 0.55, -r * 0.42, -r * 0.84, r * 0.03, -r * 0.86);
  ctx.bezierCurveTo(r * 0.46, -r * 0.86, r * 0.8, -r * 0.52, r * 0.72, r * 0.04);
  ctx.closePath();
  ctx.fillStyle = paint.ink(cloth);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = paint.snow;
  ctx.lineWidth = r * 0.085;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const k = i / 12, x = blend(-r * 0.86, r * 0.86, k), y = -r * (0.34 + 0.06 * Math.sin(k * Math.PI)) + (i % 2 ? r * 0.1 : -r * 0.02);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.rect(-r, -r, r * 2, r * 1.2);
  ctx.ellipse(-r * 0.3, -r * 0.28, r * 0.82, r * 0.72, -0.2, 0, TAU, true);
  ctx.fill('evenodd');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-r * 0.8, -r * 0.13);
  ctx.quadraticCurveTo(0, r * 0.05, r * 0.8, -r * 0.13);
  ctx.quadraticCurveTo(r * 0.94, -r * 0.02, r * 0.86, r * 0.13);
  ctx.quadraticCurveTo(0, r * 0.34, -r * 0.86, r * 0.13);
  ctx.quadraticCurveTo(-r * 0.94, -r * 0.02, -r * 0.8, -r * 0.13);
  ctx.closePath();
  ctx.fillStyle = paint.ink(cloth);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(r * 0.3, -r, r, r * 2);
  ctx.strokeStyle = paint.ink(deep);
  ctx.lineWidth = Math.max(0.55, r * 0.036);
  ctx.beginPath();
  for (let i = -6; i <= 6; i++) { const x = i * r * 0.137, sag = r * 0.19 * (1 - (x / r) ** 2); ctx.moveTo(x, sag - r * 0.15); ctx.lineTo(x * 1.03, sag + r * 0.04); }
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = ctx.strokeStyle = paint.snow;
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * TAU, d = r * (i % 2 ? 0.17 : 0.235);
    ctx.lineTo(r * 0.03 + Math.cos(a) * d, -r * 0.98 + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = paint.grain[2];
  ctx.beginPath();
  ctx.arc(r * 0.08, -r * 0.93, r * 0.2, -0.5, 2.2);
  ctx.fill();
  ctx.restore();
}

function paintTail(ctx: Ctx, paint: Paint, long: number, wide: number, wool: number, blow: number, clock: number, seed: number): void {
  const [cloth, deep] = WOOLS[wool % WOOLS.length], n = 9, left: number[] = [], right: number[] = [];
  let x = 0, y = 0;
  const calm = Math.min(1, Math.abs(blow)), step = long / n;
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = Math.PI / 2 - blow * (0.5 + 0.75 * k) + Math.sin(clock * (2.2 + calm * 4.4) - k * 3.4 + seed) * (0.05 + 0.34 * calm) * (0.3 + k);
    const w = wide * (0.44 + 0.1 * k);
    left.push(x - Math.sin(a) * w, y + Math.cos(a) * w);
    right.push(x + Math.sin(a) * w, y - Math.cos(a) * w);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
  }
  const edge = (i: number, side: number[]): [number, number] => [side[i * 2], side[i * 2 + 1]];
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = paint.ink(cloth);
  ctx.lineWidth = Math.max(0.7, wide * 0.13);
  ctx.beginPath();
  const [lx, ly] = edge(n, left), [rx, ry] = edge(n, right), [ax, ay] = edge(n - 1, left);
  for (let i = 0; i <= 5; i++) { const k = i / 5, fx = blend(lx, rx, k), fy = blend(ly, ry, k); ctx.moveTo(fx, fy); ctx.lineTo(fx + (lx - ax) * (1 + 0.25 * (i % 2)), fy + (ly - ay) * (1 + 0.25 * (i % 2))); }
  ctx.stroke();
  const trace = (from: number, to: number): void => {
    ctx.beginPath();
    for (let i = from; i <= to; i++) ctx.lineTo(...edge(i, left));
    for (let i = to; i >= from; i--) ctx.lineTo(...edge(i, right));
    ctx.closePath();
  };
  trace(0, n);
  ctx.fillStyle = paint.ink(cloth);
  ctx.fill();
  ctx.fillStyle = paint.snow;
  for (const at of [n - 2, n - 4]) { trace(at, at + 1); ctx.fill(); }
  ctx.beginPath();
  for (let i = 0; i <= n; i++) ctx.lineTo(...edge(i, right));
  for (let i = n; i >= 0; i--) ctx.lineTo(blend(left[i * 2], right[i * 2], 0.55), blend(left[i * 2 + 1], right[i * 2 + 1], 0.55));
  ctx.closePath();
  ctx.fillStyle = dots(ctx, paint, deep);
  ctx.fill();
}

function paintBand(ctx: Ctx, paint: Paint, r: number, wool: number): void {
  const [cloth, deep] = WOOLS[wool % WOOLS.length], w = r * 0.88, t = r * 0.36;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-w, -t * 0.5);
  ctx.quadraticCurveTo(0, t * 0.55, w, -t * 0.5);
  ctx.quadraticCurveTo(w * 1.12, -t * 0.02, w * 0.97, t * 0.42);
  ctx.quadraticCurveTo(0, t * 1.42, -w * 0.97, t * 0.42);
  ctx.quadraticCurveTo(-w * 1.12, -t * 0.02, -w, -t * 0.5);
  ctx.closePath();
  ctx.fillStyle = paint.ink(cloth);
  ctx.fill();
  ctx.clip();
  ctx.lineWidth = t * 0.22;
  ctx.strokeStyle = paint.snow;
  ctx.beginPath();
  for (const x of [-0.62, -0.42, 0.08]) { const sag = t * (1 - x * x); ctx.moveTo(w * x, sag * 0.55 - t * 0.6); ctx.lineTo(w * (x + 0.04), sag * 0.95 + t * 0.6); }
  ctx.stroke();
  ctx.fillStyle = dots(ctx, paint, deep);
  ctx.beginPath();
  ctx.ellipse(w * 0.55, t * 1.05, w * 1.35, t * 0.8, -0.16, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export class Snowman {
  parts: Part[] = [];
  x: number;
  y: number;
  away = false;
  down: { dir: number; from: number; hard: boolean } | null = null;
  calm = GRACE;
  private readonly seed = Math.random() * 6;
  private readonly cock = (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.12);
  private readonly smile = 0.8 + Math.random() * 0.5;
  private size = 1;
  private fit = 1;
  private tilt = 0;
  private swing = 0;
  private squash = 0;
  private bounce = 0;
  private grown = -REST;
  private clock = Math.random() * 20;
  private look = { x: -0.6, y: 0 };
  private blow = 0;
  private blink = 1 + Math.random() * 5;
  private near = 0;
  private wave = 0;
  private again = 0;
  private rise = 1;
  private hush = 0;
  private aim: number;
  private headOnly = false;
  private heap = 3;
  private ratio = 1;
  private readonly balls = [new Sprite(), new Sprite(), new Sprite()];
  private readonly band = new Sprite();
  private readonly cap = new Sprite();

  constructor(base: Round, public high: boolean, readonly wool = Math.random() < 0.55 ? 0 : 1) {
    this.x = this.aim = base.x;
    this.y = base.y + base.r * SNUG;
    this.parts.push({ x: base.x, y: base.y, r: base.r, want: base.r, turn: base.turn, bumps: base.bumps, hop: 1, rate: 1, fromX: 0, fromY: 0, lean: 0 });
  }

  get base(): Part { return this.parts[0]; }
  get top(): Part { return this.parts[this.parts.length - 1]; }
  get full(): boolean { return this.parts.length > 2; }
  get steady(): boolean { return this.parts.every((p) => p.hop >= 1) && Math.abs(this.tilt) < 0.12; }
  get hopping(): boolean { return this.top.hop < 1; }

  add(ball: Round): void {
    this.parts.push({ x: ball.x, y: ball.y, r: ball.r / this.size, want: ball.r, turn: ball.turn, bumps: ball.bumps, hop: 0, rate: 1 / clamp(0.34 + Math.hypot(ball.x - this.x, ball.y - this.top.y) / 620, 0.36, 0.62), fromX: ball.x, fromY: ball.y, lean: 0 });
    this.balance();
    this.calm = GRACE;
    this.grown = -REST - 0.4;
  }

  drop(from: number): void {
    this.down = null;
    this.parts.length = from;
    this.balance();
    this.tilt *= 0.4;
    this.grown = -1.6;
    this.calm = 0.5;
  }

  private balance(): void {
    const [base, ...rest] = this.parts, sizes = rest.map((p) => p.r).sort((a, b) => b - a), low = rest.length > 1 ? 0.72 : 0.64;
    let under = base.r;
    base.want = base.r;
    rest.forEach((p, i) => { p.want = under = clamp(sizes[i], under * low, under * 0.78); });
  }

  private get height(): number {
    const { parts } = this;
    let h = parts[0].want * (1 + SNUG);
    for (let i = 1; i < parts.length; i++) h += (parts[i - 1].want + parts[i].want) * SNUG - parts[i - 1].want + parts[i].want;
    return h + parts[parts.length - 1].want * 0.86;
  }

  settleOn(field: Drift): void { this.y = this.seat(field); this.arrange(); }

  place(x: number, want: number, room: number, how: 'set' | 'glide' | 'rise' = 'set'): void {
    this.aim = x;
    if (how !== 'glide') this.x = x;
    this.fit = Math.min(want / this.base.want, room / this.height);
    if (how !== 'rise') return;
    this.size = this.fit;
    this.rise = 0;
    this.tilt = this.swing = 0;
    for (const p of this.parts) { p.hop = 1; p.r = p.want; }
  }

  finish(): void {
    this.grown = 99;
    this.size = this.fit;
    this.rise = 1;
    this.squash = this.bounce = 0;
    this.blink = 3;
    for (const p of this.parts) { p.hop = 1; p.r = p.want; }
    this.look ={ x: 0.62, y: -0.12 };
    this.blow = -0.35;
    this.clock = 0.4;
    this.arrange();
  }

  reach(r: number): boolean { return this.parts.length < 3 && r < this.base.want * this.fit * 1.12; }

  seat(field: Drift): number {
    const r = this.base.r * this.size * 0.6;
    return Math.max(field.top(this.x), field.top(this.x - r), field.top(this.x + r));
  }

  step(dt: number, pointer: Pointer, field: Drift, breeze: number, spray: (x: number, y: number, count: number, speed: number) => void): void {
    this.clock += dt;
    this.calm = Math.max(0, this.calm - dt);
    this.hush = Math.max(0, this.hush - dt);
    this.rise = Math.min(1, this.rise + dt / 0.6);
    this.size += (this.fit - this.size) * Math.min(1, dt * 2.4);
    this.x += (this.aim - this.x) * Math.min(1, dt * 3);
    this.heap -= dt;
    const foot = this.base.r * this.size;
    if (this.heap > 0) for (const at of [-1.5, 0, 1.5]) if (field.at(this.x + at * foot) < field.limit(this.x) * (at ? 0.4 : 0.52)) field.add(this.x + at * foot, foot * 15 * dt, foot * 1.8);
    this.y +=(this.seat(field) - this.y) * Math.min(1, dt * 7);
    for (const p of this.parts) {
      if (p.hop < 1) {
        p.hop = Math.min(1, p.hop + dt * p.rate);
        p.turn += dt * (p.fromX < this.x ? 5.5 : -5.5) * (1 - p.hop * 0.7);
        if (p.hop < 1) continue;
        this.bounce -= 2.3;
        this.swing += (p.fromX < this.x ? 1 : -1) * 0.7;
        spray(p.x, p.y + p.r * this.size * 0.8, 9, 90);
      } else p.r += (p.want - p.r) * Math.min(1, dt * 2.6);
    }
    this.bounce += (-this.squash * 210 - this.bounce * 11) * dt;
    this.squash += this.bounce * dt;
    this.swing += (-this.tilt * SWAY * SWAY - this.swing * 2) * dt;
    this.tilt += this.swing * dt;
    if (this.parts.length > 1 && this.steady) this.grown += dt;
    this.arrange();
    this.watch(dt, pointer);
    this.blow += (clamp(breeze / 62, -1.05, 1.05) - this.blow) * Math.min(1, dt * 1.8);
  }

  private watch(dt: number, pointer: Pointer): void {
    const { x, y } = this.top, dx = pointer.x - x, dy = pointer.y - y, d = Math.hypot(dx, dy), slow = Math.hypot(pointer.vx, pointer.vy) < 240;
    const idle = Math.sin(this.clock * 0.23 + this.seed) * 0.9, k = Math.min(1, dt * 5);
    const wantX = pointer.inside ? clamp(dx / 190, -1, 1) : Math.abs(idle) < 0.35 ? Math.sign(idle) * 0.35 : idle, wantY = pointer.inside ? clamp(dy / 230, -0.9, 0.7) : 0;
    this.look.x += (wantX - this.look.x) * k;
    this.look.y += (wantY - this.look.y) * k;
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 2.2 + Math.random() * 4.5;
    this.near = pointer.inside && slow && d < 150 ? this.near + dt : 0;
    this.wave = Math.max(0, this.wave - dt);
    this.again = Math.max(0, this.again - dt);
    if (this.near > 0.7 && !this.again && this.grown > 2) { this.wave = 1.7; this.again = 9; }
  }

  private arrange(): void {
    let x = this.x, y = this.y, under = 0;
    this.parts.forEach((p, i) => {
      const r = p.r * this.size, lean = this.tilt * (0.6 + 0.4 * i), gap = i ? (under + r) * SNUG : r * SNUG, tight = 1 + this.squash * (0.6 + 0.4 * i);
      x += Math.sin(lean) * gap;
      y -= Math.cos(lean) * gap * tight;
      p.lean = lean;
      if (p.hop >= 1) { p.x = x; p.y = y; }
      else {
        const k = p.hop, up = Math.max(16, r * 1.1) + Math.max(0, p.fromY - y) * 0.12;
        p.x = blend(p.fromX, x, k * k * (3 - 2 * k));
        p.y = blend(p.fromY, y, k) - Math.sin(k * Math.PI) * up * (1.15 - 0.3 * k);
      }
      under = r;
    });
  }

  radius(i: number): number { return this.parts[i].r * this.size; }

  brush(from: { x: number; y: number }, to: { x: number; y: number }, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    if (this.away || this.calm || this.hush || speed < HARD) return;
    const dx = to.x - from.x, dy = to.y - from.y, long = dx * dx + dy * dy || 1;
    let met = -1, low = this.parts.length;
    this.parts.forEach((p, i) => {
      const k = clamp(((p.x - from.x) * dx + (p.y - from.y) * dy) / long, 0, 1);
      if (Math.hypot(from.x + dx * k - p.x, from.y + dy * k - p.y) < p.r * this.size + 3) { met = i; low = Math.min(low, i); }
    });
    if (met < 0) return;
    this.hush = 0.22;
    const side = Math.sign(vx) || 1;
    this.shove(side * clamp((speed - HARD) / 370, 0, 6) * (Math.abs(vx) > Math.abs(vy) * 0.5 ? 1 : 0.45) * (0.88 + 0.08 * met), low === this.parts.length - 1);
  }

  shove(by: number, topOnly = false): void {
    if (this.away) return;
    this.swing = clamp(this.swing + by, -7, 7);
    this.headOnly = topOnly;
  }

  tips(): boolean {
    if (this.down || this.away || Math.abs(this.tilt) < TIPS) return !!this.down;
    this.down = { dir: Math.sign(this.tilt), from: this.headOnly ? this.parts.length - 1 : 0, hard: Math.abs(this.swing) > 1.6 };
    return true;
  }

  scatter(from: number): Bit[] {
    const out: Bit[] = [], top = this.top, r = top.r * this.size, n = this.parts.length, dir = Math.sign(this.tilt) || 1, push = 90 + Math.abs(this.swing) * 60;
    const fling = (kind: BitKind, x: number, y: number, size: number, turn: number): void => {
      out.push({ kind, x, y, vx: dir * push * (0.5 + Math.random() * 1.1) + (Math.random() - 0.5) * 90, vy: -170 - Math.random() * 240, turn, spin: dir * (3 + Math.random() * 8), size, rest: 0, seed: Math.random() * 6, wool: this.wool });
    };
    if (this.has('nose') > 0.5) fling('nose', top.x + this.look.x * r, top.y, r, 0);
    if (this.has('hat') > 0.5) fling('hat', top.x, top.y - r * 0.7, r, this.tilt + this.cock);
    for (const eye of [-1, 1]) if (this.has('eyeLeft') > 0.5) fling('coal', top.x + eye * r * 0.3, top.y - r * 0.2, r * 0.13, 0);
    if (from === 0 || n - 1 === from) if (this.has('scarf') > 0.5) fling('scarf', top.x, top.y + r * 0.8, r, 0);
    if (from > (n > 2 ? 1 : 0)) return out;
    const body = this.parts[n > 2 ? 1 : 0], wide = body.r * this.size;
    if (this.has('armLeft') > 0.5) fling('arm', body.x - wide, body.y, wide * 1.3, Math.PI + 0.5);
    if (this.has('armRight') > 0.5) fling('arm', body.x + wide, body.y, wide * 1.3, -0.5);
    if (this.has('button0') > 0.5) for (let i = 0; i < 3; i++) fling('coal', body.x, body.y + (i - 1) * wide * 0.4, wide * 0.09, 0);
    return out;
  }

  private has(what: Detail): number { return pop((this.grown - GROWS.indexOf(what) * EACH) / POP); }

  paint(ctx: Ctx, paint: Paint, lift: number): void {
    if (this.away) return;
    const sit = lift < 1 ? lift : this.rise < 1 ? pop(this.rise) : 1;
    this.ratio = sharp(ctx);
    ctx.save();
    if (sit !== 1) {
      ctx.translate(this.x, this.y);
      ctx.scale(1 + (1 - Math.min(1, sit)) * 0.3, Math.max(0.02, sit));
      ctx.translate(-this.x, -this.y);
      ctx.globalAlpha = Math.min(1, lift * 3);
    }
    const n = this.parts.length, body = n > 2 ? 1 : 0;
    this.parts.forEach((p, i) => {
      if (i === body && n > 1) this.paintArms(ctx, paint, p);
      this.paintPart(ctx, paint, p, i);
    });
    if (n > 1) {
      this.paintButtons(ctx, paint, body);
      if (this.top.hop >= 1) { this.paintScarf(ctx, paint); this.paintFace(ctx, paint); }
    }
    ctx.restore();
  }

  private paintPart(ctx: Ctx, paint: Paint, p: Part, i: number): void {
    const r = p.r * this.size, above = this.parts[i + 1];
    ctx.save();
    ctx.translate(p.x, p.y);
    const flat = 1 + this.squash * 1.3 - (i === 0 ? 0.03 : 0.015);
    ctx.scale(2 - flat, flat);
    if (p.hop < 1) { paintBall(ctx, paint, { x: 0, y: 0, r, turn: p.turn, bumps: p.bumps }); ctx.restore(); return; }
    ctx.rotate(p.lean);
    const near = Math.max(1, Math.round(r * 1.25) / 1.25), over = above && above.hop >= 1 ? Math.round(above.r * this.size) : 0;
    this.balls[i].draw(ctx, paint, this.ratio, `${near}|${over}|${p.turn}`, near * 1.12 + 2, r / near, (t) => {
      paintBall(t, paint, { x: 0, y: 0, r: near, turn: p.turn, bumps: p.bumps });
      if (!over) return;
      t.beginPath();
      t.arc(0, 0, near * 0.98, 0, TAU);
      t.clip();
      t.fillStyle = paint.grain[1];
      t.beginPath();
      t.ellipse(over * 0.16, over * 0.36 - (near + over) * SNUG, over * 0.98, over * 0.92, 0, 0, TAU);
      t.fill();
    });
    ctx.restore();
  }

  private paintArms(ctx: Ctx, paint: Paint, p: Part): void {
    const r = p.r * this.size, long = r * (this.parts.length > 2 ? 1.62 : 1.3), startled = Math.min(1, Math.abs(this.swing) * 0.18);
    for (const side of [-1, 1]) {
      const k = this.has(side < 0 ? 'armLeft' : 'armRight');
      if (k <= 0) continue;
      const wave = side * this.look.x >= 0 && this.wave > 0 ? Math.min(1, this.wave * 3, (1.7 - this.wave) * 5) : 0;
      const up = 0.34 + 0.16 * Math.sin(this.seed + side) + startled * 0.55 + wave * (0.62 + 0.3 * Math.sin(this.clock * 13)) + Math.sin(this.clock * 1.1 + side) * 0.02;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.lean);
      ctx.translate(side * r * 0.8, -r * 0.3);
      ctx.scale(side * k, k);
      ctx.rotate(-up - side * this.swing * 0.05);
      paintArm(ctx, paint, long, this.seed + side);
      ctx.restore();
    }
  }

  private paintButtons(ctx: Ctx, paint: Paint, body: number): void {
    const p = this.parts[body], r = p.r * this.size, turn = this.look.x * r * 0.1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.lean);
    for (let i = 0; i < 3; i++) {
      const y = r * (-0.24 + i * 0.34);
      stone(ctx, paint, turn + r * (0.02 * Math.sin(this.seed + i * 3)), y, r * 0.082 * this.has(`button${i}` as Detail), 1, this.seed + i);
    }
    ctx.restore();
  }

  private paintScarf(ctx: Ctx, paint: Paint): void {
    const k = this.has('scarf'), p = this.top, r = p.r * this.size;
    if (k <= 0) return;
    const side = this.blow > 0.1 ? 1 : -1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.lean);
    ctx.translate(0, r * 0.76);
    ctx.scale(k, k);
    ctx.save();
    ctx.translate(side * r * 0.5, r * 0.16);
    paintTail(ctx, paint, r * 1.18, r * 0.36, this.wool, this.blow * 1.02 + side * 0.1, this.clock, 1.4);
    ctx.restore();
    const near = Math.max(1, Math.round(r));
    this.band.draw(ctx, paint, this.ratio, `${near}|${this.wool}`, near * 1.1 + 1, r / near, (t) => paintBand(t, paint, near, this.wool));
    ctx.save();
    ctx.translate(side * r * 0.42, r * 0.2);
    paintTail(ctx, paint, r * 0.94, r * 0.38, this.wool, this.blow * 0.82 - side * 0.05, this.clock, 0);
    ctx.fillStyle = paint.ink(WOOLS[this.wool][0]);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.02, r * 0.21, r * 0.18, 0.3 * side, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dots(ctx, paint, WOOLS[this.wool][1]);
    ctx.beginPath();
    ctx.ellipse(r * 0.05, r * 0.08, r * 0.17, r * 0.12, 0.3 * side, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  private paintFace(ctx: Ctx, paint: Paint): void {
    const p = this.top, r = p.r * this.size, { x: lx, y: ly } = this.look, fright = Math.min(1, Math.max(0, Math.abs(this.tilt) * 5 - 0.5)), narrow = 1 - 0.22 * Math.abs(lx);
    const fx = lx * r * 0.27, fy = ly * r * (ly < 0 ? 0.1 : 0.16) + r * 0.05, shut = this.blink < 0 && fright < 0.3 ? 0.14 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.lean);
    const cheek = this.has('mouth');
    if (cheek > 0) {
      ctx.fillStyle = dots(ctx, paint, '--ft-blush');
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + side * r * 0.5 * narrow, fy + r * 0.17, r * 0.15 * cheek * (side * lx > 0 ? 0.75 : 1), r * 0.11 * cheek, 0, 0, TAU); ctx.fill(); }
    }
    for (const side of [-1, 1]) stone(ctx, paint, fx + side * r * 0.31 * narrow, fy - r * 0.16, r * (0.108 + 0.03 * fright) * this.has(side < 0 ? 'eyeLeft' : 'eyeRight'), 1.22 * shut, this.seed + side);
    const mouth = this.has('mouth');
    for (let i = 0; i < 5; i++) {
      const k = i / 4 - 0.5, a = Math.PI / 2 - k * 1.75 * this.smile, round = (i / 5) * TAU;
      const sx = Math.cos(a) * r * 0.4 * narrow, sy = Math.sin(a) * r * 0.36 + r * 0.1, ox = Math.cos(round) * r * 0.1, oy = Math.sin(round) * r * 0.1 + r * 0.42;
      stone(ctx, paint, fx + blend(sx, ox, fright), fy + blend(sy, oy, fright), r * 0.05 * mouth, 1, this.seed + i * 2);
    }
    const nose = this.has('nose');
    if (nose > 0) { ctx.save(); ctx.translate(fx + lx * r * 0.1, fy + r * 0.08); ctx.scale(nose, nose); paintNose(ctx, paint, r, lx, ly * 0.55 + 0.1); ctx.restore(); }
    const hat = this.has('hat'), near = Math.max(1, Math.round(r));
    if (hat > 0) { ctx.rotate(this.cock); ctx.translate(lx * r * 0.05, -r * 0.62 -(hat < 1 ? (1 - hat) * r * 0.9 : 0)); ctx.scale(hat, hat); this.cap.draw(ctx, paint, this.ratio, `${near}|${this.wool}`, near * 1.35 + 1, r / near, (t) => paintHat(t, paint, near, this.wool)); }
    ctx.restore();
  }
}

export class Bits {
  private list: Bit[] = [];

  get busy(): boolean { return this.list.length > 0; }

  take(bits: Bit[]): void { for (const b of bits) if (this.list.length < MAX_BITS) this.list.push(b); }

  clear(): void { this.list = []; }

  step(dt: number, width: number, floor: (x: number, y: number) => number): void {
    this.list = this.list.filter((b) => {
      if (b.rest > 0) { b.rest += dt; b.y += (floor(b.x, b.y) - b.y) * Math.min(1, dt * 6); return b.rest < 7; }
      const light = b.kind === 'hat' ? 1.6 : b.kind === 'scarf' ? 2.6 : 0.2;
      b.vy += (light > 1 ? 760 : 1300) * dt - b.vy * light * dt;
      b.vx *= Math.exp(-dt * (0.3 + light * 0.5));
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      if (b.x < 4 || b.x > width - 4) { b.x = clamp(b.x, 4, width - 4); b.vx *= -0.4; }
      const at = floor(b.x, b.y);
      if (b.y < at || b.vy < 0) return true;
      b.y = at;
      if (b.vy > 170 && b.kind !== 'scarf') { b.vy *= -0.3; b.vx *= 0.5; b.spin *= 0.45; return true; }
      b.rest = 0.001;
      const flat = Math.round(b.turn / Math.PI) * Math.PI, slope = Math.atan((floor(b.x + 9, at) - floor(b.x - 9, at)) / 18) * 0.85;
      b.turn = slope + (b.kind === 'hat' ? clamp(Math.atan2(Math.sin(b.turn), Math.cos(b.turn)), -0.3, 0.3) : b.kind === 'scarf' ? 0 : flat + (b.kind === 'coal' ? 0 : 0.15));
      return true;
    });
  }

  paint(ctx: Ctx, paint: Paint): void {
    const base = ctx.globalAlpha;
    if (this.list.length) sharp(ctx);
    for (const b of this.list) {
      const sink = clamp((b.rest - 5.4) / 1.6, 0, 1);
      ctx.save();
      ctx.globalAlpha = base * (1 - sink);
      ctx.translate(b.x, b.y + sink * b.size * 0.3);
      ctx.rotate(b.turn);
      if (b.kind === 'nose') { ctx.translate(-b.size * 0.4, b.rest ? -b.size * 0.1 : 0); paintNose(ctx, paint, b.size, 0.95, 0); }
      else if (b.kind === 'hat') { ctx.translate(0, b.rest ? -b.size * 0.12 : 0); paintHat(ctx, paint, b.size, b.wool); }
      else if (b.kind === 'arm') { ctx.translate(-b.size * 0.5, 0); paintArm(ctx, paint, b.size, b.seed); }
      else if (b.kind === 'coal') stone(ctx, paint, 0, b.rest ? -b.size * 0.6 : 0, b.size, 1, b.seed);
      else if (b.rest) { ctx.rotate(0.42 - Math.PI / 2); ctx.translate(-b.size * 0.12, -b.size); paintTail(ctx, paint, b.size * 2, b.size * 0.36, b.wool, 0.44, 0, 0.6 + b.seed * 0.2); }
      else { ctx.rotate(-Math.PI / 2); ctx.translate(0, -b.size); paintTail(ctx, paint, b.size * 2, b.size * 0.36, b.wool, Math.sin(b.y * 0.03) * 0.8, b.y * 0.02, b.seed); }
      ctx.restore();
    }
    ctx.globalAlpha = base;
  }
}
