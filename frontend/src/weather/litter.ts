import { clamp, TAU, type Ctx, type Paint, type Pointer } from './scene';

const CELL = 4;
const REPOSE = 0.74;
const SAG = 0.17;
const REACH = 132;
const MAX_EDDIES = 14;
const SHADES = [0.42, 0.56, 0.7, 0.85, 1, 1.12];
const LIGHT = { x: -0.42, y: -0.66, z: 0.62 };
const PAGE_TOP = 200;
const PAGE_FOOT = 16;
const PAGE_SIDE = 40;
const BAND = 48;
const AT_ONCE = 4;

export interface Scrap {
  x: number; y: number; vx: number; vy: number;
  size: number; row: number; near: number;
  spin: number; tilt: number; bank: number;
  dspin: number; dtilt: number; dbank: number;
  fold: number; phase: number; pace: number; manner: 0 | 1 | 2;
  lay: number; lean: number; rest: number; cover: number; lit: number; fade: number; old: boolean; loose: boolean;
}

export interface Feel { fall: number; sway: number; drag: number; whirl: number }

export type Launch = (s: Scrap) => void;
export type Draw = (c: Ctx, under: boolean, ink: (token: string) => string, rnd: () => number) => void;

export const veil = (ink: string, alpha: number): string => (/^#[0-9a-f]{6}$/i.test(ink) ? ink + Math.round(clamp(alpha, 0, 1) * 255).toString(16).padStart(2, '0') : ink);

const dice = (seed: number): (() => number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export class Sheet {
  private readonly canvas = document.createElement('canvas');
  private key = '';
  private tile = 0;
  private ratio = 1;

  constructor(private readonly rows: ReadonlyArray<Draw>, private readonly tokens: ReadonlyArray<string>, private readonly shade: string, private readonly shine: string, private readonly even = 0.8, private readonly relief = 0.42) {}

  get stamp(): string { return this.key; }

  ready(ctx: Ctx, paint: Paint, size: number): void {
    this.ratio = ctx.getTransform().a || 1;
    const tile = Math.ceil(size * this.ratio), key = `${tile} ${this.tokens.map(paint.ink).join(' ')}`;
    if (key === this.key) return;
    this.key = key;
    this.tile = tile;
    const base = document.createElement('canvas'), n = SHADES.length;
    this.canvas.width = tile * n * 2;
    this.canvas.height = tile * this.rows.length;
    base.width = base.height = tile;
    const b = base.getContext('2d'), c = this.canvas.getContext('2d');
    if (!b || !c) return;
    this.rows.forEach((draw, row) => {
      for (let side = 0; side < 2; side++) {
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.clearRect(0, 0, tile, tile);
        b.setTransform(tile, 0, 0, tile, tile / 2, tile / 2);
        draw(b, side === 1, paint.ink, dice(row * 977 + 11));
        SHADES.forEach((light, i) => {
          const x = (side * n + i) * tile, y = row * tile;
          c.save();
          c.beginPath();
          c.rect(x, y, tile, tile);
          c.clip();
          c.drawImage(base, x, y);
          c.globalCompositeOperation = 'source-atop';
          c.globalAlpha = light > 1 ? light - 1 : 1 - light;
          c.fillStyle = paint.ink(light > 1 ? this.shine : this.shade);
          c.fillRect(x, y, tile, tile);
          c.restore();
        });
      }
    });
  }

  draw(ctx: Ctx, s: Scrap, alpha: number, dim = 1): void {
    if (alpha <= 0.01) return;
    const { tile, ratio: r } = this, cs = Math.cos(s.spin), ss = Math.sin(s.spin), ca = Math.cos(s.tilt), ct = Math.abs(ca) < 0.13 ? (ca < 0 ? -0.13 : 0.13) : ca, st = Math.sin(s.tilt), cb = Math.cos(s.bank), sb = Math.sin(s.bank), cf = Math.cos(s.fold), sf = Math.sin(s.fold);
    const long = s.fade < 1 ? s.size * (0.6 + 0.4 * s.fade) : s.size, uy = cs * ct, uz = cs * st, ux = -ss * cb - uy * sb, uv = -ss * sb + uy * cb, half = long / 2, near = ct >= 0 ? 1 : -1;
    ctx.globalAlpha = s.fade < 0.5 ? alpha * s.fade * 2 : alpha;
    for (let turn = 0; turn < 2; turn++) {
      const side = turn ? near : -near, vy = cf * ss * ct - side * sf * st, vz = cf * ss * st + side * sf * ct, vx = cf * cs * cb - vy * sb, vv = cf * cs * sb + vy * cb;
      const face = vx * uv - vv * ux;
      if (Math.abs(face) < 0.015) continue;
      const nx = vv * uz - vz * uv, ny = vz * ux - vx * uz, lum = (nx * LIGHT.x + ny * LIGHT.y + face * LIGHT.z) * (face > 0 ? 1 : -1);
      const light = (this.even + this.relief * lum) * dim,shade = light < 0.49 ? 0 : light < 0.63 ? 1 : light < 0.775 ? 2 : light < 0.925 ? 3 : light < 1.06 ? 4 : 5;
      const col = (face > 0 ? 0 : SHADES.length) + shade, mid = tile / 2;
      ctx.setTransform(r * vx, r * vv, r * ux, r * uv, r * s.x, r * s.y);
      if (side > 0) ctx.drawImage(this.canvas, col * tile + mid - 0.5, s.row * tile, mid + 0.5, tile, (-0.5 / tile) * long, -half, half + (0.5 / tile) * long, long);
      else ctx.drawImage(this.canvas, col * tile, s.row * tile, mid + 0.5, tile, -half, -half, half + (0.5 / tile) * long, long);
    }
  }

  done(ctx: Ctx): void {
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.globalAlpha = 1;
  }
}

interface Eddy { x: number; y: number; vx: number; vy: number; turn: number; reach: number; life: number }

export class Breeze {
  base = 0;
  live = false;
  full = false;
  speed = 0;
  readonly trail: Array<{ x: number; y: number }> = [];
  private readonly dir = Math.random() < 0.5 ? -1 : 1;
  private gust: { x: number; pace: number; power: number; reach: number } | null = null;
  private wait = 6 + Math.random() * 5;
  private eddies: Eddy[] = [];
  private last: { x: number; y: number } | null = null;
  private run = 0;
  private hand = 1;

  constructor(private readonly soft = 1) {}

  step(dt: number, width: number, clock: number, pointer: Pointer, steady: number, lively: number): void {
    const want = this.dir * steady * (0.84 + 0.2 * Math.sin(clock * 0.23) + 0.12 * Math.sin(clock * 0.61 + 2));
    this.base += (want - this.base) * Math.min(1, dt * 0.9);
    this.wait -= dt * (1 + lively * 1.8);
    if (!this.gust && this.wait <= 0) this.gust = { x: this.dir > 0 ? -260 : width + 260, pace: this.dir * (300 + 160 * Math.random() + steady * 0.7) * (0.4 + 0.6 * this.soft), power: (90 + 110 * Math.random()) * (1 + lively * 0.7) * this.soft, reach: 150 + Math.random() * 90 };
    if (this.gust) {
      this.gust.x += this.gust.pace * dt;
      if (this.gust.x < -300 || this.gust.x > width + 300) { this.gust = null; this.wait = 8 + Math.random() * 8; }
    }
    this.speed = Math.hypot(pointer.vx, pointer.vy);
    this.live = pointer.inside && this.speed > 25;
    this.trail.length = 0;
    if (!pointer.inside) { this.last = null; this.run = 0; }
    else if (pointer.path.length) {
      if (this.last) this.trail.push(this.last);
      for (const p of pointer.path) {
        const from = this.last ?? p;
        this.run += Math.hypot(p.x - from.x, p.y - from.y);
        this.last = { x: p.x, y: p.y };
        this.trail.push(this.last);
        if (this.run > 64 && this.speed > 420) { this.shed(p.x, p.y, pointer); this.run = 0; }
      }
    }
    for (const e of this.eddies) { e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt; const k = Math.exp(-dt * 1.3); e.vx *= k; e.vy *= k; }
    if (this.eddies.length && this.eddies[0].life <= 0) this.eddies.shift();
  }

  private shed(x: number, y: number, pointer: Pointer): void {
    if (this.eddies.length >= MAX_EDDIES) this.eddies.shift();
    this.hand = -this.hand;
    const far = 26 * this.hand, n = this.speed || 1;
    this.eddies.push({ x: x - (pointer.vy / n) * far, y: y + (pointer.vx / n) * far, vx: clamp(pointer.vx * 0.12, -240, 240), vy: clamp(pointer.vy * 0.12, -160, 160), turn: this.hand * clamp(this.speed * 0.2, 90, 420), reach: 62 + Math.random() * 30, life: 1.5 });
  }

  at(x: number): number {
    const g = this.gust;
    if (!g) return this.base;
    const d = (x - g.x) / g.reach;
    return this.base + (d * d > 6 ? 0 : Math.sign(g.pace) * g.power * Math.exp(-d * d));
  }

  puff(x: number): number { return Math.abs(this.at(x) - this.base); }

  carry(s: Scrap, dt: number, pointer: Pointer): void {
    if (this.live) {
      const dx = s.x - pointer.x, dy = s.y - pointer.y, d2 = dx * dx + dy * dy;
      if (d2 < REACH * REACH) {
        const d = Math.sqrt(d2) + 0.01, pull = (1 - d / REACH) ** 2, k = Math.min(1, pull * dt * 9), swirl = pull * Math.min(this.speed, 1500) * dt, up = Math.min(0, s.vy);
        s.vx += (clamp(pointer.vx, -1100, 1100) * 0.55 - s.vx) * k - (dy / d) * swirl;
        s.vy += (clamp(pointer.vy, -1100, 1100) * 0.55 + up - s.vy) * k + (dx / d) * swirl;
        s.dspin += (s.phase % 2 > 1 ? 1 : -1) * swirl * 0.05;
      }
    }
    for (const e of this.eddies) {
      const dx = s.x - e.x, dy = s.y - e.y, d2 = dx * dx + dy * dy, far = e.reach * 2.4;
      if (d2 > far * far) continue;
      const d = Math.sqrt(d2) + 0.01, q = d / e.reach, v = e.turn * q * Math.exp(1 - q) * Math.min(1, e.life) * dt * 7;
      s.vx += (-dy / d) * v - (dx / d) * Math.abs(v) * 0.24 + e.vx * dt * 1.4 * Math.exp(-q);
      s.vy += (dx / d) * v - (dy / d) * Math.abs(v) * 0.24;
    }
  }
}

export function fly(s: Scrap, dt: number, feel: Feel, wind: number): void {
  s.phase += s.pace * dt;
  const swing = Math.sin(s.phase), pull = Math.min(1, dt * feel.drag * (1 + Math.hypot(s.vx - wind, s.vy) / 420)), stray = Math.abs(s.dspin) + Math.abs(s.dtilt) + Math.abs(s.dbank), ease = Math.min(1, (dt * 5) / (1 + stray));
  let along = wind * (0.55 + s.near * 0.6), down = feel.fall * (0.72 + s.near * 0.5);
  if (s.manner === 0) {
    along += swing * feel.sway;
    down *= 0.34 + 1.12 * swing * swing;
    s.bank += (0.78 * Math.cos(s.phase) - s.bank) * ease;
    s.tilt += (s.lay + 0.42 * Math.sin(s.phase * 0.63) - s.tilt) * ease * 0.6;
    s.spin += 0.35 * Math.sin(s.phase * 0.41) * dt;
  } else if (s.manner === 1) {
    const way = s.lean < 0 ? -1 : 1;
    along += way * feel.sway * 0.42 + swing * feel.sway * 0.22;
    down *= 0.66 + 0.7 * Math.abs(Math.sin(s.tilt));
    s.tilt += way * s.pace * 1.15 * dt * (1 + 0.45 * Math.sin(2 * s.tilt));
    s.bank += (0.5 * Math.sin(s.phase * 0.37 + s.near * 6) - s.bank) * ease * 0.5;
    s.spin += 0.5 * way * dt;
  } else {
    along += Math.sin(s.phase * 0.3) * feel.sway * 0.3;
    s.spin += (s.lean < 0 ? -1 : 1) * feel.whirl * dt;
    s.tilt += (1.02 + 0.16 * swing - s.tilt) * ease;
    s.bank += (0.2 * Math.cos(s.phase * 0.7) - s.bank) * ease;
  }
  s.vx += (along - s.vx) * pull;
  s.vy += (down - s.vy) * pull;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.spin += s.dspin * dt;
  s.tilt += s.dtilt * dt;
  s.bank += s.dbank * dt;
  const keep = Math.exp(-dt * 1.5);
  s.dspin *= keep;
  s.dtilt *= keep;
  s.dbank *= keep;
}

export class Heap {
  readonly items: Scrap[] = [];
  x = 0;
  base = 0;
  width = CELL;
  goal = 0;
  dip = 4;
  thick = 0.16;
  laid = 0;
  private h = new Float32Array(2);
  private flat = new Float32Array(2);
  private cap = new Float32Array(2);
  private stir = 0;
  private sink = 0;
  private lapse = 0;
  private puffed = 0;
  private stale = true;
  private whole = true;
  private bands = new Uint8Array(1);
  private now = new Uint8Array(1);
  private turn = 0;
  private shown = false;
  private readonly loose: Scrap[] = [];
  private readonly page = document.createElement('canvas');
  private pageKey = '';
  private readonly seed = [Math.random() * TAU, Math.random() * TAU, Math.random() * TAU];

  constructor(private readonly open: boolean) {}

  lump(at: number): number {
    const [a, b, c] = this.seed;
    return clamp(0.5 + 0.3 * Math.sin(at / 128 + a) + 0.2 * Math.sin(at / 67 + b) + 0.1 * Math.sin(at / 31 + c), 0, 1);
  }

  place(x: number, width: number, base: number, goal: number, capAt: (at: number) => number): void {
    const n = Math.max(2, Math.ceil(width / CELL) + 1);
    if (n !== this.h.length) { this.h = new Float32Array(n); this.flat = new Float32Array(n); this.cap = new Float32Array(n); }
    const scale = this.width > CELL ? width / this.width : 1;
    if (x !== this.x || base !== this.base || scale !== 1) for (const s of this.items) { s.x = x + (s.x - this.x) * scale; s.y += base - this.base; }
    this.x = x;
    this.width = width;
    this.base = base;
    this.goal = goal;
    for (let i = 0; i < n; i++) this.cap[i] = capAt(Math.min(width, i * CELL));
    this.bands = new Uint8Array(Math.ceil((width + PAGE_SIDE * 2) / BAND) + 1);
    this.now = new Uint8Array(this.bands.length);
    this.restack();
    this.wake(0.5);
  }

  wake(time: number): void { this.stir = Math.max(this.stir, time); this.stale = this.whole = true; }

  private mark(s: Scrap, on = this.bands): void {
    const from = this.x - PAGE_SIDE, r = s.size * 0.62, to = Math.floor((s.x + r - from) / BAND);
    for (let i = Math.max(0, Math.floor((s.x - r - from) / BAND)); i <= to; i++) on[i] = 1;
    this.stale = true;
  }

  private touched(s: Scrap): boolean {
    const from = this.x - PAGE_SIDE, r = s.size * 0.62, to = Math.floor((s.x + r - from) / BAND);
    for (let i = Math.max(0, Math.floor((s.x - r - from) / BAND)); i <= to; i++) if (this.now[i]) return true;
    return false;
  }

  room(x: number): number { return x < this.x || x > this.x + this.width ? 0 : this.cap[clamp(Math.round((x - this.x) / CELL), 0, this.cap.length - 1)]; }

  at(x: number): number {
    const p = (x - this.x) / CELL, n = this.flat.length;
    if (this.open && (p < 0 || p > n - 1)) return 0;
    const q = clamp(p, 0, n - 1.001), i = Math.floor(q);
    return this.flat[i] + (this.flat[i + 1] - this.flat[i]) * (q - i);
  }

  top(x: number): number { return this.base - this.at(x); }

  private slope(x: number): number { return (this.at(x + 13) - this.at(x - 13)) / 26; }

  private bed(s: Scrap): void {
    const h = this.h, n = h.length, mid = (s.x - this.x) / CELL, r = (s.size * 0.44) / CELL, a = Math.max(0, Math.ceil(mid - r)), b = Math.min(n - 1, Math.floor(mid + r));
    let sum = 0, peak = 0;
    for (let i = a; i <= b; i++) { sum += h[i]; if (h[i] > peak) peak = h[i]; }
    s.rest = b >= a ? (sum / (b - a + 1)) * 0.55 + peak * 0.45 : 0;
    const t = s.size * this.thick * s.fade * (0.55 + 0.9 * this.lump(s.x));
    for (let i = a; i <= b; i++) h[i] += t * (1 - ((i - mid) / (r + 1)) ** 2);
  }

  private smooth(): void {
    const { h, flat } = this, n = h.length;
    for (let i = 0; i < n; i++) flat[i] = (h[Math.max(0, i - 2)] + 2 * h[Math.max(0, i - 1)] + 3 * h[i] + 2 * h[Math.min(n - 1, i + 1)] + h[Math.min(n - 1, i + 2)]) / 9;
  }

  private restack(): void {
    this.h.fill(0);
    for (const s of this.items) this.bed(s);
    this.smooth();
    for (const s of this.items) s.cover = Math.max(0, this.at(s.x) - s.rest);
  }

  private floor(s: Scrap): number {
    const e = 0.42 * s.size * Math.abs(Math.cos(s.lay)) + 0.16 * s.size * Math.abs(Math.sin(s.bank));
    return this.base - Math.max(s.rest + e * 0.42, e - this.dip);
  }

  private repose(s: Scrap): void {
    if (s.fold > 0.62) s.fold = 0.62;
    s.bank -= Math.round(s.bank / TAU) * TAU;
    if (Math.abs(s.bank) > Math.PI / 2) { s.bank -= Math.sign(s.bank) * Math.PI; s.spin += Math.PI; }
    s.lay = 0.5 + this.laid + (0.72 - this.laid) * Math.random() ** 0.8;
    let best = Infinity, aim = s.lay;
    for (const way of [s.lay, -s.lay, s.lay + Math.PI, Math.PI - s.lay]) {
      const near = way + Math.round((s.tilt - way) / TAU) * TAU, d = Math.abs(near - s.tilt);
      if (d < best) { best = d; aim = near; }
    }
    s.lay = aim;
    s.lean = (Math.random() - 0.5) * 0.7;
  }

  add(s: Scrap): void {
    this.repose(s);
    s.old = false;
    s.fade = 1;
    s.loose = true;
    s.vx = clamp(s.vx, -160, 160);
    s.vy = 0;
    s.dtilt = clamp(s.dtilt, -5, 5);
    s.dbank = clamp(s.dbank, -5, 5);
    const top = this.top(s.x), deep = s.y > top + s.size * 0.4, at = deep ? this.items.findIndex((o) => Math.abs(o.x - s.x) < s.size * 0.6 && o.y < s.y) : -1;
    if (at >= 0) {
      this.items.splice(at, 0, s);
      this.restack();
      this.sink = 0.7;
      s.loose = false;
      s.tilt = s.lay;
      s.bank = this.aim(s);
      this.mark(s);
    } else {
      this.items.push(s);
      this.loose.push(s);
      this.bed(s);
      this.smooth();
      s.cover = 0;
    }
    this.trim(s.x);
  }

  catches(s: Scrap, was: number, slack: number): boolean {
    const top = this.top(s.x) - slack;
    if (s.y < top) return false;
    if (was <= top + 9) return true;
    s.vx *= 0.86;
    s.vy *= 0.94;
    return Math.abs(s.vx) < 90 || s.y > this.base - 5;
  }

  private trim(x: number): void {
    if (this.at(x) > this.room(x)) {
      const under = this.items.find((o) => !o.old && Math.abs(o.x - x) < 30);
      if (under) { under.old = true; this.sink = Math.max(this.sink, 0.4); }
    }
    const over = this.items.length - this.goal;
    if (over <= 12) return;
    for (let i = 0; i < Math.min(this.items.length, over + 4); i++) this.items[i].old = true;
    this.sink = Math.max(this.sink, 0.4);
  }

  private sag(dt: number): void {
    this.sink -= dt;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const s = this.items[i];
      if (!s.old) continue;
      s.fade -= dt / 1.7;
      this.sink = Math.max(this.sink, 0.4);
      this.mark(s);
      if (s.fade <= 0) this.pull(i);
    }
    this.restack();
    const k = Math.min(0.8, dt * 5);
    for (const s of this.items) {
      if (s.loose) continue;
      const off = this.floor(s) - s.y, lit = this.dim(s);
      if (Math.abs(off) < 0.5 && Math.abs(lit - s.lit) < 0.05) continue;
      s.y += off * k;
      s.lit = lit;
      this.mark(s);
    }
  }

  private pull(i: number): Scrap {
    const [s] = this.items.splice(i, 1), k = s.loose ? this.loose.indexOf(s) : -1;
    if (k >= 0) this.loose.splice(k, 1);
    s.loose = false;
    this.mark(s);
    return s;
  }

  fill(make: (x: number) => Scrap, share: number): void {
    const goal = Math.round(this.goal * share);
    for (let tries = 0; this.items.length < goal && tries < goal * 3; tries++) {
      const x = this.x + Math.random() * this.width;
      if (this.room(x) <= 0 || this.at(x) > this.room(x)) continue;
      const s = make(x);
      this.repose(s);
      s.old = s.loose = false;
      s.fade = 1;
      s.tilt = s.lay;
      this.items.push(s);
      this.bed(s);
      this.smooth();
    }
    this.restack();
    for (const s of this.items) { s.bank = this.aim(s); s.tilt = s.lay; s.y = this.floor(s); s.loose = false; }
    this.loose.length = 0;
    this.stir = 0;
    this.stale = this.whole = true;
    this.shown = false;
  }

  private aim(s: Scrap): number { return s.lean - Math.atan(this.slope(s.x)) * 0.8; }

  brush(breeze: Breeze, pointer: Pointer, reach: number, lift: number, launch: Launch): void {
    const { trail } = breeze;
    if (trail.length < 2) return;
    let left = Infinity, right = -Infinity, low = -Infinity;
    for (const p of trail) { left = Math.min(left, p.x); right = Math.max(right, p.x); low = Math.max(low, p.y); }
    if (low < this.base - PAGE_TOP || right < this.x - reach || left > this.x + this.width + reach) return;
    const speed = breeze.speed;
    let took = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const s = this.items[i];
      if (s.x < left - reach || s.x > right + reach) continue;
      let near = Infinity;
      for (let k = 1; k < trail.length; k++) {
        const a = trail[k - 1], dx = trail[k].x - a.x, dy = trail[k].y - a.y, q = clamp(((s.x - a.x) * dx + (s.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        near = Math.min(near, Math.hypot(s.x - a.x - dx * q, (s.y - a.y - dy * q) * 0.9));
      }
      if (near > reach) continue;
      const bare = clamp(1.15 - s.cover / (10 + speed * 0.03), 0, 1) * (1 - near / (reach * 1.5));
      if (!breeze.full && bare * speed > lift * (0.75 + Math.random() * 0.6)) {
        const r = Math.random(), whip = Math.min(speed, 2400);
        s.vx = clamp(pointer.vx, -2400, 2400) * (0.12 + 0.5 * r * r) * (0.5 + 0.5 * bare) + (Math.random() - 0.5) * 200;
        s.vy = clamp(pointer.vy, -1800, 1800) * 0.4 - (110 + whip * (0.16 + 0.8 * Math.random() ** 1.3));
        s.dspin = (Math.random() - 0.5) * (8 + whip * 0.014);
        s.dtilt = (Math.random() - 0.5) * (10 + whip * 0.016);
        s.dbank = (Math.random() - 0.5) * 8;
        this.items.splice(i, 1);
        launch(s);
        took++;
      } else if (bare > 0.05) { this.rustle(s, bare * Math.min(1, speed / 300), Math.sign(pointer.vx)); this.wake(0.7); }
    }
    if (took) this.wake(0.8);
  }

  private rustle(s: Scrap, how: number, way: number): void {
    s.dbank += (Math.random() - 0.5) * 9 * how;
    s.dtilt += (Math.random() - 0.5) * 7 * how;
    s.vx = clamp(s.vx + way * 26 * how, -90, 90);
    if (s.vy === 0) s.vy = -46 * how * Math.random();
    if (s.loose || this.stir > 0) return;
    s.loose = true;
    this.mark(s);
    this.loose.push(s);
  }

  blow(dt: number, breeze: Breeze, rate: number, launch: Launch): void {
    this.puffed += dt;
    if (this.puffed < SAG) return;
    const gone = this.items.length, lapse = this.puffed;
    this.puffed = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const s = this.items[i], puff = breeze.puff(s.x) + Math.abs(breeze.base) * 0.22;
      if (s.cover > s.size * 0.24 || puff < 34) continue;
      if (!breeze.full && Math.random() < lapse * rate * (puff / 100) ** 2) {
        const way = Math.sign(breeze.at(s.x)) || 1;
        s.vx = way * (60 + puff * (0.4 + 0.6 * Math.random()));
        s.vy = -(50 + puff * (0.35 + 0.7 * Math.random()));
        s.dspin = (Math.random() - 0.5) * 12;
        s.dtilt = (Math.random() - 0.5) * 12;
        launch(this.pull(i));
      } else if (Math.random() < lapse * puff * 0.012) this.rustle(s, 0.3 + puff * 0.0022, Math.sign(breeze.at(s.x)));
    }
    if (this.items.length < gone) this.restack();
  }

  spill(launch: Launch): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const s = this.items[i];
      if (this.room(s.x) > 0 && i < this.goal + 12) continue;
      this.items.splice(i, 1);
      launch(s);
    }
    this.restack();
    this.wake(0.5);
  }

  step(dt: number, launch: Launch): void {
    if (this.stir > 0) {
      this.stir -= dt;
      this.lapse = 0;
      for (let i = this.items.length - 1; i >= 0; i--) {
        const s = this.items[i];
        if (s.old) { s.fade -= dt / 2.2; this.sink = Math.max(this.sink, 0.4); }
        if (s.fade <= 0) { this.items.splice(i, 1); continue; }
        const lean = this.slope(s.x);
        if (s.cover < s.size * this.thick * 2.6 && Math.abs(lean) > REPOSE) { s.vx -= Math.sign(lean) * Math.min(1.8, Math.abs(lean)) * 420 * dt; if (Math.abs(lean) > REPOSE * 1.2 && Math.abs(s.vx) > 22) this.stir = Math.max(this.stir, 0.12); }
        s.loose = this.ease(s, dt);
        if (this.off(s)) { this.items.splice(i, 1); launch(s); }
      }
      this.loose.length = 0;
      if (this.stir <= 0) for (const s of this.items) if (s.loose) this.loose.push(s);
      this.restack();
      return;
    }
    if (this.sink > 0) {
      this.lapse += dt;
      if (this.lapse > SAG) { this.sag(this.lapse); this.lapse = 0; }
    }
    let slid = false;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const s = this.loose[i], lean = this.slope(s.x);
      if (!s.loose) continue;
      if (Math.abs(lean) > REPOSE) s.vx -= Math.sign(lean) * Math.min(1.8, Math.abs(lean)) * 420 * dt;
      if (Math.abs(s.vx) > 9) slid = true;
      if (!this.ease(s, dt)) s.loose = false;
      if (this.off(s)) { launch(this.pull(this.items.indexOf(s))); slid = true; }
    }
    if (slid) this.restack();
  }

  private off(s: Scrap): boolean {
    const out = s.x < this.x ? -1 : s.x > this.x + this.width ? 1 : 0;
    if (!out) return false;
    if (!this.open) { s.x = clamp(s.x, this.x, this.x + this.width); s.vx = 0; return false; }
    s.x += out * s.size * 0.2;
    s.vx = out * (26 + Math.random() * 30);
    s.vy = 12;
    return true;
  }

  private ease(s: Scrap, dt: number): boolean {
    const h = Math.min(dt, 0.022), was = s.x;
    s.dbank += ((this.aim(s) - s.bank) * 170 - s.dbank * 12) * h;
    s.dtilt += ((s.lay - s.tilt) * 150 - s.dtilt * 12) * h;
    s.bank += s.dbank * h;
    s.tilt += s.dtilt * h;
    s.spin += s.dspin * dt;
    s.dspin *= Math.exp(-dt * 8);
    s.x += s.vx * dt;
    s.vx *= Math.exp(-dt * 6);
    if (this.room(s.x) <= 0 && this.room(was) > 0 && !this.open) { s.x = was; s.vx = 0; }
    const floor = this.floor(s);
    if (s.y < floor - 0.4 || s.vy < 0) {
      s.vy += 520 * dt;
      s.y += s.vy * dt;
      if (s.y >= floor) { s.y = floor; s.vy = 0; }
    } else { s.y += (floor - s.y) * Math.min(1, dt * 11); s.vy = 0; }
    return Math.abs(s.dbank) + Math.abs(s.dtilt) + Math.abs(s.dspin) > 0.06 || Math.abs(s.vx) > 1 || Math.abs(floor - s.y) > 0.4;
  }

  get due(): boolean { return this.stir > 0 || this.stale || this.loose.length > 0 || !this.shown; }

  private dim(s: Scrap): number { return 1 - 0.42 * clamp((s.cover - s.size * 0.12) / (s.size * 1.2), 0, 1); }

  paint(ctx: Ctx, sheet: Sheet, alpha: number): void {
    this.shown = true;
    if (!this.items.length) { this.stale = false; this.whole = true; return; }
    if (this.stir > 0) {
      for (const s of this.items) sheet.draw(ctx, s, alpha, this.dim(s));
      sheet.done(ctx);
      return;
    }
    const r = ctx.getTransform().a, x = Math.floor((this.x - PAGE_SIDE) * r), y = Math.floor((this.base - PAGE_TOP) * r), w = Math.ceil((this.width + PAGE_SIDE * 2) * r), h = Math.ceil((PAGE_TOP + PAGE_FOOT) * r), key = `${x} ${y} ${w} ${h} ${sheet.stamp}`;
    const page = this.page.getContext('2d');
    if (!page) return;
    if (key !== this.pageKey) { this.page.width = w; this.page.height = h; this.pageKey = key; this.whole = true; }
    if (this.stale || this.whole) this.renew(page, sheet, x, y, r);
    while (this.loose.length && !this.loose[0].loose) {
      const s = this.loose.shift() as Scrap;
      s.lit = this.dim(s);
      this.press(page, sheet, s, x, y, r);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.page, x, y);
    for (const s of this.loose) sheet.draw(ctx, s, alpha, this.dim(s));
    sheet.done(ctx);
  }

  private renew(page: Ctx, sheet: Sheet, x: number, y: number, r: number): void {
    const { whole, bands, now } = this, from = this.x - PAGE_SIDE;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const s = this.loose[i];
      if (s.loose) continue;
      s.lit = this.dim(s);
      this.mark(s, now);
      this.loose.splice(i, 1);
    }
    for (let k = 0, left = AT_ONCE; k < bands.length && left; k++) {
      const i = (this.turn + k) % bands.length;
      if (!bands[i]) continue;
      now[i] = 1;
      if (!--left) this.turn = i + 1;
    }
    page.save();
    page.setTransform(1, 0, 0, 1, 0, 0);
    if (!whole) {
      page.beginPath();
      for (let i = 0; i < now.length; i++) if (now[i]) { const a = Math.round((from + i * BAND) * r) - x; page.rect(a, 0, Math.round((from + (i + 1) * BAND) * r) - x - a, this.page.height); }
      page.clip();
    }
    page.clearRect(0, 0, this.page.width, this.page.height);
    for (const s of this.items) {
      if (s.loose || (!whole && !this.touched(s))) continue;
      if (whole) s.lit = this.dim(s);
      this.press(page, sheet, s, x, y, r);
    }
    page.restore();
    this.stale = this.whole = false;
    for (let i = 0; i < bands.length; i++) {
      if (whole || now[i]) bands[i] = 0;
      else if (bands[i]) this.stale = true;
      now[i] = 0;
    }
  }

  private press(page: Ctx, sheet: Sheet, s: Scrap, x: number, y: number, r: number): void {
    const px = s.x, py = s.y;
    s.x -= x / r;
    s.y -= y / r;
    sheet.draw(page, s, 1, s.lit);
    s.x = px;
    s.y = py;
  }
}
