import { Frog } from './frog';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb } from './tint';

interface Fly {
  x: number; y: number; vx: number; vy: number; z: number; seed: number; way: number;
  t: number; rise: number; stay: number; fade: number; rest: number; glow: number;
  nosy: number; ring: number; fright: number; seat: Seat | null; sit: number; wary: number;
}
interface Seat { at: number; blade: Blade | null }
interface Blade { x: number; high: number; lean: number; wide: number; seed: number; bend: number; near: number }

const MOST = 140;
const CURIOUS = 34;
const SHY = 86;
const QUICK = 420;

const smooth = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class Fireflies extends Basic {
  private readonly frog = new Frog();
  private flies: Fly[] = [];
  private blades: Blade[] = [];
  private paint: Paint | null = null;
  private glows: HTMLCanvasElement[] = [];
  private lamp: HTMLCanvasElement | null = null;
  private rest = 0;
  private lure = 0;
  private lured = { x: 0, y: 0 };
  private gather = 0;
  private spin = Math.random() * TAU;
  private sat = 0;
  private wait = 0;
  private perch = 4;
  private roofAt = '';

  protected settle(): void {
    const { width, height, empty, roof } = this.stage;
    const want = Math.min(MOST, Math.round(clamp((width * height) / 17500, 14, 72) * (empty ? 1 : 0.62) * this.force.count ** 0.85 * this.share));
    while (this.flies.length > want) this.flies.pop();
    while (this.flies.length < want) this.flies.push(this.hatch(this.flies.length));
    for (const f of this.flies) { f.x = clamp(f.x, 4, width - 4); f.y = clamp(f.y, 4, height - 4); }
    const at = `${roof.left | 0},${roof.right | 0},${roof.top | 0},${empty}`;
    if (at !== this.roofAt) { this.roofAt = at; for (const f of this.flies) if (f.seat) this.leap(f, 0); }
    this.sow();
    this.frog.place(this.stage);
  }

  private hatch(n: number): Fly {
    const { width, height } = this.stage, z = (n * 0.618034 + 0.13) % 1;
    const f: Fly = {
      x: Math.random() * width, y: height * (1 - Math.random() ** 1.25 * 0.97), vx: 0, vy: 0, z, seed: Math.random() * 100, way: Math.random() < 0.5 ? -1 : 1,
      t: 0, rise: 0, stay: 0, fade: 0, rest: 0, glow: 0, nosy: Math.random(), ring: between(46, 112), fright: 0, seat: null, sit: 0, wary: Math.random() * 10,
    };
    this.wink(f);
    f.t = Math.random() * (f.rise + f.stay + f.fade + f.rest);
    return f;
  }

  private wink(f: Fly): void {
    f.t = 0;
    f.rise = f.seat ? between(0.7, 1) : between(0.32, 0.55);
    f.stay = between(0.12, 0.4);
    f.fade = between(1.5, 2.7);
    f.rest = f.seat ? between(0.9, 2) : between(0.9, 3.8);
  }

  private sow(): void {
    const { width, empty } = this.stage;
    const want = empty ? Math.round(clamp(width / 9.5, 40, 190) * (this.share < 1 ? 0.6 : 1)) : 0;
    if (!want) { this.blades = []; for (const f of this.flies) if (f.seat?.blade) this.leap(f, 0); return; }
    if (this.blades.length && Math.abs(this.sat - width) < 2) return;
    this.sat = width;
    this.blades = Array.from({ length: want }, () => {
      const x = Math.random() * width, tuft = 0.5 + 0.5 * Math.sin(x / 71 + 1.7) * Math.sin(x / 31 + 0.4), side = Math.abs(x / width - 0.5) * 2;
      const high = (9 + 30 * tuft + 34 * side ** 2.2 * tuft) * (0.55 + Math.random() * 0.75);
      return { x, high, lean: (Math.random() - 0.5) * high * 0.75, wide: 0.9 + Math.random() * 1.1, seed: x / 90 + Math.random() * 0.8, bend: 0, near: Math.random() };
    });
    for (const f of this.flies) if (f.seat?.blade) this.leap(f, 0);
  }

  still(): void {
    const { width, height, roof, empty } = this.stage;
    this.lift = this.going ? 0 : 1;
    this.gather = 0;
    this.lure = 0;
    this.flies.forEach((f, i) => {
      const a = i * 2.399963;
      f.x = width * (0.02 + 0.96 * ((i * 0.754877 + 0.05 * Math.sin(f.seed)) % 1));
      f.y = height * (0.04 + 0.92 * ((i * 0.56984 + 0.05 * Math.cos(f.seed * 3)) % 1) ** 0.8);
      f.vx = Math.cos(a * 1.7) * 14;
      f.vy = -4;
      f.seat = null;
      f.glow = i % 5 === 4 ? 0.12 : 0.45 + 0.55 * ((i * 0.37) % 1);
    });
    const near = this.flies.filter((f) => f.z > 0.55);
    near.slice(0, empty ? 2 : 1).forEach((f, i) => {
      f.seat = { at: roof.left + (roof.right - roof.left) * (i ? 0.71 : 0.24), blade: null };
      f.x = f.seat.at;
      f.y = roof.top;
      f.vx = f.vy = 0;
      f.glow = 0.9;
    });
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.6, 1.3);
    this.frog.step(dt, pointer);
    const speed = Math.hypot(pointer.vx, pointer.vy), { width, height, roof, empty } = this.stage;
    this.rest = pointer.inside && speed < 40 ? this.rest + dt : pointer.inside && speed < 160 ? Math.max(0, this.rest - dt * 1.5) : 0;
    const keen = this.rest > 0.45 && !this.going;
    this.lure += ((keen ? 1 : 0) - this.lure) * Math.min(1, dt * (keen ? 1.5 : speed > QUICK ? 9 : 1.6));
    if (keen) { const k = Math.min(1, dt * 3); this.lured.x += (pointer.x - this.lured.x) * k; this.lured.y += (pointer.y - this.lured.y) * k; }
    else if (pointer.inside && this.lure < 0.3) this.lured = { x: pointer.x, y: pointer.y };
    this.gather += (air.clear - this.gather) * Math.min(1, dt * 0.9);
    this.spin += dt * 0.24;
    this.perch -= dt;
    if (this.perch < 0) { this.perch = between(3, 8); this.offer(); }
    const gust = air.wind * (22 + 16 * Math.sin(this.clock * 0.7) + 9 * Math.sin(this.clock * 1.9)), breeze = 3 * Math.sin(this.clock * 0.13) * Math.min(2, this.force.wind);
    for (const b of this.blades) {
      const dx = b.x - pointer.x, dy = height - b.high - pointer.y, push = pointer.inside && Math.abs(dx) < 46 && dy < 40 ? (Math.sign(dx) || 1) * (1 - Math.abs(dx) / 46) * 20 * clamp(1 - dy / 40, 0, 1) : 0;
      b.bend += (push - b.bend) * Math.min(1, dt * (push ? 9 : 2.4));
    }
    const shy = Math.max(0.22, 1 - CURIOUS / this.flies.length), mid = { x: (roof.left + roof.right) / 2, y: empty ? (roof.top + roof.bottom) / 2 - 34 : height * 0.42 }, rx = Math.min(width * 0.44, (roof.right - roof.left) / 2 + 96), ry = Math.min(height * 0.36, empty ? 190 : 230);
    this.flies.forEach((f, i) => {
      this.shine(f, dt);
      f.fright = Math.max(0, f.fright - dt * 0.75);
      if (!f.seat) f.wary -= dt;
      const dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy) + 0.01;
      if (pointer.inside && speed > QUICK && d < 170 && f.fright < 0.6) {
        const near = 1 - d / 170, away = 150 + 190 * near;
        if (f.seat) this.leap(f, away);
        f.vx += (dx / d) * away * near + clamp(pointer.vx, -1600, 1600) * 0.07 * near;
        f.vy += (dy / d) * away * near + clamp(pointer.vy, -1600, 1600) * 0.07 * near;
        f.fright = 1;
      }
      if (f.seat && this.sits(f, dt, pointer, d)) return;
      const t = this.clock, swing = 0.95 * Math.sin(t * (0.31 + f.z * 0.12) + f.seed) + 0.75 * Math.sin(t * 0.19 + f.seed * 2.7) + 0.4 * Math.sin(t * 0.83 + f.seed * 1.3);
      const heading = f.seed + swing * 2.2 + t * 0.09 * f.way, pace = (11 + 21 * f.z) * (0.85 + 0.15 * this.force.speed) * (1 + f.fright * 1.6);
      let wx = Math.cos(heading) * pace, wy = Math.sin(heading) * pace * 0.72, grip = 1.1;
      const up = f.t < f.rise + f.stay + 0.35 ? 1 : 0;
      wy += up ? -15 - 9 * f.z : 4;
      if (this.lure > 0.04 && f.nosy > shy && f.fright < 0.3 && this.gather < 0.5) {
        const ax = this.lured.x - f.x, ay = this.lured.y - f.y, far = Math.hypot(ax, ay) + 0.01, ring = f.ring * (1 + 0.16 * Math.sin(t * 0.5 + f.seed));
        if (far < 600) {
          const k = this.lure * smooth((600 - far) / 260) * (far < ring * 2 ? 1 : 0.85), pull = clamp((far - ring) * 0.8, -50, 56 + 38 * f.nosy), turn = f.way * (20 + 13 * f.z) * clamp(1.6 - far / (ring * 2.4), 0, 1);
          wx += ((ax / far) * pull - (ay / far) * turn + Math.cos(heading) * 5 - wx) * k;
          wy += ((ay / far) * pull + (ax / far) * turn + Math.sin(heading) * 5 - (up ? 5 : 0) - wy) * k;
          grip = 1.1 + 1.3 * k;
        }
      }
      if (this.gather > 0.02) {
        const slot = (i / this.flies.length) * TAU + this.spin * (0.86 + 0.28 * ((i * 0.618) % 1)), loose = 0.84 + 0.34 * ((i * 0.387) % 1) + 0.04 * Math.sin(t * 0.6 + f.seed);
        const gx = mid.x + Math.cos(slot) * rx * loose - f.x, gy = mid.y + Math.sin(slot) * ry * loose - f.y, far = Math.hypot(gx, gy) + 0.01, go = Math.min(118, far * 0.95), k = smooth(this.gather * 1.25);
        wx += ((gx / far) * go - Math.sin(slot) * rx * 0.2 + Math.cos(heading) * 5 - wx) * k;
        wy += ((gy / far) * go + Math.cos(slot) * ry * 0.2 + Math.sin(heading) * 5 - wy) * k;
        grip += 1.1 * k;
      }
      const edge = 46, floor = height - 16;
      wx += (f.x < edge ? (edge - f.x) * 0.9 : f.x > width - edge ? (width - edge - f.x) * 0.9 : 0) + (gust + breeze) * (0.55 + 0.6 * f.z);
      wy += f.y < edge ? (edge - f.y) * 0.9 : f.y > floor ? (floor - f.y) * 1.6 : 0;
      if (this.going) wy -= 26;
      const k = Math.min(1, dt * (f.fright > 0.4 ? 0.9 : grip));
      f.vx += (wx - f.vx) * k;
      f.vy += (wy - f.vy) * k;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < -30) f.x = width + 26;
      else if (f.x > width + 30) f.x = -26;
      f.y = clamp(f.y, -20, height + 10);
    });
    this.part(dt);
  }

  private part(dt: number): void {
    if (this.lure < 0.1) return;
    const near = this.flies.filter((f) => this.close(f) > 0.08);
    for (let i = 0; i < near.length; i++) {
      for (let k = i + 1; k < near.length; k++) {
        const a = near[i], b = near[k], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) + 0.01;
        if (d > 44) continue;
        const push = ((44 - d) * 3.2 * dt) / d;
        a.vx -= dx * push; a.vy -= dy * push;
        b.vx += dx * push; b.vy += dy * push;
      }
    }
  }

  private close(f: Fly): number {
    return this.lure > 0.05 && !f.seat ? this.lure * clamp(1.6 - Math.hypot(f.x - this.lured.x, f.y - this.lured.y) / 150, 0, 1) : 0;
  }

  private shine(f: Fly, dt: number): void {
    f.t += dt * (f.t > f.rise + f.stay + f.fade ? 1 + 2 * this.close(f) : 1);
    if (f.t > f.rise + f.stay + f.fade + f.rest) this.wink(f);
    const past = f.t - f.rise - f.stay;
    f.glow = f.t < f.rise ? smooth(f.t / f.rise) : past < 0 ? 1 : past < f.fade ? (1 - past / f.fade) ** 1.7 : 0;
  }

  private offer(): void {
    if (this.going || this.gather > 0.15) return;
    const { roof, empty, chip } = this.stage, seated = this.flies.filter((f) => f.seat).length, most = clamp(Math.round(1.6 + this.force.count * 1.3), 2, 5);
    if (seated >= most || chip) return;
    const free = this.flies.filter((f) => !f.seat && f.z > 0.42 && f.fright <= 0 && f.wary <= 0);
    if (!free.length) return;
    const f = free[Math.random() * free.length | 0], blade = empty && Math.random() < 0.4 ? this.blades.filter((b) => b.high > 34)[0 | Math.random() * 12] ?? null : null;
    let at = roof.left + 24 + Math.random() * (roof.right - roof.left - 48);
    for (const o of this.flies) if (o.seat && !o.seat.blade && !blade && Math.abs(o.seat.at - at) < 40) at = clamp(at + 70, roof.left + 24, roof.right - 24);
    f.seat = { at, blade };
    f.sit = 0;
    f.wary = between(9, 24);
  }

  private leap(f: Fly, push: number): void {
    f.seat = null;
    f.sit = 0;
    f.vy = -38 - push * 0.2;
    f.vx += (Math.random() - 0.5) * 50;
    f.wary = between(4, 14);
  }

  private tip(b: Blade): { x: number; y: number } {
    const sway = b.lean + b.bend + (Math.sin(this.clock * 0.9 + b.seed) + 0.5 * Math.sin(this.clock * 1.7 + b.seed * 2.1)) * b.high * 0.06;
    return { x: b.x + sway, y: this.stage.height - Math.sqrt(Math.max(9, b.high * b.high - sway * sway * 0.6)) };
  }

  private sits(f: Fly, dt: number, pointer: Pointer, d: number): boolean {
    const seat = f.seat as Seat, spot = seat.blade ? this.tip(seat.blade) : { x: seat.at, y: this.stage.roof.top - 0.5 };
    if (this.going || this.gather > 0.2 || (pointer.inside && d < SHY)) { this.leap(f, 60); return false; }
    if (f.sit > 0) {
      f.sit += dt;
      f.wary -= dt;
      if (!seat.blade && Math.sin(this.clock * 0.5 + f.seed) > 0.8) seat.at = clamp(seat.at + f.way * dt * 3.2, this.stage.roof.left + 18, this.stage.roof.right - 18);
      f.x = spot.x;
      f.y = spot.y;
      f.vx = f.vy = 0;
      if (f.wary < 0) { this.leap(f, 0); return false; }
      return true;
    }
    const ax = spot.x - f.x, ay = spot.y - f.y, far = Math.hypot(ax, ay) + 0.01, high = clamp(Math.abs(ax) * 0.35, 0, 46), pace = Math.min(52, 9 + far * 0.9), k = Math.min(1, dt * 2.6);
    f.vx += ((ax / far) * pace + Math.cos(this.clock * 1.7 + f.seed) * Math.min(9, far * 0.2) - f.vx) * k;
    f.vy += (((ay - high) / Math.max(far, high)) * pace - f.vy) * k;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (far < 2.4) { f.sit = 0.01; f.t = Math.min(f.t, f.rise); }
    return true;
  }

  frontDue(dt: number): boolean {
    this.wait += dt;
    if (this.lift >= 1 && this.wait < 0.045) return false;
    this.wait = 0;
    return true;
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    const glow = paint.ink('--ft-firefly'), core = paint.ink('--ft-firefly-core');
    const round = (r: number, colour: string, at: (d: number) => number): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = c.height = r * 2;
      const g = c.getContext('2d') as Ctx, ink = rgb(colour).join(','), halo = g.createRadialGradient(r, r, 0, r, r, r);
      for (let i = 0; i <= 48; i++) { const d = (i / 48) ** 1.6; halo.addColorStop(d, `rgba(${ink},${at(d).toFixed(4)})`); }
      g.fillStyle = halo;
      g.fillRect(0, 0, r * 2, r * 2);
      return c;
    };
    this.glows = [48, 80, 112].map((r) => round(r, glow, (d) => (0.56 * Math.exp(-d * d * 7.5) + 0.44 * Math.exp(-d * 9)) * (1 - d) ** 0.8));
    this.lamp = round(24, core, (d) => Math.exp(-((d / 0.5) ** 2.6)) * (1 - d ** 6));
  }

  private light(ctx: Ctx, f: Fly, power: number): void {
    const size = f.z < 0.45 ? 0 : f.z < 0.82 ? 1 : 2, r = [10 + 12 * f.z, 17 + 20 * f.z, 28 + 24 * f.z][size] * (0.74 + 0.26 * f.glow);
    ctx.globalAlpha = clamp(power, 0, 1);
    ctx.drawImage(this.glows[size], f.x - r, f.y - r, r * 2, r * 2);
    const heart = r * [0.3, 0.17, 0.125][size];
    ctx.globalAlpha = clamp(power, 0, 1) ** 1.7;
    ctx.drawImage(this.lamp as HTMLCanvasElement, f.x - heart, f.y - heart, heart * 2, heart * 2);
  }

  private body(ctx: Ctx, f: Fly, k: number): void {
    const s = 0.95 + f.z * 0.6, seated = f.sit > 0, dir = Math.sign(f.vx) || f.way;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(dir * s, s);
    ctx.rotate(seated ? 0 : -0.5);
    ctx.fillStyle = ctx.strokeStyle = (this.paint as Paint).ink('--ft-firefly-body');
    if (!seated) {
      ctx.globalAlpha = k * 0.36;
      ctx.beginPath();
      ctx.ellipse(1, -4.4, 3.2, 1.1, 1.08, 0, TAU);
      ctx.ellipse(3.2, -4.4, 3.2, 1.05, 1.86, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = k * 0.92;
    ctx.lineWidth = 0.34;
    ctx.beginPath();
    if (seated) { ctx.moveTo(1.4, -1); ctx.lineTo(1, 0.2); ctx.moveTo(2.8, -1); ctx.lineTo(3, 0.2); ctx.moveTo(3.9, -1.2); ctx.lineTo(4.7, 0.2); }
    ctx.moveTo(5, -2.4);
    ctx.quadraticCurveTo(5.8, -3.7, 7.1, -3.8);
    ctx.moveTo(5.2, -2.2);
    ctx.quadraticCurveTo(6.3, -2.9, 7.6, -2.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(2, -2, 2.6, 1.08, 0.06, 0, TAU);
    ctx.ellipse(4.7, -1.9, 0.95, 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = (this.paint as Paint).ink('--ft-firefly-core');
    ctx.globalAlpha = k * f.glow;
    ctx.beginPath();
    ctx.ellipse(0.1, -1.35, 1.7, 0.78, 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const calm = (this.stage.empty ? 1 : 0.62) * this.lift, together = this.gather;
    for (const f of this.flies) {
      const lit = Math.max(f.glow * (1 + 0.25 * together), together * (0.42 + 0.14 * Math.sin(this.clock * 0.9 + f.seed)), this.close(f) * (0.42 + 0.14 * Math.sin(this.clock * 0.8 + f.seed)));
      if (lit > 0.015) this.light(ctx, f, lit * (0.62 + 0.38 * f.z) * calm);
      if (f.z > 0.72 && !f.sit && lit > 0.2) this.body(ctx, f, lit * calm * 0.85);
    }
    this.frog.paint(ctx, paint, this.lift);
    this.grass(ctx, paint);
    ctx.globalAlpha = 1;
  }

  private grass(ctx: Ctx, paint: Paint): void {
    if (!this.blades.length) return;
    const { height } = this.stage;
    for (const far of [true, false]) {
      ctx.fillStyle = paint.ink(far ? '--ft-grass-far' : '--ft-grass');
      ctx.globalAlpha = this.lift;
      ctx.beginPath();
      for (const b of this.blades) {
        if (b.near < 0.45 !== far) continue;
        const t = this.tip(b), mx = b.x + (t.x - b.x) * 0.28, my = height - (height - t.y) * 0.58;
        ctx.moveTo(b.x - b.wide, height + 1);
        ctx.quadraticCurveTo(mx - b.wide * 0.8, my, t.x, t.y);
        ctx.quadraticCurveTo(mx + b.wide * 0.8, my, b.x + b.wide, height + 1);
      }
      ctx.fill();
    }
  }

  paintFront(ctx: Ctx, _paint: Paint): void {
    const { roof } = this.stage;
    for (const f of this.flies) {
      if (!f.seat || f.seat.blade || (!f.sit && Math.abs(f.y - roof.top) > 1)) continue;
      const power = (0.16 + 0.84 * f.glow) * this.lift, w = 20 + 16 * f.z;
      ctx.globalAlpha = power * 0.85;
      ctx.drawImage(this.glows[1], f.x - w, roof.top - 1.5, w * 2, 4);
      this.body(ctx, f, (0.55 + 0.45 * f.glow) * this.lift);
    }
    ctx.globalAlpha = 1;
  }
}
