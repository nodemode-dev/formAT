import { Bough } from './bough';
import { Koi } from './koi';
import { Breeze, fly, Heap, Sheet, veil, type Draw, type Feel, type Scrap } from './litter';
import { Pool } from './pool';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';

interface Ring { x: number; near: number; size: number; life: number }

const MID = '--ft-petal', DEEP = '--ft-petal-deep', PALE = '--ft-petal-pale', EDGE = '--ft-petal-edge', HEART = '--ft-petal-heart', POLLEN = '--ft-petal-pollen', SHADE = '--ft-petal-shade', POND = '--ft-pond', POND_DEEP = '--ft-pond-deep', POND_LINE = '--ft-pond-line';

const LONG = 20;
const WHOLE = 30;
const SMALL = 0.66;
const LANDS = 0.4;
const FLOWER = 5;
const MAX_RINGS = 36;
const MAX_LOOSE = 120;
const FEEL: Feel = { fall: 46, sway: 52, drag: 2.6, whirl: 1.5 };

const shape = (c: Ctx, wide: number, notch: number, skew: number): void => {
  c.beginPath();
  c.moveTo(0, 0.43);
  c.bezierCurveTo(-0.07, 0.36, -wide * 1.12, 0.12, -wide, -0.14);
  c.bezierCurveTo(-wide * 0.92, -0.34, -0.17, -0.47, -0.075 + skew, -0.43);
  c.quadraticCurveTo(-0.02 + skew, -0.41, skew, -0.43 + notch);
  c.quadraticCurveTo(0.03 + skew, -0.4, 0.09 + skew, -0.42);
  c.bezierCurveTo(0.2, -0.45, wide * 0.94, -0.32, wide, -0.12);
  c.bezierCurveTo(wide * 1.1, 0.14, 0.07, 0.36, 0, 0.43);
  c.closePath();
};

const petal = (main: string, blush: number, wide: number, notch: number): Draw => (c, under, ink, rnd) => {
  const skew = (rnd() - 0.5) * 0.05;
  shape(c, wide, notch, skew);
  c.fillStyle = ink(main);
  c.fill();
  c.save();
  c.clip();
  const root = c.createRadialGradient(0, 0.46, 0.02, 0, 0.36, 0.62);
  root.addColorStop(0, veil(ink(DEEP), under ? 0.5 : 0.95));
  root.addColorStop(0.45, veil(ink(DEEP), blush));
  root.addColorStop(1, veil(ink(DEEP), 0));
  c.fillStyle = root;
  c.fillRect(-0.5, -0.5, 1, 1);
  const rim = c.createLinearGradient(0, -0.46, 0, 0.1);
  rim.addColorStop(0, veil(ink(PALE), under ? 0.3 : 0.62));
  rim.addColorStop(1, veil(ink(PALE), 0));
  c.fillStyle = rim;
  c.fillRect(-0.5, -0.5, 1, 1);
  c.strokeStyle = veil(ink(DEEP), 0.34);
  c.lineWidth = 0.014;
  c.lineCap = 'round';
  c.beginPath();
  for (const lean of [-0.72, -0.4, -0.14, 0.16, 0.42, 0.74]) {
    c.moveTo(lean * 0.05, 0.36);
    c.quadraticCurveTo(lean * wide * 0.95, 0.1, lean * wide * 0.9, -0.24 + Math.abs(lean) * 0.1);
  }
  c.stroke();
  c.restore();
  shape(c, wide, notch, skew);
  c.strokeStyle = ink(EDGE);
  c.lineWidth = 0.035;
  c.lineJoin = 'round';
  c.stroke();
};

const flower = (main: string, blush: number): Draw => (c, under, ink, rnd) => {
  const turn = rnd() * TAU;
  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate(turn + (i / 5) * TAU + (rnd() - 0.5) * 0.12);
    c.translate(0, -0.25);
    c.scale(0.56, 0.52 + rnd() * 0.04);
    petal(main, blush, 0.4, 0.09)(c, under, ink, rnd);
    c.restore();
  }
  if (under) {
    c.fillStyle = ink(HEART);
    for (let i = 0; i < 5; i++) {
      const a = turn + (i / 5) * TAU + Math.PI / 5 - Math.PI / 2;
      c.beginPath();
      c.ellipse(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.085, 0.034, a, 0, TAU);
      c.fill();
    }
    return;
  }
  const heart = c.createRadialGradient(0, 0, 0.01, 0, 0, 0.15);
  heart.addColorStop(0, veil(ink(HEART), 0.95));
  heart.addColorStop(0.5, veil(ink(HEART), 0.55));
  heart.addColorStop(1, veil(ink(HEART), 0));
  c.fillStyle = heart;
  c.beginPath();
  c.arc(0, 0, 0.15, 0, TAU);
  c.fill();
  c.lineWidth = 0.012;
  c.strokeStyle = veil(ink(HEART), 0.75);
  const tips: Array<[number, number]> = [];
  c.beginPath();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + rnd() * 0.3, d = 0.12 + rnd() * 0.1;
    tips.push([Math.cos(a) * d, Math.sin(a) * d]);
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.stroke();
  c.fillStyle = ink(POLLEN);
  c.beginPath();
  for (const [x, y] of tips) { c.moveTo(x + 0.019, y); c.arc(x, y, 0.019, 0, TAU); }
  c.fill();
};

const ROWS: ReadonlyArray<Draw> = [petal(MID, 0.3, 0.34, 0.1), petal(PALE, 0.22, 0.37, 0.08), petal(DEEP, 0.4, 0.31, 0.11), petal(MID, 0.42, 0.3, 0.13), petal(PALE, 0.4, 0.33, 0.1), flower(MID, 0.3), flower(PALE, 0.26)];

export class Blossom extends Basic {
  private readonly roof = new Heap(true);
  private readonly breeze = new Breeze(0.55);
  private readonly pool = new Pool();
  private readonly koi = new Koi();
  private readonly under = (x: number, near: number): number => this.line(x, near);
  private readonly sheet = new Sheet(ROWS, [MID, DEEP, PALE, EDGE, HEART, POLLEN, SHADE], SHADE, PALE, 0.9, 0.24);
  private readonly bough = new Bough([FLOWER, FLOWER + 1, FLOWER]);
  private readonly glints = Array.from({ length: 15 }, (_, i) => ({ at: (i * 0.618 + 0.1) % 1, near: ((i * 0.382) % 1) ** 1.2, long: 26 + 60 * Math.random(), phase: Math.random() * TAU }));
  private sky: Scrap[] = [];
  private raft: Scrap[] = [];
  private rings: Ring[] = [];
  private want = 0;
  private hold = 0;
  private due = 0;
  private wind = 0;
  private clear = 0;
  private lane = Math.random();
  private turn = 0;
  private trod = 0;
  private wasEmpty = true;
  private water: { from: Paint; to: Paint } | null = null;

  private readonly launch = (s: Scrap): void => {
    s.old = s.loose = false;
    s.fade = 1;
    s.near = Math.max(s.near, LANDS + 0.05);
    this.sky.push(s);
  };

  private get grade(): number { return this.stage.empty ? 1 : SMALL; }

  protected settle(first: boolean): void {
    const { width, height, roof, empty, chip } = this.stage, { count, build, deep } = this.force, moved = !first && empty !== this.wasEmpty, was = this.pool.surface;
    this.want = Math.round(clamp((width * height) / 14500, 14, 96) * (empty ? 1 : 0.66) * (0.3 + 0.7 * count) * this.share);
    this.hold = Math.round(clamp(width / 9.5, 20, 170) * (empty ? 1 : 0.6) * (0.55 + 0.45 * Math.sqrt(build)) * this.share);
    if (moved) for (const s of [...this.sky, ...this.raft, ...this.roof.items]) s.size *= empty ? 1 / SMALL : SMALL;
    const room = height - roof.bottom;
    this.pool.place(width, height, empty ? clamp(room - 26, 3, Math.min(74, height * 0.095) * deep) : clamp(room - 5, 3, 24));
    if (first) this.pool.level = this.pool.deepest * 0.5;
    if (!empty) this.pool.level = Math.min(this.pool.level, this.pool.deepest);
    this.roof.dip = 2;
    this.roof.thick = 0.1;
    this.roof.laid = 0.42;
    const wide = roof.right - roof.left, high = Math.min(empty ? (chip ? 7 : 12) : 6, Math.max(0, roof.top - 40));
    this.roof.place(roof.left + 2, wide - 4, roof.top, Math.round(clamp((wide / 704) * (empty ? 74 : 46) * Math.sqrt(build), 6, 150) * this.share), (at) => high * (0.3 + 0.7 * this.roof.lump(at)));
    if (moved) { this.roof.spill(this.launch); for (const s of this.raft) s.y += this.pool.surface - was; }
    this.wasEmpty = empty;
    this.koi.place(this.stage, this.pool.deepest);
    this.bough.place(width, height, empty, false);
    if (first) {
      this.scatter(0.3);
      while (this.sky.length < this.want) this.sky.push(this.fresh(Math.random() * (height + 160) - 160));
    }
  }

  private make(x: number, y: number): Scrap {
    const die = Math.random(), row = die < 0.33 ? 0 : die < 0.53 ? 1 : die < 0.67 ? 2 : die < 0.84 ? 3 : die < 0.955 ? 4 : die < 0.98 ? 5 : 6, whole = row >= FLOWER, near = Math.random();
    return {
      x, y, vx: 0, vy: 20, row, near,
      size: (whole ? WHOLE : LONG * (0.86 + Math.random() * 0.28)) * (0.6 + 0.4 * near) * this.grade,
      spin: Math.random() * TAU, tilt: Math.random() * TAU, bank: (Math.random() - 0.5) * 1.2, dspin: 0, dtilt: 0, dbank: 0,
      fold: whole ? 0.3 : 0.34 + Math.random() * 0.36, phase: Math.random() * TAU, pace: whole ? 1.1 : 1.35 + Math.random() * 1.1,
      manner: whole ? 2 : Math.random() < 0.62 ? 0 : 1,
      lay: 0.7 + Math.random() * 0.5, lean: Math.random() - 0.5, rest: 0, cover: 0, lit: 1, fade: 1, old: false, loose: false,
    };
  }

  private fresh(y: number): Scrap {
    this.lane = (this.lane + 0.618 + Math.random() * 0.14) % 1;
    return this.make(this.lane * (this.stage.width + 80) - 40, y);
  }

  private line(x: number, near: number): number {
    return this.pool.surface + (this.pool.at(x) - this.pool.surface) * (1 - 0.4 * near) + near * Math.sqrt(near) * Math.max(0, this.pool.level - 7);
  }

  private scatter(share: number): void {
    const { width } = this.stage;
    for (let k = 0; this.raft.length < this.hold * share; k++) {
      const x = ((k * 0.382 + this.lane) % 1) * width, near = Math.random(), n = 3 + Math.random() * 9;
      for (let i = 0; i < n; i++) {
        const s = this.make(clamp(x + (Math.random() + Math.random() - 1) * 46, 4, width - 4), 0);
        s.near = clamp(near + (Math.random() - 0.5) * 0.34, 0.02, 1);
        this.board(s);
        s.y = this.line(s.x, s.near);
        s.tilt = s.lay;
        s.bank = 0;
      }
    }
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    const { width, height, roof } = this.stage;
    this.pool.fill();
    this.bough.place(width, height, this.stage.empty, true);
    this.roof.fill((x) => this.make(x, 0), 0.9);
    this.rings = [];
    this.scatter(0.85);
    for (const s of this.raft) { s.y = this.line(s.x, s.near); s.tilt = s.lay; s.bank = 0; }
    this.sky.length = Math.min(this.sky.length, this.want);
    while (this.sky.length < this.want) this.sky.push(this.fresh(Math.random() * height));
    for (const s of this.sky) if (s.y < 0 || s.y > this.pool.surface - 20 || (s.y > roof.top - 50 && s.y < roof.bottom)) s.y = Math.random() * Math.max(20, Math.min(height, roof.top) - 70);
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt);
    const { width } = this.stage, { wind, build } = this.force, pool = this.pool;
    this.wind += (air.wind - this.wind) * Math.min(1, dt * 1.2);
    this.clear += (air.clear - this.clear) * Math.min(1, dt * 1.2);
    this.breeze.step(dt, width, this.clock, pointer, 13 * wind ** 1.4 + 190 * this.wind + (this.going ? 260 : 0), clamp(this.wind + (wind - 1) * 0.3, 0, 2));
    this.breeze.full = this.sky.length > this.want + MAX_LOOSE;
    this.bough.step(dt, this.clock, this.breeze, (x, y) => { if (!this.breeze.full && !this.going) this.sky.push(this.make(x, y)); });
    this.roof.brush(this.breeze, pointer, 34, 130, this.launch);
    this.roof.blow(dt, this.breeze, 0.8 + this.wind * 2 + (this.going ? 6 : 0), this.launch);
    this.roof.step(dt, this.launch);
    if (this.going) pool.drain(dt, 3);
    else pool.rise(dt, pool.level > pool.deepest + 1 ? 5 : 0.3 * Math.sqrt(build));
    this.wade(dt, pointer);
    pool.step(dt);
    this.koi.step(dt, pointer, pool.surface);
    this.fall(dt, pointer);
    this.float(dt, pointer);
    for (const r of this.rings) r.life -= dt / 1.5;
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  private wade(dt: number, pointer: Pointer): void {
    const { pool, breeze } = this, { trail } = breeze, n = trail.length;
    if (n < 2 || trail[n - 1].y < pool.surface - 16 || this.going) return;
    const from = trail[0], to = trail[n - 1], dx = to.x - from.x, way = Math.sign(dx), speed = Math.min(1500, Math.abs(pointer.vx)), turns = clamp(Math.ceil(Math.abs(dx) / 24), 1, 10), push = (speed * dt * 4.8 * Math.min(1, pool.level / 40)) / turns;
    if (way) for (let i = 1; i <= turns; i++) {
      const x = from.x + (dx * i) / turns;
      pool.heave(x + way * 30, 26, -push);
      pool.heave(x - way * 34, 30, push * 0.8);
    }
    this.trod += Math.abs(dx) + Math.abs(to.y - from.y);
    if (this.trod < 110) return;
    this.trod = Math.random() * 60;
    this.ring(to.x, clamp((to.y - pool.surface) / Math.max(20, pool.level), 0.05, 0.95), 22 + Math.random() * 26);
  }

  private ring(x: number, near: number, size: number): void {
    if (this.rings.length < MAX_RINGS) this.rings.push({ x, near, size, life: 1 });
  }

  private fall(dt: number, pointer: Pointer): void {
    const { width, roof } = this.stage, sky = this.sky, pace = 0.7 + 0.3 * this.force.speed, feel = { ...FEEL, fall: FEEL.fall * pace * (0.75 + 0.25 * this.grade), sway: FEEL.sway * (0.6 + 0.4 * this.grade) };
    let kept = 0;
    for (const s of sky) {
      const was = s.y;
      fly(s, dt, feel, this.breeze.at(s.x));
      this.breeze.carry(s, dt, pointer);
      if (s.x < -40) s.x += width + 80;
      else if (s.x > width + 40) s.x -= width + 80;
      if (!this.going && s.vy > 0) {
        if (s.near > LANDS && s.x > roof.left && s.x < roof.right) {
          const top = this.roof.top(s.x) - 1;
          if (was <= top + 7 && s.y >= top && s.y < roof.top + 16) { this.roof.add(s); continue; }
        }
        if (s.y >= this.line(s.x, s.near)) {
          this.ring(s.x, s.near, s.row >= FLOWER ? 26 : 17);
          this.pool.poke(s.x, s.row >= FLOWER ? 34 : 15);
          this.board(s);
          continue;
        }
      }
      if (s.y > this.stage.height + 30) continue;
      sky[kept++] = s;
    }
    sky.length = kept;
    if (this.going) return;
    const goal = this.want * (1 - 0.9 * this.clear) * (1 + 0.6 * this.wind);
    this.due += dt * (this.want / 7) * (1 + this.wind) * (sky.length < goal ? 1 : 0);
    while (this.due >= 1) { this.due--; if (sky.length < goal) sky.push(this.fresh(-14 - Math.random() * 40)); }
  }

  private board(s: Scrap): void {
    const face = Math.cos(s.tilt) < 0 && s.row < FLOWER ? Math.PI : 0;
    s.lay = face + 1 + 0.14 * Math.random() + 0.2 * (1 - s.near);
    s.tilt += Math.round((s.lay - s.tilt) / TAU) * TAU;
    s.fold = Math.max(0.3, s.fold);
    s.vx = clamp(s.vx * 0.4, -40, 40);
    s.vy = 0;
    s.old = false;
    s.fade = 1;
    s.cover = 34 + Math.random() * 40;
    s.rest = this.pool.at(s.x);
    let i = this.raft.length;
    while (i > 0 && this.raft[i - 1].near > s.near) i--;
    this.raft.splice(i, 0, s);
    if (this.raft.length > this.hold) {
      let pick = this.raft[0];
      for (const o of this.raft) if (!o.old && (pick.old || o.cover < pick.cover)) pick = o;
      pick.old = true;
    }
  }

  private float(dt: number, pointer: Pointer): void {
    const { width } = this.stage, { pool, raft } = this, deep = Math.max(10, pool.level - 7);
    this.turn ^= 1;
    if (this.turn) this.gather(dt * 2);
    let kept = 0;
    for (const s of raft) {
      const y = pool.at(s.x), rise = clamp((y - s.rest) / dt, -260, 260), slope = clamp(pool.slope(s.x, 8), -1, 1);
      s.rest = y;
      s.vx += clamp(-slope * rise * 24, -1100, 1100) * dt - slope * 60 * dt;
      s.vx += (this.breeze.at(s.x) * 0.045 + 5 * Math.sin(this.clock * 0.11 + s.near * 2.4 + s.x / 260) - s.vx) * Math.min(1, dt * 0.85);
      if (pointer.inside && this.breeze.live) {
        const dx = s.x - pointer.x, dy = (this.line(s.x, s.near) - pointer.y) * 1.8, d2 = dx * dx + dy * dy;
        if (d2 < 5200 && pointer.y > pool.surface - 20) { const k = (1 - Math.sqrt(d2 / 5200)) * Math.min(1, dt * 7); s.vx += (clamp(pointer.vx, -900, 900) * 0.42 - s.vx) * k; s.vy += (Math.sign(dy || 1) * 0.5) * k; s.dspin += (dy < 0 ? 1 : -1) * k * 2; }
      }
      s.vy += (0.016 * Math.sin(this.clock * 0.17 + s.x / 90) - s.vy) * Math.min(1, dt * 1.1);
      s.x += s.vx * dt;
      s.near += s.vy * dt;
      s.vy += (Math.max(0, 0.16 - s.near) - Math.max(0, s.near - 0.86)) * 0.5 * dt;
      s.near = clamp(s.near, 0.02, 1);
      if (s.x < -30) s.x += width + 60;
      else if (s.x > width + 30) s.x -= width + 60;
      s.spin += (s.dspin + s.vx * 0.006) * dt;
      s.dspin *= Math.exp(-dt * 1.4);
      const calm = Math.min(1, dt * 6);
      s.tilt += (s.lay + 0.05 * Math.sin(this.clock * 1.3 + s.phase) - s.tilt) * calm;
      s.bank += (Math.atan(slope) * (1 - 0.4 * s.near) - s.bank) * Math.min(1, dt * 9);
      const line = this.line(s.x, s.near);
      s.y += (line - s.y) * Math.min(1, dt * 16);
      s.cover -= dt;
      if (s.cover <= 0) s.old = true;
      if (s.old) s.fade -= dt / 3;
      if (s.fade <= 0 || (this.going && deep <= 10)) continue;
      raft[kept++] = s;
    }
    raft.length = kept;
    for (let i = 1; i < kept; i++) if (raft[i - 1].near > raft[i].near) { const s = raft[i]; raft[i] = raft[i - 1]; raft[i - 1] = s; }
  }

  private gather(dt: number): void {
    const raft = this.raft, deep = Math.max(10, this.pool.level - 7) * 2.4;
    for (let i = 0; i < raft.length; i++) {
      const a = raft[i];
      for (let k = i + 1; k < raft.length; k++) {
        const b = raft[k], dx = b.x - a.x;
        if (dx > 62 || dx < -62) continue;
        const dz = (b.near - a.near) * deep;
        if (dz > 62) break;
        const d = Math.hypot(dx, dz) + 0.01, rest = (a.size + b.size) * 0.44, pull = d < rest ? (d - rest) * 8 : (1 - d / 62) * 15, q = (pull * dt) / d;
        a.vx += dx * q;
        b.vx -= dx * q;
        a.vy += (dz * q) / deep;
        b.vy -= (dz * q) / deep;
        const even = (b.vx - a.vx) * Math.min(0.5, dt * 1.2) * (1 - d / 62);
        a.vx += even;
        b.vx -= even;
      }
    }
  }

  frontDue(): boolean { return true; }

  private tint(paint: Paint): Paint {
    if (this.water?.from !== paint) this.water = { from: paint, to: { ...paint, water: paint.ink(POND), deep: paint.ink(POND_DEEP), rain: paint.ink(POND_LINE) } };
    return this.water.to;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    this.sheet.ready(ctx, paint, (this.stage.empty ? 1 : SMALL) * WHOLE);
    const calm = (this.stage.empty ? 1 : 0.62) * this.lift * (1 - 0.5 * this.clear);
    this.bough.paint(ctx, paint, this.sheet, this.lift);
    for (const s of this.sky) if (s.y > -20) this.sheet.draw(ctx, s, (0.7 + 0.3 * s.near) * calm, 0.86 + 0.14 * s.near);
    this.sheet.done(ctx);
  }

  private shimmer(ctx: Ctx, water: Paint): void {
    const { width } = this.stage, wide = width + 200;
    ctx.fillStyle = ctx.strokeStyle = water.rain;
    if (this.pool.level < 16) return;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    for (let row = 0; row < 4; row++) {
      const near = 0.24 + row * 0.23;
      for (let x = (row % 2) * 13 - 8; x < width; x += 26) {
        const slope = this.pool.slope(x + 13, 12);
        if (slope < 0.07) continue;
        ctx.globalAlpha = Math.min(0.3, slope * 0.8) * this.lift;
        ctx.beginPath();
        ctx.moveTo(x, this.line(x, near));
        ctx.quadraticCurveTo(x + 13, this.line(x + 13, near), x + 26, this.line(x + 26, near));
        ctx.stroke();
      }
    }
    for (const g of this.glints) {
      const beat = 0.5 + 0.5 * Math.sin(this.clock * 0.5 + g.phase), x = ((g.at * wide + this.clock * (3 + 4 * g.near)) % wide) - 100, y = this.line(x, 0.08 + 0.92 * g.near), long = g.long * (0.55 + 0.6 * g.near) * (0.7 + 0.3 * beat);
      ctx.globalAlpha = 0.2 * beat * this.lift;
      ctx.beginPath();
      ctx.ellipse(x, y, long, 0.8 + 0.7 * g.near, Math.atan(this.pool.slope(x, 20)) * 0.6, 0, TAU);
      ctx.fill();
    }
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    this.sheet.ready(ctx, paint, (this.stage.empty ? 1 : SMALL) * WHOLE);
    const water = this.tint(paint);
    this.pool.paint(ctx, water, this.lift);
    this.koi.paint(ctx, paint, this.under, this.lift * clamp(this.pool.level / 30, 0, 1));
    this.shimmer(ctx, water);
    ctx.lineWidth = 0.9;
    for (const r of this.rings) {
      const grow = 1 - r.life, y = this.line(r.x, r.near), wide = r.size * (0.25 + 0.95 * Math.sqrt(grow)) * (0.7 + 0.4 * r.near);
      ctx.globalAlpha = 0.62 * r.life * this.lift;
      ctx.beginPath();
      ctx.ellipse(r.x, y, wide, wide * 0.27, 0, 0, TAU);
      if (wide > 9) { ctx.moveTo(r.x + wide * 0.55, y); ctx.ellipse(r.x, y, wide * 0.55, wide * 0.15, 0, 0, TAU); }
      ctx.stroke();
    }
    for (const s of this.raft) this.sheet.draw(ctx, s, this.lift, 0.8 + 0.2 * s.near);
    this.sheet.done(ctx);
    this.roof.paint(ctx, this.sheet, Math.min(1, this.lift * 1.4));
  }
}
