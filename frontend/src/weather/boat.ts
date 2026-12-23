import type { Pool, Splash } from './pool';
import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';

type Cargo = 'none' | 'flag' | 'ladybird';
interface Boat { x: number; y: number; vx: number; vy: number; tilt: number; roll: number; yaw: number; turn: number; scale: number; size: number; wet: number; duck: number; sunk: number; jolt: number; phase: number; ruled: boolean; cargo: Cargo }
interface Bubble { x: number; y: number; r: number; phase: number }
interface Flyer { x: number; y: number; age: number; dir: number; phase: number }
export type Rgb = [number, number, number];

const MAX_BOATS = 2;
const MAX_BUBBLES = 28;
const DRAFT = 0.17;
const LOOK = 0.24;
const TONES = 18;
const LIGHT = [-0.56, 0.62, 0.55];
const SHAPE: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0.6, 0], [-1, 0.6, 0], [0, 0.41, 0.4], [0, 0.41, -0.4], [0.52, 0, 0], [-0.52, 0, 0], [0, 0, 0.2], [0, 0, -0.2],
  [0, 1.08, 0], [0.5, 0.2, 0], [-0.5, 0.2, 0], [0, 0.2, 0.19], [0, 0.2, -0.19],
];
const FACES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 2, 6], [0, 6, 4], [1, 2, 6], [1, 6, 5], [0, 3, 7], [0, 7, 4], [1, 3, 7], [1, 7, 5],
  [8, 9, 11], [8, 10, 11], [8, 9, 12], [8, 10, 12],
];
const HULL = 8;
const NORMALS = FACES.map(([a, b, c], i) => {
  const [p, q, r] = [SHAPE[a], SHAPE[b], SHAPE[c]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const side = i % 8 < (i < HULL ? 4 : 2) ? 1 : -1, k = (Math.sign(n[2]) === side ? 1 : -1) / Math.hypot(n[0], n[1], n[2]);
  return [n[0] * k, n[1] * k, n[2] * k];
});

export function rgb(ctx: Ctx, value: string): Rgb {
  ctx.fillStyle = '#808080';
  ctx.fillStyle = value;
  const hex = String(ctx.fillStyle);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0) as Rgb;
}

export class Fleet {
  boats: Boat[] = [];
  private bubbles: Bubble[] = [];
  private flyers: Flyer[] = [];
  private wait = 9 + Math.random() * 12;
  private clock = Math.random() * 100;
  private blow = -1;
  private stage!: Stage;
  private full = 0;
  private paint: Paint | null = null;
  private tones: string[] = [];
  private readonly at = new Float32Array(SHAPE.length * 2);

  place(stage: Stage): void {
    this.stage = stage;
    this.full = this.size();
    if (!this.full) this.boats = [];
    if (this.full < 26) for (const b of this.boats) b.cargo = 'none';
  }

  pose(pool: Pool): void {
    this.bubbles = [];
    this.flyers = [];
    const { empty, roof, width } = this.stage;
    this.boats.length = this.full && (empty || roof.left > 90) ? Math.min(1, this.boats.length) : 0;
    if (!this.full || (!empty && roof.left <= 90)) return;
    const b = this.boats[0] ?? this.launch(0, -1);
    Object.assign(b, { x: empty ? width * 0.2 : roof.left * 0.45, tilt: -0.05, duck: 0, sunk: 0, wet: 0, yaw: Math.PI + 0.36, size: this.full, cargo: this.full < 26 ? 'none' : 'ladybird' });
    b.y = pool.at(b.x);
  }

  private size(): number {
    const { empty, height, roof } = this.stage, room = height - roof.bottom;
    return room < (empty ? 60 : 10) ? 0 : empty ? Math.min(33, (room - 26) * 0.5) : 19;
  }

  private launch(x: number, dir: number): Boat {
    const dice = Math.random(), scale = 0.92 + Math.random() * 0.16, size = this.full * scale;
    const b: Boat = { x, y: 0, vx: dir * 20, vy: 0, tilt: 0, roll: 0, yaw: dir < 0 ? Math.PI + 0.36 : 0.36, turn: 0, scale, size, wet: 0, duck: 0, sunk: 0, jolt: 0, phase: Math.random() * TAU, ruled: Math.random() < 0.6, cargo: size < 26 || dice > 0.34 ? 'none' : dice > 0.17 ? 'flag' : 'ladybird' };
    this.boats.push(b);
    return b;
  }

  struck(x: number, was: number, now: number): boolean {
    for (const b of this.boats) {
      const off = Math.abs(x - b.x) / b.size;
      if (off > 0.95 || b.sunk) continue;
      const top = b.y - b.size * (off < 0.4 ? (0.86 - off * 0.9) * (1 - b.duck * 0.6) : 0.34);
      if (was > top || now < top) continue;
      b.vy += 17;
      b.roll += ((x - b.x) / b.size) * 0.75;
      b.wet = Math.max(b.wet, Math.min(0.28, b.wet + 0.0025));
      return true;
    }
    return false;
  }

  step(dt: number, pointer: Pointer, pool: Pool, wind: number, going: boolean, splash: Splash): void {
    this.clock += dt;
    this.blow = wind;
    const { width, height } = this.stage, afloat = pool.level > pool.deepest * 0.6 && pool.level > 4;
    if (afloat && !going && this.full) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = 38 + Math.random() * 55;
        const dir = wind < 0 ? -1 : 1, x = dir < 0 ? width + 50 : -50;
        if (this.boats.length < MAX_BOATS && this.boats.every((b) => Math.abs(b.x - x) > 140)) this.launch(x, dir).y = pool.surface;
      }
    }
    for (const b of this.boats) this.sail(b, dt, pointer, pool, wind, splash);
    if (this.boats.length === 2) this.meet(this.boats[0], this.boats[1]);
    this.boats = this.boats.filter((b) => b.x > -70 && b.x < width + 70 && b.y < height + b.size * 1.3);
    this.bubbles = this.bubbles.filter((u) => {
      u.y -= (16 + u.r * 9) * dt;
      u.x += Math.sin(this.clock * 7 + u.phase) * 9 * dt;
      if (u.y > pool.at(u.x) + 1) return true;
      pool.poke(u.x, 34 * u.r);
      return false;
    });
    this.flyers = this.flyers.filter((f) => {
      f.age += dt;
      const rush = Math.min(1, f.age * 1.4);
      f.x += (f.dir * (34 + 40 * rush) + Math.sin(f.age * 4.6 + f.phase) * 58) * dt;
      f.y -= (18 + 62 * rush + Math.cos(f.age * 3.7 + f.phase) * 46) * dt;
      return f.y > -20 && f.x > -20 && f.x < width + 20;
    });
  }

  private sail(b: Boat, dt: number, pointer: Pointer, pool: Pool, wind: number, splash: Splash): void {
    const half = b.size * 0.66, left = pool.at(b.x - half), right = pool.at(b.x + half), water = (left + right + 2 * pool.at(b.x)) / 4, lean = Math.atan2(right - left, 2 * half);
    b.size += (this.full * b.scale - b.size) * Math.min(1, dt * 4);
    b.yaw += b.turn * dt;
    b.turn += (-Math.sin(2 * (b.yaw - 0.34 - 0.2 * Math.sin(this.clock * 0.31 + b.phase))) * 1.5 - b.turn * 0.95) * dt;
    if (b.sunk > 0) { this.founder(b, dt, pool); return; }
    b.vy += ((water - b.y) * 74 - b.vy * 6.4) * dt;
    b.y += b.vy * dt;
    b.roll += ((lean * 1.5 - b.tilt) * 50 - b.roll * 3.1) * dt;
    b.tilt = clamp(b.tilt + b.roll * dt, -1.25, 1.25);
    b.vx += (clamp(wind * 0.4, -74, 74) * (1 - b.wet * 0.5) - b.vx) * Math.min(1, dt * 0.75) + clamp(lean, -0.7, 0.7) * 170 * dt;
    b.x += b.vx * dt;
    this.nudge(b, dt, pointer, pool, splash);
    const over = Math.abs(b.tilt) - 0.62, swamp = b.y - b.size * 0.3 - Math.min(left, right);
    if (over > 0 || swamp > 0) b.wet += (Math.max(0, over) * 1.7 + (swamp > 0 ? 0.5 : 0)) * dt;
    else if (b.wet > 0.3) b.wet += (b.wet > 0.82 ? 0.05 : -0.02) * dt;
    b.jolt -= dt;
    if (b.cargo === 'ladybird' && ((b.jolt > 0 && Math.abs(b.tilt) > 0.4) || b.wet > 0.6)) this.fly(b);
    if (b.wet >= 1) { b.sunk = 0.001; splash(b.x, b.y, 6, 70, 0); }
    if (Math.random() < dt * 5) pool.poke(b.x + Math.sign(b.vx) * half, 9 + Math.min(20, Math.abs(b.vx) * 0.25));
    this.stoop(b, dt, pool);
  }

  private nudge(b: Boat, dt: number, pointer: Pointer, pool: Pool, splash: Splash): void {
    if (!pointer.inside || !pointer.path.length || pointer.y < b.y - b.size || pointer.y > this.stage.height + 4) return;
    const dx = b.x - pointer.x, near = 1 - Math.max(0, Math.abs(dx) - b.size) / 46;
    if (near <= 0) return;
    const push = clamp(pointer.vx, -1900, 1900) * near, hard = Math.abs(push);
    if (hard > 220) b.jolt = 1.4;
    b.vx = clamp(b.vx + push * 0.62 * dt, -260, 260);
    b.roll += push * 0.03 * dt;
    b.vy += (hard * 0.12 + clamp(pointer.vy, -900, 900) * 0.3 * near) * dt;
    b.turn = clamp(b.turn + (push * 0.016 + (pointer.y > pool.surface ? 1 : -1) * hard * 0.012) * dt, -6, 6);
    if (hard > 550) {
      b.wet += (hard - 550) * 0.0028 * dt;
      if (Math.random() < dt * 14) splash(b.x + Math.sign(push) * b.size * 0.7, b.y - 2, 2, 90, push * 0.06);
    }
  }

  private stoop(b: Boat, dt: number, pool: Pool): void {
    const { roof } = this.stage, clear = pool.surface - roof.bottom, by = Math.max(roof.left - b.x, b.x - roof.right) - b.size * 1.15;
    const want = clear > b.size * 1.05 ? 0 : clamp(1 - by / (b.size * 1.6), 0, 1);
    b.duck += (want - b.duck) * Math.min(1, dt * 5);
  }

  private founder(b: Boat, dt: number, pool: Pool): void {
    b.sunk += dt;
    const side = Math.cos(b.yaw) < 0 ? -1 : 1, slow = Math.min(1, b.sunk / 1.6);
    b.vx *= Math.exp(-dt * 1.4);
    b.x += (b.vx + Math.sin(b.sunk * 2.3 + b.phase) * 5) * dt;
    b.y += (3 + 15 * slow * slow) * dt;
    b.tilt += (side * 0.42 * slow + Math.sin(b.sunk * 2.1) * 0.07 - b.tilt) * Math.min(1, dt * 1.8);
    if (this.bubbles.length < MAX_BUBBLES && Math.random() < dt * 9) this.bubbles.push({ x: b.x + (Math.random() - 0.5) * b.size * 1.3, y: Math.min(this.stage.height + 2, b.y + Math.random() * 6), r: 0.8 + Math.random() * 1.5, phase: Math.random() * TAU });
    if (Math.random() < dt * 3) pool.poke(b.x + (Math.random() - 0.5) * b.size, 26);
  }

  private fly(b: Boat): void {
    b.cargo = 'none';
    this.flyers.push({ x: b.x - b.size * 0.5, y: b.y - b.size * 0.6, age: 0, dir: Math.random() < 0.5 ? -1 : 1, phase: Math.random() * TAU });
  }

  private meet(a: Boat, b: Boat): void {
    const dx = b.x - a.x, need = (a.size + b.size) * 0.92 - Math.abs(dx);
    if (need <= 0 || a.sunk || b.sunk) return;
    const side = Math.sign(dx) || 1, share = (a.vx + b.vx) / 2;
    a.x -= (side * need) / 2;
    b.x += (side * need) / 2;
    a.roll -= side * 0.5;
    b.roll += side * 0.5;
    a.vx = share - side * 6;
    b.vx = share + side * 6;
  }

  paintAir(ctx: Ctx, paint: Paint, lift: number): void {
    for (const f of this.flyers) {
      const beat = 0.55 + 0.45 * Math.sin(f.age * 74), open = Math.min(1, f.age * 5);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.dir * 0.5 + Math.sin(f.age * 4.6 + f.phase) * 0.3);
      ctx.globalAlpha = 0.34 * lift;
      ctx.fillStyle = paint.rain;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 4.6, 1.4, 5.2, 1.9 * beat + 0.5, s * 0.5, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = lift;
      ctx.fillStyle = paint.ink('--ft-coal');
      ctx.beginPath();
      ctx.ellipse(0, 0.6, 1.9, 3.1, 0, 0, TAU);
      ctx.arc(0, -3, 1.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = paint.ink('--ft-leaf-red');
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * (1.2 + 2.6 * open), -0.6 - 0.6 * open, 1.9, 3.3, s * 0.95 * open, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  paintHulls(ctx: Ctx, paint: Paint, lift: number): void {
    if (!this.boats.length) return;
    if (paint !== this.paint) this.tint(ctx, paint);
    ctx.save();
    this.keep(ctx);
    for (const b of this.boats) this.hull(ctx, paint, b, lift);
    ctx.restore();
  }

  paintWater(ctx: Ctx, paint: Paint, pool: Pool, lift: number): void {
    if (!this.boats.length && !this.bubbles.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (const b of this.boats) if (b.sunk < 1) this.mirror(ctx, paint, b, pool, lift * (1 - b.sunk));
    if (this.bubbles.length) {
      ctx.strokeStyle = paint.rain;
      ctx.lineWidth = 0.8;
      ctx.globalAlpha = 0.85 * lift;
      ctx.beginPath();
      for (const u of this.bubbles) { ctx.moveTo(u.x + u.r, u.y); ctx.arc(u.x, u.y, u.r, 0, TAU); }
      ctx.stroke();
    }
    ctx.restore();
  }

  private keep(ctx: Ctx): void {
    const { roof, width, height } = this.stage;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.rect(roof.left, roof.top, roof.right - roof.left, roof.bottom - roof.top);
    ctx.clip('evenodd');
  }

  private tint(ctx: Ctx, paint: Paint): void {
    this.paint = paint;
    const lit = rgb(ctx, paint.ink('--ft-boat')), dim = rgb(ctx, paint.ink('--ft-boat-shade'));
    this.tones = Array.from({ length: TONES }, (_, i) => `rgb(${lit.map((v, k) => Math.round(dim[k] * 0.62 + (v - dim[k] * 0.62) * (i / (TONES - 1)))).join(' ')})`);
  }

  private project(b: Boat): void {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), k = b.size, down = DRAFT + b.wet * 0.13 + b.duck * 0.1;
    for (let i = 0; i < SHAPE.length; i++) {
      const [x, y, z] = SHAPE[i], up = y - b.duck * (i === 8 ? 0.68 : i < 2 ? 0.17 : 0);
      this.at[i * 2] = (x * c + z * s) * k;
      this.at[i * 2 + 1] = ((z * c - x * s) * Math.sin(LOOK) * 0.8 - (up - down) * Math.cos(LOOK)) * k;
    }
  }

  private trace(ctx: Ctx, ...points: number[]): void {
    const { at } = this;
    ctx.beginPath();
    points.forEach((p, i) => { if (i) ctx.lineTo(at[p * 2], at[p * 2 + 1]); else ctx.moveTo(at[p * 2], at[p * 2 + 1]); });
  }

  private between(ctx: Ctx, a: number, b: number, f: number, c: number, d: number, g: number): void {
    const { at } = this;
    ctx.moveTo(at[a * 2] + (at[b * 2] - at[a * 2]) * f, at[a * 2 + 1] + (at[b * 2 + 1] - at[a * 2 + 1]) * f);
    ctx.lineTo(at[c * 2] + (at[d * 2] - at[c * 2]) * g, at[c * 2 + 1] + (at[d * 2 + 1] - at[c * 2 + 1]) * g);
  }

  private hull(ctx: Ctx, paint: Paint, b: Boat, lift: number): void {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), fine = b.size / 33;
    this.project(b);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.tilt);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = lift;
    const lx = LIGHT[0] * Math.cos(b.tilt) - LIGHT[1] * Math.sin(b.tilt), ly = LIGHT[0] * Math.sin(b.tilt) + LIGHT[1] * Math.cos(b.tilt);
    for (let k = 0; k < FACES.length * 3; k++) {
      const pass = Math.floor(k / FACES.length), i = k % FACES.length, n = NORMALS[i], nx = n[0] * c + n[2] * s, nz = n[2] * c - n[0] * s;
      const out = n[1] * Math.sin(LOOK) + nz * Math.cos(LOOK) > 0;
      if (pass !== (i >= HULL ? (out ? 1 : 3) : out ? 2 : 0)) continue;
      const lit = (nx * lx + n[1] * ly + nz * LIGHT[2]) * (out ? 1 : -1);
      const tone = clamp((out ? 0.52 + 0.62 * lit : 0.3 + 0.22 * lit) - (i < HULL ? b.wet * 0.2 : 0), 0, 1);
      ctx.fillStyle = ctx.strokeStyle = this.tones[Math.round(tone * (TONES - 1))];
      ctx.lineWidth = 0.6;
      this.trace(ctx, ...FACES[i]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (out) this.crease(ctx, paint, b, i, fine, lift);
    }
    if (b.cargo === 'flag') this.flag(ctx, paint, b);
    if (b.cargo === 'ladybird') this.ladybird(ctx, paint, b, lift);
    ctx.restore();
  }

  private crease(ctx: Ctx, paint: Paint, b: Boat, i: number, fine: number, lift: number): void {
    const [p, q, r] = FACES[i];
    if (b.ruled && (i >= HULL || i % 2 === 0)) {
      ctx.strokeStyle = paint.water;
      ctx.lineWidth = 0.55 * fine;
      ctx.globalAlpha = 0.5 * lift;
      ctx.beginPath();
      for (const f of i >= HULL ? [0.3, 0.46, 0.62, 0.78] : [0.36, 0.6, 0.84]) this.between(ctx, p, i >= HULL ? q : i === 0 || i === 4 ? 4 : 5, f, i >= HULL ? p : q, r, f);
      ctx.stroke();
    }
    ctx.strokeStyle = this.tones[1];
    ctx.lineWidth = 0.7 * fine;
    ctx.globalAlpha = 0.55 * lift;
    ctx.beginPath();
    if (i >= HULL) this.between(ctx, p, r, 0, p, r, 1);
    else if (i % 2 === 0) {
      this.between(ctx, q, r, 0, q, r, 1);
      this.between(ctx, p, r, 0, p, r, 1);
      if (!b.ruled) this.between(ctx, p, r, 0.24, q, r, 0.36);
    }
    ctx.stroke();
    if (i < HULL && i % 2 === 0) {
      ctx.strokeStyle = this.tones[TONES - 1];
      ctx.lineWidth = 1.1 * fine;
      ctx.globalAlpha = 0.9 * lift;
      this.trace(ctx, p, q);
      ctx.stroke();
    }
    ctx.globalAlpha = lift;
  }

  private flag(ctx: Ctx, paint: Paint, b: Boat): void {
    const x = this.at[16], y = this.at[17], tall = b.size * 0.42, dir = this.blow < 0 ? -1 : 1, long = b.size * 0.4;
    ctx.strokeStyle = paint.ink('--ft-twig');
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y - tall);
    ctx.stroke();
    ctx.fillStyle = paint.ink('--accent-color');
    ctx.beginPath();
    ctx.moveTo(x, y - tall);
    for (let i = 1; i <= 6; i++) ctx.lineTo(x + dir * (i / 6) * long, y - tall + (i / 6) * tall * 0.26 + Math.sin(this.clock * 8 - i * 0.9 + b.phase) * i * 0.24);
    for (let i = 5; i >= 0; i--) ctx.lineTo(x + dir * (i / 6) * long, y - tall * 0.42 - (i / 6) * tall * 0.26 + Math.sin(this.clock * 8 - i * 0.9 + b.phase) * i * 0.24);
    ctx.closePath();
    ctx.fill();
  }

  private ladybird(ctx: Ctx, paint: Paint, b: Boat, lift: number): void {
    const { at } = this, x = at[0] * 0.56 + at[4] * 0.44, y = at[1] * 0.56 + at[5] * 0.44;
    const k = b.size / 33, breath = 1 + 0.05 * Math.sin(this.clock * 1.7), face = Math.cos(b.yaw) < 0 ? -1 : 1, coal = paint.ink('--ft-coal'), pale = this.tones[TONES - 1];
    ctx.save();
    ctx.translate(x, y + 0.4);
    ctx.rotate(Math.atan2(at[1] - at[5], at[0] - at[4]) + (face < 0 ? Math.PI : 0));
    ctx.scale(face * k, k);
    ctx.fillStyle = ctx.strokeStyle = coal;
    ctx.beginPath();
    ctx.ellipse(4.3, -1.7, 2.3, 1.9, 0.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-leaf-red');
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.9, 4.8 * breath, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = coal;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(3.7, -3 * breath);
    ctx.quadraticCurveTo(-0.6, -3.4 * breath, -4.8, -0.5);
    for (const [px, py, r] of [[1.5, -1.5, 0.85], [-1.7, -1.1, 0.8], [0.4, -4.05, 0.6]]) { ctx.moveTo(px + r, py * breath); ctx.arc(px, py * breath, r, 0, TAU); }
    ctx.stroke();
    ctx.fill();
    ctx.strokeStyle = pale;
    ctx.lineWidth = 0.55;
    ctx.globalAlpha = 0.9 * lift;
    ctx.beginPath();
    ctx.arc(4.9, -2, 0.75, 0.2, 2.6);
    ctx.stroke();
    ctx.globalAlpha = 0.5 * lift;
    ctx.beginPath();
    ctx.ellipse(-0.4, 0, 3.7, 3.7 * breath, 0, -2.3, -1.75);
    ctx.stroke();
    ctx.scale(face, 1);
    ctx.strokeStyle = paint.rain;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 2; i++) {
      const t = (this.clock * 0.3 + i * 0.5) % 1, s = 0.9 + t * 1.2, zx = face * (6 + t * 5) + Math.sin(t * 7 + i) * 0.8, zy = -6 - t * 11;
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8 * lift;
      ctx.beginPath();
      ctx.moveTo(zx - s, zy - s);
      ctx.lineTo(zx + s, zy - s);
      ctx.lineTo(zx - s, zy + s);
      ctx.lineTo(zx + s, zy + s);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = lift;
  }

  private mirror(ctx: Ctx, paint: Paint, b: Boat, pool: Pool, lift: number): void {
    const { height } = this.stage, deep = Math.min(height - b.y, b.size * 0.8);
    if (deep < 3) return;
    this.project(b);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x - b.size * 1.3, b.y + 1, b.size * 2.6, deep);
    ctx.clip();
    ctx.translate(b.x, b.y + 2);
    ctx.transform(1, 0, Math.sin(this.clock * 1.3 + b.phase) * 0.12 - b.tilt * 0.5, -0.55, 0, 0);
    ctx.rotate(b.tilt);
    const fade = ctx.createLinearGradient(0, 0, 0, -b.size * 1.05), tone = this.tones[TONES - 2];
    fade.addColorStop(0, tone);
    fade.addColorStop(1, tone.replace(')', ' / 0)'));
    ctx.fillStyle = fade;
    ctx.globalAlpha = 0.24 * lift;
    this.trace(ctx, 0, 2, 1, 5, 4);
    ctx.closePath();
    ctx.fill();
    this.trace(ctx, 8, 9, 11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = paint.rain;
    const way = Math.sign(b.vx) || 1, fast = Math.min(1, Math.abs(b.vx) / 30);
    for (let i = 0; i < 4; i++) {
      const from = b.x - way * (b.size * 0.62 + i * b.size * 0.36), long = b.size * (0.34 - i * 0.05), y = 2.6 + i * 1.5;
      ctx.globalAlpha = (0.5 - i * 0.11) * fast * lift;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(from, pool.at(from) + y);
      ctx.quadraticCurveTo(from - way * long * 0.5, pool.at(from - way * long * 0.5) + y + 1.4, from - way * long, pool.at(from - way * long) + y + 0.4);
      ctx.stroke();
    }
  }
}
