import { beadArt, lattice, Pane, sample } from './pane';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb } from './tint';

interface Bead { x: number; y: number; r: number; want: number; v: number; seed: number; heavy: number; run: boolean; life: number; trail: number; crumb: boolean }
interface Bank { x: number; y: number; wide: number; pace: number; seed: number; tone: number; art: number }

const FINGER = 10.5;
const NOISE = 128;
const MAX_BEADS = 110;
const SIZES = [2, 3.4, 5.4];
const LIFTED = 3300;

let veil: Float32Array | null = null;

const smooth = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };

export class Fog extends Basic {
  private readonly pane = new Pane();
  private readonly noise = veil ??= lattice(NOISE, 4);
  private beads: Bead[] = [];
  private banks: Bank[] = [];
  private paint: Paint | null = null;
  private art: HTMLCanvasElement[] = [];
  private clouds: HTMLCanvasElement[] = [];
  private quiet: { l: number; r: number; t: number; b: number; open: number } | null = null;
  private grown = 0;
  private thinned = 0;
  private drift = Math.random() * 10;
  private moved = 1;
  private dirty = true;
  private aged = 0;
  private drip = 5;
  private mid: { x: number; y: number } | null = null;
  private tip: { x: number; y: number } | null = null;
  private quick = 0;
  private press = 1;
  private dew = 0;
  private due = 30;
  private load = 0;
  private low = { x: 0, y: 0 };
  private posed = false;
  private next = false;

  protected settle(first: boolean): void {
    const { width, height } = this.stage;
    if (this.pane.size(width, height, this.share < 1)) { this.beads = []; this.mid = this.tip = null; this.moved = 1; this.grown = Math.min(this.grown, 0.8); }
    this.pane.hold = 21 * this.force.build ** -0.22;
    this.pane.creep = 12 * this.force.build ** -0.3;
    this.moved = Math.max(this.moved, 0.5);
    if (first) this.pane.ease(() => 0, 1);
    const want = Math.round(clamp(width / 260, 3, 7) * (this.share < 1 ? 0.6 : 1));
    while (this.banks.length > want) this.banks.pop();
    while (this.banks.length < want) this.banks.push({ x: Math.random() * width, y: Math.random() * height, wide: 460 + Math.random() * 460, pace: 0.5 + Math.random(), seed: Math.random() * TAU, tone: 0.5 + Math.random() * 0.5, art: this.banks.length % 3 });
    this.dirty = true;
  }

  private hush(k: number): void {
    const { height, roof, empty } = this.stage;
    const goal = empty
      ? { l: roof.left - 26, r: roof.right + 26, t: roof.top - 130, b: roof.bottom + 30, open: 0 }
      : { l: roof.left - 8, r: roof.right + 8, t: -400, b: height + 400, open: 1 };
    const q = this.quiet ??= { ...goal };
    for (const side of ['l', 'r', 't', 'b', 'open'] as const) {
      const by = goal[side] - q[side];
      if (Math.abs(by) > (side === 'open' ? 0.01 : 2)) this.moved = Math.max(this.moved, 0.02);
      q[side] += by * k;
    }
  }

  private reach(): (x: number, y: number, column: number, line: number) => number {
    const { width, height } = this.stage, { wide, tall, pitch } = this.pane.grid, deep = this.force.deep;
    if (!this.quiet) this.hush(1);
    const q = this.quiet as NonNullable<Fog['quiet']>;
    const size = clamp(Math.min(width, height), 420, 900), far = size * 0.2 * deep ** 1.7 * (0.3 + 0.7 * smooth(this.grown)) * (1 - 0.55 * this.thinned) * (1 - 0.18 * q.open);
    const ex = Float32Array.from({ length: wide }, (_, i) => Math.exp(-(i * pitch) / far) + Math.exp(-Math.max(0, width - i * pitch) / far));
    const ey = Float32Array.from({ length: tall }, (_, j) => Math.exp(-(j * pitch) / (far * 0.85)) + Math.exp(-Math.max(0, height - j * pitch) / (far * 0.95)));
    const { noise, drift } = this, { open } = q, side = clamp(Math.min(q.l, width - q.r), 24, 420), blend = (shut: number, chat: number): number => shut + (chat - shut) * open;
    const soft = blend(150 - 25 * deep, side * 0.85), wave = blend(128 - 24 * deep, side * 0.52), foot = blend(60, side * 0.42), lift = side * 0.34 * open, round = 150 * (1 - open), from = 0.16, span = blend(0.86, 1.12), full = (1 - 0.35 * this.thinned) * (0.4 + 0.6 * this.grown) * (0.53 + 0.36 * deep) * blend(1, 0.86);
    return (x, y, i, j) => {
      const near = ex[i] + ey[j];
      if (near < 0.04) return 0;
      const ox = Math.max(0, q.l + round - x, x - q.r + round), oy = Math.max(0, q.t + round - y, y - q.b + round), past = Math.hypot(ox, oy) - round;
      if (past <= 0) return 0;
      const n = sample(noise, NOISE, (x * 0.82 + y * 0.57) / 980 + drift * 0.009, (y * 0.82 - x * 0.57) / 980 - drift * 0.005) * 0.5
        + sample(noise, NOISE, (x * 0.35 - y * 0.94) / 420 - drift * 0.012, (x * 0.94 + y * 0.35) / 420 + drift * 0.009) * 0.22
        + sample(noise, NOISE, (x * 0.97 + y * 0.24) / 640 + drift * 0.012, (y * 0.97 - x * 0.24) / 290 + drift * 0.004) * 0.28;
      const lobe = clamp(0.5 + (n - 0.5) * 2.2, 0, 1);
      return smooth((near + (lobe - 0.5) * 0.5 - from) / span) * smooth((past + ey[j] * lift - (1 - lobe) * wave) / soft) * smooth(past / foot) * full * (0.52 + 0.4 * lobe + 0.14 * Math.min(1.5, near));
    };
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.grown = 1;
    this.thinned = 0;
    this.posed = true;
    this.quiet = null;
    this.beads = [];
    this.moved = 1;
  }

  private pose(): void {
    const { width, height, roof, empty } = this.stage, pane = this.pane, now = this.clock;
    pane.mend();
    pane.ease(this.reach(), 1);
    pane.pass(now, 1);
    const side = Math.min(52, (width - roof.right) * 0.24), cx = width - side * 1.9, cy = roof.bottom + (height - roof.bottom) * 0.42;
    if (!empty || side < 18) return;
    let last: { x: number; y: number } | null = null;
    for (let i = 0; i <= 60; i++) {
      const at = heart(i / 60), p = { x: cx + at.x * side, y: cy + at.y * side };
      if (last) pane.wipe(last.x, last.y, p.x, p.y, Math.min(FINGER, side * 0.24), now);
      last = p;
    }
    const foot = cy + side + 6;
    for (const [dx, run, r] of [[0, 1.5, 4], [-0.52, 0.5, 2.8], [0.6, 0.25, 2.4]]) {
      const x = cx + dx * side, from = foot - Math.abs(dx) * side * 1.05, to = Math.min(height - 24, from + run * side);
      for (let y = from; y < to; y += 6) pane.wipe(x + Math.sin(y / 13) * 1.6, y, x + Math.sin((y + 6) / 13) * 1.6, y + 6, r * 0.62, now);
      this.beads.push(this.bead(x + Math.sin(to / 13) * 1.6, to, r, false));
    }
  }

  private bead(x: number, y: number, want: number, crumb: boolean): Bead {
    return { x, y, r: this.posed || crumb ? want : 0.7, want, v: 0, seed: Math.random() * 100, heavy: 3.4 + Math.random() * 0.7, run: false, life: this.pane.hold * (0.8 + Math.random() * 0.4), trail: 8 + Math.random() * 14, crumb };
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.4, 1.25);
    this.posed = false;
    this.grown = clamp(this.grown + (this.going ? -dt * 0.7 : dt / 3.4), 0, 1);
    this.thinned += (air.clear - this.thinned) * Math.min(1, dt * 1.2);
    this.drift += dt * (1 + air.wind * 2.6) * (0.8 + 0.2 * this.force.wind);
    this.finger(dt, pointer);
    this.water(dt);
    this.sail(dt, air.wind);
    this.hush(Math.min(1, dt * 3.6));
    if (this.lift < 1) this.dirty = true;
    const calm = this.moved < 0.006;
    if (this.next) { this.next = false; this.moved = this.pane.ease(this.reach(), calm ? 0.6 : 0.42); }
    else if (this.pane.pass(this.clock, calm ? 1 / 44 : 1 / 9)) this.next = this.dirty = true;
    this.aged += dt;
    if (this.aged > 0.08) { this.aged = 0; if (this.pane.age(this.clock, 0.34)) this.dirty = true; }
  }

  private finger(dt: number, pointer: Pointer): void {
    const path = pointer.path;
    if (this.going) return;
    if (!pointer.inside) { this.lifted(); return; }
    if (!path.length) {
      this.quick *= Math.exp(-dt * 12);
      if (this.mid && this.tip && (this.mid.x !== this.tip.x || this.mid.y !== this.tip.y)) { this.rub(this.mid, this.tip); this.mid = { ...this.tip }; }
      return;
    }
    let long = 0, was = this.tip ?? path[0];
    for (const p of path) { long += Math.hypot(p.x - was.x, p.y - was.y); was = p; }
    const now = long / Math.max(dt, 0.008);
    this.quick += (now - this.quick) * (now < this.quick ? 0.85 : 0.6);
    const press = 1 - smooth((this.quick - 1900) / (LIFTED - 1900));
    if (press < this.press) this.press = press;
    for (const to of path) {
      if (!this.tip || !this.mid) { this.tip = { ...to }; this.mid = { ...to }; continue; }
      if (Math.hypot(to.x - this.tip.x, to.y - this.tip.y) < 1.2) continue;
      if (this.press < 0.3) this.mid = { ...this.tip };
      const held = this.press < 0.3 && press > 0.6 ? press : this.press, goal = held + (press - held) * 0.6;
      const end = { x: (this.tip.x + to.x) / 2, y: (this.tip.y + to.y) / 2 }, from = this.mid, c = this.tip;
      const n = clamp(Math.ceil((Math.hypot(c.x - from.x, c.y - from.y) + Math.hypot(end.x - c.x, end.y - c.y)) / 7), 1, 40);
      let a = from;
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t, b = { x: u * u * from.x + 2 * u * t * c.x + t * t * end.x, y: u * u * from.y + 2 * u * t * c.y + t * t * end.y };
        this.press = held + (goal - held) * t;
        this.rub(a, b);
        a = b;
      }
      this.mid = end;
      this.tip = { x: to.x, y: to.y };
    }
  }

  private lifted(): void {
    if (this.mid && this.tip) this.rub(this.mid, this.tip);
    if (this.load > 26) this.spill();
    this.mid = this.tip = null;
    this.quick = 0;
    this.press = 1;
  }

  private rub(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy), r = FINGER * this.press;
    if (r < 3 || long < 0.01) return;
    const mist = this.pane.at(b.x, b.y);
    if (mist < 0.02 && this.pane.at(a.x, a.y) < 0.02) { this.load = 0; return; }
    const fresh = this.pane.clearAt(b.x + (dx / long) * r * 0.8, b.y + (dy / long) * r * 0.8, this.clock) ? 0.12 : 1;
    this.pane.wipe(a.x, a.y, b.x, b.y, r, this.clock);
    this.dirty = true;
    const got = long * mist * fresh;
    this.dew += (got * Math.abs(dx)) / long;
    if (dy > 0) { this.load += (got * dy) / long; this.low = { x: b.x, y: b.y + r }; }
    else if (dy < -long * 0.25 && this.load > 26) this.spill();
    if (this.dew > this.due) {
      this.dew = 0;
      this.due = 12 + Math.random() * 30;
      this.drop(a.x + (Math.random() - 0.5) * 6, a.y + r + 0.4, 1.4 + Math.random() ** 1.5 * 3.4);
    }
    for (const w of this.beads) {
      if (Math.abs(w.x - b.x) > r + w.r || Math.abs(w.y - b.y) > r + w.r - 1.5) continue;
      this.load += w.r * w.r * 1.6;
      w.life = 0;
      w.r = 0;
    }
  }

  private spill(): void {
    this.drop(this.low.x, this.low.y + 0.6, clamp(2.9 + this.load / 44, 2.9, 5.2));
    this.load = 0;
  }

  private drop(x: number, y: number, want: number, crumb = false): void {
    if (this.beads.length >= MAX_BEADS) {
      const at = this.beads.findIndex((b) => b.crumb || !b.run);
      if (at < 0) return;
      this.beads.splice(at, 1);
    }
    this.beads.push(this.bead(x, y, want, crumb));
  }

  private water(dt: number): void {
    const { width, height, roof } = this.stage, pane = this.pane, now = this.clock;
    this.drip -= dt * this.force.deep;
    if (this.drip < 0 && !this.going) {
      this.drip = 7 + Math.random() * 11;
      const side = Math.max(30, Math.min(roof.left, width - roof.right) * 0.8), x = Math.random() < 0.5 ? Math.random() * side : width - Math.random() * side, y = height * (0.05 + Math.random() * 0.5);
      if (pane.at(x, y) > 0.5) this.drop(x, y, 3.9 + Math.random() * 0.8);
    }
    for (const b of this.beads) {
      if (!b.run) {
        if (b.r < b.want) { b.r = Math.min(b.want, b.r + dt * (0.35 + b.want * 0.3)); this.dirty = true; }
        b.life -= dt * (pane.at(b.x, b.y) < 0.05 ? 9 : 1);
        if (b.life < 2.5) this.dirty = true;
        if (b.crumb || b.life <= 0) continue;
        for (const o of this.beads) {
          if (o === b || o.life <= 0 || (o.crumb && b.want < 2) || Math.abs(o.x - b.x) > b.r + o.r || Math.abs(o.y - b.y) > b.r + o.r || o.r > b.r) continue;
          b.want = Math.min(5.2, Math.cbrt(b.want ** 3 + o.r ** 3));
          b.x += (o.x - b.x) * 0.25;
          o.life = 0;
          o.r = 0;
        }
        if (b.r >= b.heavy) { b.run = true; b.v = 4; }
        continue;
      }
      this.dirty = true;
      const mist = pane.at(b.x, b.y), t = now * 0.8 + b.seed, slip = Math.sin(t * 1.9) + Math.sin(t * 3.1 + 1.3) + Math.sin(t * 0.7 + 4);
      b.v += ((slip < -1.3 ? 3 : (9 + 13 * (b.r - 1.6)) * (1 + 0.42 * slip)) - b.v) * Math.min(1, dt * 5);
      const long = b.v * dt, ox = b.x, oy = b.y;
      b.y += long;
      b.x += long * clamp((sample(this.noise, NOISE, b.y / 230, b.seed) - 0.5) * 1.6, -0.5, 0.5);
      if (!pane.clearAt(b.x, b.y + b.r, now) && mist > 0.02) {
        b.r = Math.min(5, b.r + long * 0.004 * mist);
        pane.wipe(ox, oy, b.x, b.y, b.r * 0.74, now);
      }
      b.r -= long * 0.0062 + (mist < 0.08 ? dt * 3 : 0);
      b.trail -= long;
      if (b.trail < 0) {
        b.trail = 7 + Math.random() * 24;
        this.crumb(b);
      }
      for (const o of this.beads) {
        if (o === b || o.life <= 0 || Math.abs(o.x - b.x) > b.r + o.r * 0.8 || o.y < b.y || o.y - b.y > b.r + o.r) continue;
        b.r = Math.min(5.2, Math.cbrt(b.r ** 3 + o.r ** 3));
        o.life = 0;
        o.r = 0;
      }
      if (b.r < 1.7) { b.run = false; b.crumb = true; b.want = b.r; b.life = mist < 0.08 ? 0.4 : 9; }
      if (b.y > height + 8) b.life = 0;
    }
    const n = this.beads.length;
    this.beads = this.beads.filter((b) => b.run ? b.life > 0 : b.life > 0 && b.r > 0);
    if (this.beads.length !== n) this.dirty = true;
  }

  private crumb(b: Bead): void {
    if (this.beads.length > MAX_BEADS * 0.8) return;
    this.beads.push(this.bead(b.x + (Math.random() - 0.5) * b.r, b.y - b.r * 1.7, 0.6 + Math.random() * 0.75, true));
  }

  private sail(dt: number, wind: number): void {
    const { width } = this.stage, pace = (5 + 3 * Math.min(3, this.force.wind) + wind * 26) * dt;
    for (const b of this.banks) {
      b.x += pace * b.pace;
      if (b.x - b.wide * 0.5 > width) { b.x = -b.wide * 0.5; b.y = Math.random() * this.stage.height; }
    }
  }

  frontDue(): boolean { return this.dirty || !this.pane.ready; }

  private mix(ctx: Ctx, paint: Paint): void {
    this.paint = paint;
    const mist = paint.ink('--ft-mist'), drop = paint.ink('--ft-mist-drop'), wet = paint.ink('--ft-mist-wet');
    this.pane.dye({ mist: rgb(mist), drop: rgb(drop), dense: parseFloat(paint.ink('--ft-mist-dense')) || 0.6 });
    this.pane.pass(this.clock, 1);
    this.art = SIZES.map((r) => beadArt(wet, drop, paint.ink('--ft-mist-glint'), r * 3));
    this.clouds = [0, 1, 2].map((i) => this.cloud(mist, i));
  }

  private cloud(mist: string, seed: number): HTMLCanvasElement {
    const c = document.createElement('canvas'), w = 200, h = 96;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d') as Ctx, [r, gr, b] = rgb(mist), image = g.createImageData(w, h), d = image.data;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const dx = (x / w) * 2 - 1, dy = (y / h) * 2 - 1, n = sample(this.noise, NOISE, x / 260 + seed * 0.37, y / 170 + seed * 0.61);
        d[i] = r; d[i + 1] = gr; d[i + 2] = b;
        d[i + 3] = 255 * smooth((1 - Math.hypot(dx, dy) - (1 - n) * 0.42) * 1.35) * (0.45 + 0.55 * n) + Math.random();
      }
    }
    g.putImageData(image, 0, 0);
    return c;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) { this.mix(ctx, paint); this.dirty = true; }
    const haze = (parseFloat(paint.ink('--ft-mist-bank')) || 0.1) * this.lift * (this.stage.empty ? 1 : 0.6) * (0.55 + 0.45 * this.force.deep) * (1 - 0.6 * this.thinned);
    for (const b of this.banks) {
      const high = b.wide * 0.5, breath = 0.8 + 0.2 * Math.sin(this.clock * 0.11 + b.seed);
      ctx.globalAlpha = haze * b.tone * breath;
      ctx.drawImage(this.clouds[b.art], b.x - b.wide / 2, b.y - high / 2 + Math.sin(this.clock * 0.07 + b.seed) * 18, b.wide, high);
    }
    ctx.globalAlpha = 1;
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(ctx, paint);
    if (this.posed) this.pose();
    this.dirty = false;
    ctx.globalAlpha = smooth(this.lift);
    this.pane.draw(ctx);
    for (const b of this.beads) {
      const fade = b.run ? 1 : clamp(b.life / 2.5, 0, 1), size = b.r < 2.2 ? 0 : b.r < 3.8 ? 1 : 2, art = this.art[size], half = (art.width / 2) * (b.r / (SIZES[size] * 3)), tall = b.run ? 1 + clamp(b.v / 110, 0, 0.45) : 1.04;
      ctx.globalAlpha = smooth(this.lift) * fade;
      ctx.drawImage(art, b.x - half, b.y - half * tall, half * 2, half * 2 * tall);
    }
    ctx.globalAlpha = 1;
  }
}

function heart(t: number): { x: number; y: number } {
  const a = t * TAU;
  return { x: Math.sin(a) ** 3, y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 };
}
