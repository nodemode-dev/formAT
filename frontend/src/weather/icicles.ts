import { clamp, TAU, type Ctx, type Paint, type Stage } from './scene';

interface Icicle { x: number; wide: number; cap: number; long: number; bend: number; seed: number; pace: number; wait: number; swell: number; next: number; glint: number }
interface Fall { x: number; y: number; vx: number; vy: number; turn: number; spin: number; long: number; wide: number; bend: number; seed: number }
interface Chip { x: number; y: number; vx: number; vy: number; turn: number; spin: number; r: number; life: number; rest: boolean }
interface Drip { x: number; y: number; vy: number; r: number }
interface Span { left: number; right: number; top: number }
type Spray = (x: number, y: number, count: number, speed: number) => void;

const SNAP = 260;
const MAX_FALLS = 40;
const MAX_CHIPS = 110;
const MAX_DRIPS = 5;
const FULL = 52;
const CORNER = 17;

function trace(ctx: Ctx, x: number, y: number, long: number, wide: number, bend: number, seed: number, flare: number): void {
  const w = wide / 2, n = long < 8 ? 3 : long < 20 ? 6 : 9, tip = Math.min(0.8, wide * 0.13), low = long - tip;
  ctx.moveTo(x - w * flare, y);
  let px = x - w * girth(0.02, seed), py = y + Math.min(1.6, long * 0.1);
  ctx.quadraticCurveTo(px, y, px, py);
  for (let i = 1; i <= n; i++) {
    const k = i / n, nx = x + bend * k * k - Math.max(tip, w * girth(k, seed)), ny = y + low * k;
    ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    px = nx;
    py = ny;
  }
  ctx.quadraticCurveTo(px, py + tip * 1.7, x + bend, y + long);
  ctx.quadraticCurveTo(px + tip * 2, py + tip * 1.7, px = x + bend + tip, py);
  for (let i = n - 1; i >= 0; i--) {
    const k = i / n, nx = x + bend * k * k + Math.max(tip, w * girth(k, seed + 1.3)), ny = y + low * k;
    ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
    px = nx;
    py = ny;
  }
  ctx.quadraticCurveTo(px, y, x + w * flare, y);
}

const girth = (k: number, seed: number): number => 0.9 * (1 - k) ** 1.45 + 0.17 * (1 - k * k) * (0.8 + 0.55 * Math.sin(k * 19 + seed * 4));

export class Icicles {
  private hang: Icicle[] = [];
  private falls: Fall[] = [];
  private chips: Chip[] = [];
  private drips: Drip[] = [];
  private edge = 0;
  private from = 0;
  private to = 0;
  private key = '';
  private film = 0;
  private clock = Math.random() * 20;
  private readonly seen = new ResizeObserver(() => { if (this.stage) this.place(this.stage); });
  private watched = false;
  private stage: Stage | null = null;

  get busy(): boolean { return this.chips.length > 0; }

  place(stage: Stage): void {
    this.stage = stage;
    const box = document.querySelector('.ft-chat .ft-composer-box'), sheet = document.querySelector('.ft-weather-back');
    if (!stage.empty || !box || !sheet) { this.hang = []; this.key = ''; this.film = 0; return; }
    const at = sheet.getBoundingClientRect(), k = stage.width / Math.max(1, at.width), rect = box.getBoundingClientRect(), taken: Span[] = [];
    const add = (r: DOMRect): void => { if (r.width > 1 && r.height > 1) taken.push({ left: (r.left - at.left) * k, right: (r.right - at.left) * k, top: (r.top - at.top) * k }); };
    for (const node of document.querySelectorAll('.ft-chat .ft-composer-bar button, .ft-chat .ft-context, .ft-chat .ft-skill-picks > *')) add(node.getBoundingClientRect());
    const notice = document.querySelector('.ft-chat .ft-bar-notice'), model = document.querySelector('.ft-chat .ft-model');
    if (notice?.textContent) { const range = document.createRange(); range.selectNodeContents(notice); const r = range.getBoundingClientRect(), f = notice.getBoundingClientRect(); add(new DOMRect(Math.max(r.left, f.left), r.top, Math.min(r.width, f.width), r.height)); }
    else if (notice) add(new DOMRect(notice.getBoundingClientRect().left, rect.bottom + 15, notice.clientWidth, 15));
    if (model && !model.textContent?.trim()) { const r = model.getBoundingClientRect(); add(new DOMRect(r.left - 104, r.top, 104, r.height)); }
    if (!this.watched) { this.watched = true; for (const node of document.querySelectorAll('.ft-chat .ft-bar-left, .ft-chat .ft-bar-notice, .ft-chat .ft-bar-right')) this.seen.observe(node); }
    this.edge = (rect.bottom - at.top) * k - 0.5;
    this.from = (rect.left - at.left) * k + CORNER;
    this.to = (rect.right - at.left) * k - CORNER;
    const key = [this.from, this.to, ...taken.flatMap((t) => [t.left, t.right, t.top - this.edge])].map(Math.round).join();
    if (key === this.key) return;
    this.key = key;
    this.seed(taken);
  }

  private seed(taken: Span[]): void {
    const had = this.hang, next: Icicle[] = [], room = Math.max(0, (this.stage?.height ?? 0) - this.edge - 190);
    let x = this.from + 2, i = 0;
    while (x < this.to - 2 && next.length < 90) {
      const was = had[i++], seed = was?.seed ?? Math.random() * 6, spread = Math.sin(seed * 11) * 0.5 + 0.5;
      const free = Math.min(FULL, room) * (0.2 + 0.8 * spread ** 1.7);
      let cap = free;
      for (const t of taken) {
        const off = Math.max(t.left - x, x - t.right, 0);
        if (off < 5) cap = Math.min(cap, (t.top - this.edge - 1.5) * (0.35 + 0.65 * spread));
        else if (off < 20) cap = Math.min(cap, (t.top - this.edge) + (off - 3) * 2.4);
      }
      cap = Math.max(1.5, cap);
      const wide = clamp(2.8 + cap * 0.17, 3, 11);
      next.push({ x, wide, cap, long: Math.min(cap, was?.long ?? 0), bend: Math.sin(seed * 3) * cap * 0.055, seed, pace: was?.pace ?? 0.6 + Math.random() * 0.8, wait: was?.wait ?? Math.random() * 6, swell: 0, next: 4 + Math.random() * 12, glint: 0 });
      x += wide * 0.7 + 2.6 + (Math.sin(seed * 17) * 0.5 + 0.5) ** 1.6 * 9;
    }
    this.hang = next;
  }

  finish(): void {
    this.falls = [];
    this.chips = [];
    this.drips = [];
    this.film = 1;
    for (const c of this.hang) { c.long = c.cap * (0.78 + 0.22 * Math.sin(c.seed)); c.glint = 0; }
  }

  close(): void { this.seen.disconnect(); }

  step(dt: number, build: number, floor: (x: number) => number, spray: Spray): void {
    this.clock += dt;
    const rate = (dt / 62) * Math.sqrt(build);
    if (this.hang.length) this.film = Math.min(1, this.film + rate * 2.2);
    for (const c of this.hang) {
      c.glint = Math.max(0, c.glint - dt * 1.6);
      if (c.wait > 0) { c.wait -= dt * build; continue; }
      if (c.long < c.cap) c.long += rate * c.pace * c.cap * (1.25 - 0.7 * (c.long / c.cap));
      if (c.long < 15 || !build) continue;
      if (c.swell > 0) {
        c.swell += dt / 1.5;
        if (c.swell < 1) continue;
        this.drips.push({ x: c.x + c.bend, y: this.edge + c.long + 1.4, vy: 0, r: 1.5 });
        c.swell = 0;
        c.next = 9 + Math.random() * 22;
      } else if ((c.next -= dt) < 0 && this.drips.length < MAX_DRIPS) c.swell = 0.01;
    }
    this.drips = this.drips.filter((d) => {
      d.vy += 1100 * dt;
      d.y += d.vy * dt;
      const at = floor(d.x);
      if (d.y < at) return true;
      spray(d.x, at, 3, 44);
      return false;
    });
    this.falls = this.falls.filter((f) => {
      f.vy += 1350 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.turn += f.spin * dt;
      const tipX = f.x - Math.sin(f.turn) * f.long, tipY = f.y + Math.cos(f.turn) * f.long, at = floor((f.x + tipX) / 2);
      if (Math.max(f.y, tipY) < at + 2) return true;
      this.shatter(f, tipX, tipY, at);
      spray((f.x + tipX) / 2, at, 5, 80);
      return false;
    });
    this.chips = this.chips.filter((c) => {
      c.life -= dt;
      if (c.rest) return c.life > 0;
      c.vy += 1300 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.turn += c.spin * dt;
      const at = floor(c.x) + 1;
      if (c.y < at || c.vy < 0) return c.life > 0;
      c.y = at;
      c.vy *= -0.32;
      c.vx *= 0.55;
      c.spin *= 0.5;
      if (Math.abs(c.vy) < 60) c.rest = true;
      return c.life > 0;
    });
  }

  private shatter(f: Fall, tipX: number, tipY: number, at: number): void {
    const n = clamp(Math.round(f.long / 4.5), 2, 10);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = f.x + (tipX - f.x) * k;
      this.chip(x, Math.min(at, f.y + (tipY - f.y) * k), f.wide * (0.75 - 0.45 * k) * (0.7 + Math.random() * 0.6), f.vx * 0.5, 60 + Math.random() * f.vy * 0.3);
    }
  }

  private chip(x: number, y: number, r: number, lean: number, up: number): void {
    if (this.chips.length >= MAX_CHIPS) this.chips.shift();
    this.chips.push({ x, y, vx: lean + (Math.random() - 0.5) * 190, vy: -up, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 26, r: clamp(r, 0.9, 5), life: 1.8 + Math.random() * 2, rest: false });
  }

  flick(from: { x: number; y: number }, to: { x: number; y: number }, vx: number, vy: number): void {
    const { edge, hang } = this, speed = Math.hypot(vx, vy);
    if (!hang.length || Math.max(from.y, to.y) < edge - 3 || Math.min(from.y, to.y) > edge + FULL + 6) return;
    const left = Math.min(from.x, to.x) - 4, right = Math.max(from.x, to.x) + 4, dx = to.x - from.x;
    for (const c of hang) {
      if (c.x < left || c.x > right || c.long < 2) continue;
      const k = Math.abs(dx) < 1 ? 1 : clamp((c.x - from.x) / dx, 0, 1), y = from.y + (to.y - from.y) * k;
      if (Math.min(y, Math.abs(dx) < 1 ? Math.min(from.y, to.y) : y) > edge + c.long + 3 || Math.max(from.y, to.y) < edge - 3 || y < edge - 3) continue;
      if (speed < SNAP) { c.glint = 1; continue; }
      this.snap(c, vx, vy);
    }
  }

  private snap(c: Icicle, vx: number, vy: number): void {
    const stub = Math.min(c.long * 0.3, 1.2 + Math.random() * 3), long = c.long - stub, wide = c.wide * (1 - 0.6 * stub / c.long), dir = Math.sign(vx) || 1;
    if (long < 6) for (let i = 0; i < 2; i++) this.chip(c.x, this.edge + stub + long * Math.random(), wide * 0.6, clamp(vx * 0.12, -120, 120), Math.random() * 60);
    else if (this.falls.length < MAX_FALLS) this.falls.push({ x: c.x, y: this.edge + stub, vx: clamp(vx * (0.1 + Math.random() * 0.12), -230, 230), vy: clamp(vy * 0.12, -90, 90) - Math.random() * 50, turn: 0, spin: -dir * (1 + Math.random() * 6 + Math.min(4, Math.abs(vx) / 500)), long, wide, bend: c.bend, seed: c.seed });
    for (let i = 0; i < 2; i++) this.chip(c.x, this.edge + stub, 1.1, clamp(vx * 0.1, -90, 90), 20 + Math.random() * 60);
    c.long = stub;
    c.wait = 2 + Math.random() * 5;
    c.swell = 0;
    c.next = 14 + Math.random() * 14;
  }

  paintBack(ctx: Ctx, paint: Paint, lift: number): void {
    const { edge, hang } = this, ice = paint.ink('--ft-ice'), shade = paint.ink('--ft-ice-shade');
    if (hang.length) {
      ctx.save();
      if (lift < 1) { ctx.translate(0, edge); ctx.scale(1, Math.max(0.02, lift)); ctx.translate(0, -edge); }
      this.pass(ctx, ice, shade, paint.ink('--ft-ice-light'), lift);
      ctx.restore();
    }
    ctx.lineCap = 'round';
    for (const f of this.falls) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.turn);
      ctx.globalAlpha = 0.72 * lift;
      ctx.fillStyle = ice;
      ctx.beginPath();
      trace(ctx, 0, 0, f.long, f.wide, f.bend, f.seed, 0.9);
      ctx.fill();
      ctx.globalAlpha = 0.9 * lift;
      ctx.strokeStyle = paint.ink('--ft-ice-light');
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-f.wide * 0.24, f.long * 0.08);
      ctx.quadraticCurveTo(-f.wide * 0.16, f.long * 0.4, f.bend * 0.6 - f.wide * 0.04, f.long * 0.72);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 0.95 * lift;
    ctx.fillStyle = ice;
    ctx.beginPath();
    for (const d of this.drips) { const tall = 1 + Math.min(1.4, d.vy / 300); ctx.moveTo(d.x + d.r, d.y); ctx.ellipse(d.x, d.y, d.r * (1.1 - 0.12 * tall), d.r * tall, 0, 0, TAU); }
    for (const c of hang) if (c.swell > 0) { const r = 0.7 + c.swell * 0.95; ctx.moveTo(c.x + c.bend + r, edge + c.long + r * 0.5); ctx.arc(c.x + c.bend, edge + c.long + r * 0.5, r, 0, TAU); }
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private pass(ctx: Ctx, ice: string, shade: string, light: string, lift: number): void {
    const { edge, hang, film, from, to } = this, fade = ctx.createLinearGradient(0, edge, 0, edge + FULL);
    fade.addColorStop(0, ice);
    fade.addColorStop(0.25, shade);
    fade.addColorStop(1, ice);
    ctx.globalAlpha = 0.62 * lift;
    ctx.fillStyle = fade;
    ctx.beginPath();
    for (const c of hang) if (c.long > 1) trace(ctx, c.x, edge, c.long, c.wide * (0.55 + 0.45 * (c.long / c.cap)), c.bend * (c.long / c.cap), c.seed, 1.7);
    ctx.fill();
    ctx.globalAlpha = 0.55 * lift * film;
    ctx.fillStyle = ice;
    ctx.beginPath();
    ctx.moveTo(from - 6, edge);
    for (let x = from; x <= to; x += 6) ctx.lineTo(x, edge + film * (1.3 + 0.7 * Math.sin(x * 0.11) + 0.5 * Math.sin(x * 0.37 + 2)));
    ctx.lineTo(to + 6, edge);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.88 * lift;
    ctx.strokeStyle = light;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (const c of hang) {
      if (c.long < 5) continue;
      const k = c.long / c.cap, w = c.wide * (0.55 + 0.45 * k), b = c.bend * k;
      ctx.moveTo(c.x - w * 0.31, edge + Math.min(3, c.long * 0.12));
      ctx.quadraticCurveTo(c.x - w * 0.22 + b * 0.05, edge + c.long * 0.24, c.x - w * 0.14 + b * 0.2, edge + c.long * 0.46);
    }
    ctx.stroke();
    ctx.strokeStyle = ice;
    ctx.globalAlpha = 0.75 * lift;
    ctx.beginPath();
    for (const c of hang) {
      if (c.long < 9) continue;
      const k = c.long / c.cap, w = c.wide * (0.55 + 0.45 * k), b = c.bend * k;
      ctx.moveTo(c.x + w * 0.22 + b * 0.08, edge + c.long * 0.3);
      ctx.quadraticCurveTo(c.x + w * 0.09 + b * 0.36, edge + c.long * 0.62, c.x + b * 0.94, edge + c.long * 0.96);
    }
    ctx.stroke();
    ctx.fillStyle = light;
    for (const c of hang) {
      if (c.long < 9) continue;
      const k = c.long / c.cap, w = c.wide * (0.55 + 0.45 * k), run = (this.clock * 0.16 + c.seed) % 1, shine = Math.max(c.glint, Math.sin(run * Math.PI) ** 2 * (c.seed % 1 < 0.45 ? 0.75 : 0.25));
      const at = c.glint > 0.1 ? 0.3 : 0.1 + run * 0.62, x = c.x - w * 0.2 * (1 - at) + c.bend * k * at * at;
      ctx.globalAlpha = shine * lift;
      ctx.beginPath();
      ctx.ellipse(x, edge + c.long * at, Math.max(0.5, w * 0.17 * (1.1 - at)), 1.2 + c.long * 0.06, 0, 0, TAU);
      ctx.fill();
    }
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    if (!this.chips.length) return;
    const base = ctx.globalAlpha;
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = paint.ink('--ft-ice-shade');
    ctx.fillStyle = paint.ink('--ft-ice');
    for (const c of this.chips) {
      ctx.globalAlpha = base * Math.min(1, c.life * 1.4) * 0.92;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const a = c.turn + i * 1.62, d = c.r * (i % 2 ? 0.6 : 1.25); ctx.lineTo(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.9); }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = base;
  }
}
