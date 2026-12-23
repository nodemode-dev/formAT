import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb } from './tint';

interface Grain { x: number; y: number; v: number; near: number; phase: number }
interface Weed { x: number; y: number; vx: number; vy: number; r: number; turn: number; kind: number; seen: boolean }
interface Plant { x: number; high: number; arms: ReadonlyArray<[number, number, number, number]>; bloom: boolean }

const PITCH = 5;
const ART = 150;
const PLANTS: ReadonlyArray<ReadonlyArray<[number, number, number, number]>> = [
  [[-1, 0.34, 0.3, 0.36], [1, 0.5, 0.26, 0.26]],
  [[1, 0.36, 0.3, 0.4]],
];

export class Desert extends Basic {
  private base = new Float32Array(2);
  private dent = new Float32Array(2);
  private far: Path2D[] = [];
  private grains: Grain[] = [];
  private weeds: Weed[] = [];
  private plants: Plant[] = [];
  private art: HTMLCanvasElement[] = [];
  private paint: Paint | null = null;
  private last: { x: number; y: number } | null = null;
  private due = 1.5;
  private wind = 1;
  private gust = 0;
  private readonly seed = Math.random() * 40;

  protected settle(first: boolean): void {
    const { width, height, roof, empty } = this.stage, n = Math.ceil(width / PITCH) + 2, room = height - roof.bottom, high = empty ? clamp(room * 0.36, 16, 96) : clamp(room - 6, 4, 20), s = this.seed;
    if (n !== this.dent.length) { this.base = new Float32Array(n); this.dent = new Float32Array(n); }
    for (let i = 0; i < n; i++) { const x = i * PITCH; this.base[i] = height - high * (0.6 + 0.22 * Math.sin(x / 330 + s) + 0.12 * Math.sin(x / 141 + s * 2)); }
    const ridge = (up: number, wave: number, seed: number): Path2D => {
      const p = new Path2D();
      p.moveTo(-4, height + 4);
      for (let x = -4; x <= width + 16; x += 14) p.lineTo(x, height - high * (up + 0.42 * Math.abs(Math.sin(x / wave + seed)) ** 0.8 + 0.1 * Math.sin(x / 90 + seed)));
      p.lineTo(width + 16, height + 4);
      p.closePath();
      return p;
    };
    this.far = empty ? [ridge(1.12, 520, s * 1.3), ridge(0.74, 390, s * 2.1)] : [];
    const want = Math.round(clamp(width / 9, 40, 170) * (empty ? 1 : 0.6) * (0.3 + 0.7 * this.force.count) * this.share);
    while (this.grains.length > want) this.grains.pop();
    while (this.grains.length < want) this.grains.push({ x: Math.random() * width, y: 0, v: 0, near: Math.random(), phase: Math.random() * TAU });
    for (const g of this.grains) if (!g.y || first) this.lay(g);
    this.plants = empty ? [{ x: width * 0.13, high: high * 1.25 + 14, arms: PLANTS[0], bloom: true }, { x: width * 0.9, high: high * 0.8 + 12, arms: PLANTS[1], bloom: false }] : [];
  }

  private lay(g: Grain): void {
    const low = Math.random() < 0.9;
    g.y = low ? this.top(g.x) - Math.random() ** 2 * 34 : this.stage.height * (0.12 + 0.75 * Math.random());
    g.v = (90 + 150 * Math.random()) * (0.5 + 0.7 * g.near);
  }

  private top(x: number): number {
    const p = clamp(x / PITCH, 0, this.base.length - 1.001), i = Math.floor(p), k = p - i;
    return this.base[i] + this.dent[i] + (this.base[i + 1] + this.dent[i + 1] - this.base[i] - this.dent[i]) * k;
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.dent.fill(0);
    const { width } = this.stage;
    this.weeds = this.stage.empty ? [{ x: width * 0.68, y: this.top(width * 0.68) - 17, vx: 0, vy: 0, r: 18, turn: 0.4, kind: 0, seen: true }] : [];
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.5, 1.2);
    const { width, height, empty } = this.stage;
    this.gust = Math.max(0, Math.sin(this.clock * 0.23) + 0.5 * Math.sin(this.clock * 0.61 + 1));
    this.wind += ((0.55 + 0.75 * this.gust) * (0.6 + 0.4 * this.force.wind ** 0.75) + air.wind * 1.4 - this.wind) * Math.min(1, dt * 0.9);
    this.dig(dt, pointer);
    for (const g of this.grains) {
      const stirred = pointer.inside ? clamp(1 - Math.hypot(g.x - pointer.x, g.y - pointer.y) / 110, 0, 1) : 0;
      g.x += (g.v * this.wind + clamp(pointer.vx, -1200, 1200) * 0.55 * stirred) * dt;
      g.y += (6 * Math.sin(this.clock * 1.6 + g.phase) + clamp(pointer.vy, -900, 900) * 0.4 * stirred) * dt;
      const floor = this.top(clamp(g.x, 0, width)) - 1;
      if (g.y > floor) g.y = floor - Math.random() * 3;
      if (g.x > width + 20) { g.x = -20; this.lay(g); } else if (g.x < -30) { g.x = width + 10; this.lay(g); }
    }
    this.due -= dt * (0.4 + 0.6 * Math.sqrt(this.force.wind));
    if (this.due < 0 && !this.going && empty && this.weeds.length < 3) { this.due = 7 + Math.random() * 12; const r = 12 + Math.random() * 12; this.weeds.push({ x: -r - 10, y: this.top(0) - r - 30, vx: 90 + Math.random() * 60, vy: 0, r, turn: 0, kind: Math.floor(Math.random() * 2), seen: false }); }
    for (const w of this.weeds) this.roll(w, dt, pointer);
    this.weeds = this.weeds.filter((w) => w.x < width + 60 && w.x > -70 && w.y < height + 60);
  }

  private dig(dt: number, pointer: Pointer): void {
    const { dent } = this, n = dent.length, { empty } = this.stage;
    if (pointer.inside && !this.going) {
      for (const to of pointer.path) {
        const from = this.last ?? to, way = Math.sign(to.x - from.x) || 1, turns = Math.max(1, Math.ceil(Math.abs(to.x - from.x) / PITCH));
        for (let t = 1; t <= turns; t++) {
          const x = from.x + ((to.x - from.x) * t) / turns, y = from.y + ((to.y - from.y) * t) / turns, i = Math.round(x / PITCH);
          if (i < 3 || i > n - 4) continue;
          const deep = Math.min(y - this.base[i], empty ? 20 : 7);
          if (deep <= 0) continue;
          for (let k = -2; k <= 2; k++) {
            const goal = deep * (1 - Math.abs(k) * 0.24), over = goal - dent[i + k];
            if (over > 0) { dent[i + k] += over; dent[clamp(i + way * 4 + k, 0, n - 1)] -= over * 0.34; }
          }
        }
        this.last = to;
      }
    } else this.last = null;
    const heal = 0.02 + 0.05 * this.wind;
    let left = dent[0];
    for (let i = 1; i < n - 1; i++) {
      const was = dent[i], bend = left - 2 * was + dent[i + 1];
      left = was;
      dent[i] = clamp(was + bend * Math.min(0.24, dt * (Math.abs(bend) > 2.4 ? 9 : 0.7)) - was * heal * dt, -14, 24);
    }
  }

  private roll(w: Weed, dt: number, pointer: Pointer): void {
    w.vx += (this.wind * 118 - w.vx) * Math.min(1, dt * 0.55);
    w.vy += 540 * dt;
    if (pointer.inside && Math.hypot(w.x - pointer.x, w.y - pointer.y) < w.r + 16) {
      const dx = w.x - pointer.x, dy = w.y - pointer.y, d = Math.hypot(dx, dy) + 1;
      w.vx += ((dx / d) * 640 + clamp(pointer.vx, -1200, 1200) * 1.6) * dt;
      w.vy += (Math.min(0, (dy / d) * 640) - 700 + clamp(pointer.vy, -900, 300) * 1.2) * dt;
    }
    w.vx = clamp(w.vx, -420, 420);
    w.vy = clamp(w.vy, -420, 640);
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    const floor = this.top(clamp(w.x, 0, this.stage.width)) - w.r * 0.84;
    if (w.y > floor) {
      const slope = (this.top(clamp(w.x + 12, 0, this.stage.width)) - this.top(clamp(w.x - 12, 0, this.stage.width))) / 24;
      w.y = floor;
      w.vy = w.vy > 60 ? -w.vy * 0.46 : slope * w.vx;
      if (Math.random() < dt * 1.1 * this.wind) w.vy = -110 - Math.random() * 110;
      w.vx += slope * 260 * dt;
      w.turn += (w.vx / w.r) * dt;
    } else w.turn += (w.vx / w.r) * dt * 0.8;
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    this.art = [0, 1].map((n) => {
      const art = document.createElement('canvas'), c = art.getContext('2d') as Ctx, m = ART / 2;
      art.width = art.height = ART;
      c.translate(m, m);
      c.lineCap = 'round';
      for (const [token, turns, wide] of [['--ft-weed-deep', 34, 2.1], ['--ft-weed', 40, 1.5], ['--ft-weed-light', 14, 1.1]] as const) {
        c.strokeStyle = paint.ink(token);
        c.lineWidth = wide;
        c.beginPath();
        for (let i = 0; i < turns; i++) {
          const a = (i * 2.4 + n) % TAU, r = m * (0.45 + 0.47 * ((i * 0.618) % 1)), b = a + 1.1 + ((i * 0.37) % 1) * 1.7, q = m * (0.4 + 0.52 * ((i * 0.382 + 0.3) % 1));
          c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          c.bezierCurveTo(Math.cos(a + 0.5) * r * 1.12, Math.sin(a + 0.5) * r * 1.12, Math.cos(b - 0.4) * q * 1.1, Math.sin(b - 0.4) * q * 1.1, Math.cos(b) * q * 0.8, Math.sin(b) * q * 0.8);
        }
        c.stroke();
      }
      return art;
    });
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const { width, height, empty } = this.stage, calm = this.lift * (empty ? 1 : 0.7);
    this.far.forEach((shape, n) => { ctx.globalAlpha = this.lift; ctx.fillStyle = paint.ink(n ? '--ft-dune-mid' : '--ft-dune-far'); ctx.fill(shape); });
    for (const p of this.plants) this.cactus(ctx, paint, p);
    this.dune(ctx, paint, height);
    for (const w of this.weeds) {
      const floor = this.top(clamp(w.x, 0, width)), up = clamp((floor - w.y - w.r) / 120, 0, 1);
      ctx.globalAlpha = this.lift * 0.24 * (1 - up);
      ctx.fillStyle = paint.ink('--ft-dune-shade');
      ctx.beginPath();
      ctx.ellipse(w.x + 5, floor + 2, w.r * (0.95 + 0.4 * up), 3.2, 0, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.turn);
      ctx.globalAlpha = this.lift;
      ctx.drawImage(this.art[w.kind], -w.r, -w.r, w.r * 2, w.r * 2);
      ctx.restore();
    }
    const tone = rgb(paint.ink('--ft-sand'));
    ctx.lineCap = 'round';
    for (const g of this.grains) {
      ctx.globalAlpha = calm * this.beside(g.x) * (0.16 + 0.44 * g.near) * clamp(this.wind, 0.4, 1.3);
      ctx.strokeStyle = `rgb(${tone})`;
      ctx.lineWidth = 0.7 + 0.8 * g.near;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x - (3 + 11 * g.near * this.wind), g.y + 0.6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private dune(ctx: Ctx, paint: Paint, height: number): void {
    const { base, dent } = this, n = base.length, y = (i: number): number => base[i] + dent[i];
    const body = ctx.createLinearGradient(0, height - 110, 0, height);
    body.addColorStop(0, paint.ink('--ft-dune'));
    body.addColorStop(1, paint.ink('--ft-dune-shade'));
    ctx.globalAlpha = this.lift;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-4, height + 4);
    ctx.lineTo(-4, y(0));
    for (let i = 0; i < n - 1; i++) ctx.quadraticCurveTo(i * PITCH, y(i), (i + 0.5) * PITCH, (y(i) + y(i + 1)) / 2);
    ctx.lineTo(n * PITCH, height + 4);
    ctx.closePath();
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = paint.ink('--ft-dune-light');
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = this.lift * 0.75;
    ctx.beginPath();
    ctx.moveTo(0, y(0));
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(i * PITCH, y(i), (i + 0.5) * PITCH, (y(i) + y(i + 1)) / 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let row = 1; row < 6; row++) {
      ctx.globalAlpha = this.lift * (0.3 - row * 0.042);
      ctx.strokeStyle = paint.ink(row % 2 ? '--ft-dune-shade' : '--ft-dune-light');
      ctx.beginPath();
      for (let i = 0, on = false; i < n; i += 2) {
        const down = 5 + row * 8.5 + 3 * Math.sin(i * 0.11 + row * 2 + this.seed), at = base[i] + dent[i] * Math.max(0, 1 - down / 30) + down, breaks = Math.sin(i * 0.052 + row * 1.7 + this.seed) > -0.35;
        if (at > height || !breaks) { on = false; continue; }
        if (on) ctx.lineTo(i * PITCH, at + 1.1 * Math.sin(i * 0.8)); else ctx.moveTo(i * PITCH, at);
        on = true;
      }
      ctx.stroke();
    }
  }

  private cactus(ctx: Ctx, paint: Paint, p: Plant): void {
    const foot = this.base[clamp(Math.round(p.x / PITCH), 0, this.base.length - 1)] + 8, h = p.high, w = h * 0.17;
    const limb = (wide: number): void => {
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(p.x, foot);
      ctx.lineTo(p.x, foot - h + w / 2);
      ctx.stroke();
      for (const [side, at, out, up] of p.arms) {
        ctx.lineWidth = wide * 0.72;
        ctx.beginPath();
        ctx.moveTo(p.x, foot - h * at);
        ctx.lineTo(p.x + side * h * out * 0.62, foot - h * at);
        ctx.quadraticCurveTo(p.x + side * h * out, foot - h * at, p.x + side * h * out, foot - h * (at + 0.12));
        ctx.lineTo(p.x + side * h * out, foot - h * (at + up));
        ctx.stroke();
      }
    };
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalAlpha = this.lift;
    ctx.strokeStyle = paint.ink('--ft-cactus-deep');
    limb(w);
    ctx.strokeStyle = paint.ink('--ft-cactus');
    ctx.save();
    ctx.translate(-w * 0.09, 0);
    limb(w * 0.66);
    ctx.restore();
    ctx.globalAlpha = this.lift * 0.35;
    ctx.strokeStyle = paint.ink('--ft-cactus-light');
    ctx.save();
    ctx.translate(-w * 0.16, 0);
    limb(Math.max(1, w * 0.09));
    ctx.restore();
    if (!p.bloom) return;
    ctx.globalAlpha = this.lift;
    ctx.fillStyle = paint.ink('--ft-cactus-bloom');
    for (const a of [-0.9, -0.3, 0.3, 0.9]) { ctx.beginPath(); ctx.ellipse(p.x + Math.sin(a) * w * 0.3, foot - h - w * 0.1 + Math.abs(a) * 1.5, w * 0.14, w * 0.3, a, 0, TAU); ctx.fill(); }
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
