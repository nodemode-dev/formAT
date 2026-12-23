import { Hedgehog } from './hedgehog';
import { Breeze, fly, Heap, Sheet, veil, type Draw, type Feel, type Scrap } from './litter';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';

type Pt = readonly [number, number];
type Kind = 'maple' | 'oak' | 'birch' | 'elm' | 'seed';
interface Sort { kind: Kind; hue: string; glow: string; share: number }

const RED = '--ft-leaf-red', RUST = '--ft-leaf-rust', GOLD = '--ft-leaf-gold', BROWN = '--ft-leaf-brown', GREEN = '--ft-leaf-green', SHADE = '--ft-leaf-shade', VEIN = '--ft-leaf-vein';

const SORTS: ReadonlyArray<Sort> = [
  { kind: 'maple', hue: RED, glow: RUST, share: 15 },
  { kind: 'maple', hue: RUST, glow: GOLD, share: 13 },
  { kind: 'maple', hue: GOLD, glow: GREEN, share: 8 },
  { kind: 'oak', hue: BROWN, glow: RUST, share: 11 },
  { kind: 'oak', hue: RUST, glow: BROWN, share: 9 },
  { kind: 'birch', hue: GOLD, glow: GREEN, share: 12 },
  { kind: 'birch', hue: GREEN, glow: GOLD, share: 5 },
  { kind: 'elm', hue: GOLD, glow: RUST, share: 8 },
  { kind: 'elm', hue: RED, glow: BROWN, share: 6 },
  { kind: 'elm', hue: BROWN, glow: GOLD, share: 6 },
  { kind: 'seed', hue: BROWN, glow: GOLD, share: 7 },
];

const GRADE: Record<Kind, number> = { maple: 1, oak: 1, birch: 0.76, elm: 0.84, seed: 0.62 };
const LONG = 42;
const SMALL = 0.58;
const FEEL: Feel = { fall: 92, sway: 88, drag: 2.3, whirl: 11 };
const LANDS = 0.32;
const WING = 44;
const MAX_LOOSE = 240;

const MAPLE: ReadonlyArray<Pt> = [
  [0, -0.47], [0.042, -0.375], [0.118, -0.362], [0.088, -0.262], [0.128, -0.232], [0.082, -0.118],
  [0.178, -0.196], [0.192, -0.268], [0.262, -0.238], [0.402, -0.292], [0.362, -0.196], [0.43, -0.142], [0.318, -0.078], [0.316, -0.032], [0.212, 0.018],
  [0.302, 0.03], [0.342, 0.072], [0.43, 0.082], [0.352, 0.134], [0.334, 0.186], [0.232, 0.162], [0.176, 0.206], [0.096, 0.178], [0, 0.196],
];
const MAPLE_TIPS: ReadonlyArray<Pt> = [[0, -0.44], [0.372, -0.268], [0.398, 0.086]];

const edge = (kind: Kind, side: number, rnd: () => number): Pt[] => {
  const out: Pt[] = [];
  if (kind === 'maple') {
    for (const [x, y] of MAPLE) out.push([side * (x + (x ? (rnd() - 0.5) * 0.022 : 0)), y + (rnd() - 0.5) * 0.016]);
    return out;
  }
  const oak = kind === 'oak', n = oak ? 64 : 46, shift = oak ? side * 0.32 + rnd() * 0.3 : 0, foot = kind === 'elm' && side > 0 ? 0.262 : oak ? 0.3 : 0.232;
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = -0.45 + (foot + 0.45) * t;
    let w: number, up = 0;
    if (oak) {
      const lobe = Math.sqrt(Math.abs(Math.sin(Math.PI * (t * 4.35 + shift))));
      w = (0.085 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.16)) ** 0.8) * (0.4 + 0.6 * lobe) * (t < 0.08 ? Math.sqrt(t / 0.08) : 1) * (t > 0.8 ? 1 - ((t - 0.8) / 0.2) ** 1.5 * 0.9 : 1);
      up = w * 0.3;
    } else {
      const teeth = kind === 'elm' ? 12 : 9, big = (t * teeth) % 1, small = (t * teeth * 3) % 1, saw = (kind === 'elm' ? 0.026 : 0.034) * big + 0.01 * small;
      const body = kind === 'elm' ? 0.258 * Math.sin(Math.PI * t ** 0.86) ** 0.72 : 0.3 * (t < 0.7 ? Math.sin((Math.PI / 2) * (t / 0.7)) ** 1.22 : Math.cos((Math.PI / 2) * ((t - 0.7) / 0.3)) ** 0.62);
      w = Math.max(0, body + saw * Math.min(1, t * 6, (1 - t) * 7));
      up = saw * 0.9;
    }
    out.push([side * w, y - up]);
  }
  return out;
};

const outline = (c: Ctx, kind: Kind, rnd: () => number): void => {
  const right = edge(kind, 1, rnd), left = edge(kind, -1, rnd).reverse(), hollow = kind === 'maple' ? 0.1 : 0;
  c.beginPath();
  c.moveTo(right[0][0], right[0][1]);
  let last: Pt = right[0];
  for (const p of [...right.slice(1), ...left.slice(1)]) {
    if (hollow) c.quadraticCurveTo(((last[0] + p[0]) / 2) * (1 - hollow), ((last[1] + p[1]) / 2) * (1 - hollow) + 0.03 * hollow, p[0], p[1]);
    else c.lineTo(p[0], p[1]);
    last = p;
  }
  c.closePath();
};

const ribs = (c: Ctx, kind: Kind, foot: number): void => {
  c.beginPath();
  if (kind === 'maple') {
    for (const [tx, ty] of MAPLE_TIPS) {
      for (const side of tx ? [1, -1] : [1]) {
        const x = tx * side, dx = x, dy = ty - 0.18;
        c.moveTo(0, 0.18);
        c.quadraticCurveTo(x * 0.42, 0.18 + dy * 0.5 + (tx ? 0.022 : 0), x, ty);
        for (const q of [0.4, 0.6, 0.78]) {
          for (const way of [1, -1]) {
            const a = Math.atan2(dy, dx) + way * 0.72, long = 0.15 * (1.12 - q);
            c.moveTo(dx * q, 0.18 + dy * q);
            c.lineTo(dx * q + Math.cos(a) * long, 0.18 + dy * q + Math.sin(a) * long);
          }
        }
      }
    }
    c.stroke();
    return;
  }
  c.moveTo(0, foot);
  c.lineTo(0, -0.43);
  const n = kind === 'oak' ? 5 : kind === 'elm' ? 9 : 6, rise = kind === 'oak' ? 0.13 : kind === 'elm' ? 0.15 : 0.17;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.55) / n, y = foot - 0.02 - (foot + 0.38) * t, wide = kind === 'oak' ? 0.23 * Math.sin(Math.PI * (0.22 + t * 0.68)) : kind === 'elm' ? 0.25 * Math.sin(Math.PI * (0.16 + t * 0.78)) ** 0.8 : 0.27 * (1 - t) ** 0.72;
    for (const side of [1, -1]) {
      c.moveTo(0, y);
      c.quadraticCurveTo(side * wide * 0.55, y - rise * 0.38, side * wide, y - rise * (kind === 'birch' ? 0.6 : 0.82));
    }
  }
  c.stroke();
};

const seed = (c: Ctx, under: boolean, ink: (t: string) => string, { hue, glow }: Sort): void => {
  c.beginPath();
  c.moveTo(-0.055, 0.3);
  c.bezierCurveTo(-0.1, 0.1, -0.1, -0.22, -0.02, -0.42);
  c.bezierCurveTo(0.03, -0.49, 0.14, -0.44, 0.17, -0.33);
  c.bezierCurveTo(0.23, -0.12, 0.17, 0.1, 0.05, 0.26);
  c.closePath();
  c.fillStyle = ink(glow);
  c.globalAlpha = under ? 0.72 : 0.9;
  c.fill();
  const wing = c.createLinearGradient(0, 0.3, 0.05, -0.45);
  wing.addColorStop(0, veil(ink(hue), 0.9));
  wing.addColorStop(1, veil(ink(hue), 0.25));
  c.fillStyle = wing;
  c.fill();
  c.globalAlpha = 0.55;
  c.strokeStyle = ink(hue);
  c.lineWidth = 0.013;
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    c.moveTo(-0.055, 0.22 - i * 0.05);
    c.bezierCurveTo(-0.07 + i * 0.012, -0.05 - i * 0.03, 0 + i * 0.02, -0.2 - i * 0.02, 0.17 - i * 0.022, -0.1 - i * 0.05);
  }
  c.stroke();
  c.globalAlpha = 1;
  c.lineWidth = 0.034;
  c.beginPath();
  c.moveTo(-0.06, 0.28);
  c.bezierCurveTo(-0.1, 0.1, -0.1, -0.22, -0.02, -0.42);
  c.stroke();
  c.fillStyle = ink(hue);
  c.beginPath();
  c.ellipse(-0.01, 0.34, 0.085, 0.115, 0.35, 0, TAU);
  c.fill();
  c.fillStyle = veil(ink(SHADE), 0.3);
  c.beginPath();
  c.ellipse(0.012, 0.365, 0.055, 0.078, 0.35, 0, TAU);
  c.fill();
};

const leaf = (sort: Sort): Draw => (c, under, ink, rnd) => {
  const { kind, hue, glow } = sort;
  if (kind === 'seed') { seed(c, under, ink, sort); return; }
  const foot = kind === 'maple' ? 0.19 : kind === 'oak' ? 0.29 : 0.23, shade = ink(SHADE), vein = ink(VEIN), bend = (rnd() - 0.5) * 0.12;
  c.lineJoin = c.lineCap = 'round';
  const roll: number[] = Array.from({ length: 260 }, () => rnd());
  const same = (): (() => number) => { let i = 0; return () => roll[i++ % roll.length]; };
  outline(c, kind, same());
  c.strokeStyle = veil(shade, 0.16);
  c.lineWidth = 0.05;
  c.stroke();
  c.strokeStyle = ink(under ? BROWN : hue);
  c.lineWidth = 0.026;
  c.beginPath();
  c.moveTo(0, foot - 0.02);
  c.quadraticCurveTo(0.01, (foot + 0.47) / 2, bend, 0.47);
  c.stroke();
  c.save();
  outline(c, kind, same());
  c.fillStyle = ink(hue);
  c.fill();
  c.clip();
  const warm = c.createRadialGradient(0, foot - 0.12, 0.02, 0, foot - 0.18, 0.46);
  warm.addColorStop(0, veil(ink(glow), 0.72));
  warm.addColorStop(0.55, veil(ink(glow), 0.26));
  warm.addColorStop(1, veil(ink(glow), 0));
  c.fillStyle = warm;
  c.fillRect(-0.5, -0.5, 1, 1);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, d = 0.2 + rnd() * 0.24, r = 0.03 + rnd() * 0.07, x = Math.cos(a) * d, y = Math.sin(a) * d - 0.08, spot = c.createRadialGradient(x, y, 0, x, y, r);
    const tone = rnd() < 0.55 ? shade : ink(glow);
    spot.addColorStop(0, veil(tone, 0.34));
    spot.addColorStop(1, veil(tone, 0));
    c.fillStyle = spot;
    c.fillRect(-0.5, -0.5, 1, 1);
  }
  if (under) { c.fillStyle = veil(ink(BROWN), 0.42); c.fillRect(-0.5, -0.5, 1, 1); }
  outline(c, kind, same());
  c.strokeStyle = veil(shade, 0.16);
  for (const w of [0.13, 0.07, 0.03]) { c.lineWidth = w; c.stroke(); }
  c.save();
  c.translate(0.008, 0.012);
  c.strokeStyle = veil(shade, under ? 0.2 : 0.3);
  c.lineWidth = 0.02;
  ribs(c, kind, foot);
  c.restore();
  c.strokeStyle = veil(vein, under ? 0.42 : 0.6);
  c.lineWidth = 0.011;
  ribs(c, kind, foot);
  c.lineWidth = 0.022;
  c.beginPath();
  c.moveTo(0, foot);
  c.lineTo(0, -0.34);
  c.stroke();
  c.restore();
};

const TOTAL = SORTS.reduce((sum, s) => sum + s.share, 0);

export class Leaves extends Basic {
  private readonly roof = new Heap(true);
  private readonly ground = new Heap(false);
  private readonly hog = new Hedgehog();
  private readonly breeze = new Breeze();
  private readonly sheet = new Sheet(SORTS.map(leaf), [RED, RUST, GOLD, BROWN, GREEN, SHADE, VEIN], SHADE, VEIN);
  private sky: Scrap[] = [];
  private want = 0;
  private due = 0;
  private wind = 0;
  private lane = Math.random();
  private clear = 0;
  private wasEmpty = true;

  private readonly launch = (s: Scrap): void => {
    s.old = s.loose = false;
    s.fade = 1;
    s.near = Math.max(s.near, LANDS + 0.05);
    s.manner = Math.random() < 0.45 ? 0 : Math.random() < 0.8 ? 1 : 2;
    this.sky.push(s);
  };

  private readonly footing = (x: number): number => {
    const { height } = this.stage, high = (this.ground.top(x - 26) + this.ground.top(x) + this.ground.top(x + 26)) / 3;
    return Math.min(height - 3, high + 7);
  };

  private get grade(): number { return this.stage.empty ? 1 : SMALL; }

  protected settle(first: boolean): void {
    const { width, height, roof, empty, chip } = this.stage, { count, build, deep } = this.force, moved = !first && empty !== this.wasEmpty;
    this.want = Math.round(clamp((width * height) / 21000, 8, 60) * (empty ? 1 : 0.72) * (0.35 + 0.65 * count) * this.share);
    if (moved) {
      const k = empty ? 1 / SMALL : SMALL;
      for (const s of [...this.sky, ...this.roof.items, ...this.ground.items]) s.size *= k;
    }
    const wide = roof.right - roof.left, high = Math.min(empty ? (chip ? 7 : 23 * deep) : 7,Math.max(0, roof.top - 60)), lay = Math.sqrt(build);
    this.roof.dip = 3;
    this.roof.place(roof.left + 1, wide - 2, roof.top, Math.round(clamp((wide / 704) * (empty ? (chip ? 34 : 78) : 46) * lay, 6, 170) * (0.4 + 0.6 * this.share)), (at) => high * (0.4 + 0.6 * this.roof.lump(at)) * Math.min(1, (Math.min(at, wide - at) + 6) / 40));
    const under = height - roof.bottom - 14, tall = Math.min(116, height * 0.14) * deep, gutter = Math.max(0, Math.min(roof.left, width - roof.right)), side = Math.min(74, gutter * 0.42) * deep;
    this.ground.dip = 11;
    this.ground.place(-WING, width + WING * 2, height, Math.round(clamp((empty ? width / 2.7 : (gutter * 2) / 3.6) * lay, 0, 490) * (0.45 + 0.55 * this.share)), (off) => {
      const at = off - WING, past = at < roof.left ? roof.left - at : at > roof.right ? at - roof.right : 0, shape = 0.3 + 0.7 * this.ground.lump(at);
      if (empty) return past ? tall * shape : Math.min(under, tall * shape);
      return past > 14 ? side * shape * Math.min(1, (past - 8) / 30) : 0;
    });
    if (moved) { this.roof.spill(this.launch); this.ground.spill(this.launch); }
    this.wasEmpty = empty;
    this.hog.place(this.stage);
    if (first) {
      this.roof.fill((x) => this.make(x, 0), 0.25);
      this.ground.fill((x) => this.make(x, 0), 0.4);
      while (this.sky.length < this.want) this.sky.push(this.fresh(Math.random() * (height + 260) - 260));
    }
  }

  private make(x: number, y: number): Scrap {
    let pick = Math.random() * TOTAL, row = 0;
    while (row < SORTS.length - 1 && (pick -= SORTS[row].share) > 0) row++;
    const near = Math.random() ** 0.8, kind = SORTS[row].kind, die = Math.random();
    return {
      x, y, vx: 0, vy: 40, row, near,
      size: LONG * GRADE[kind] * (0.62 + 0.38 * near) * this.grade,
      spin: Math.random() * TAU, tilt: Math.random() * TAU, bank: (Math.random() - 0.5) * 1.2, dspin: 0, dtilt: 0, dbank: 0,
      fold: kind === 'seed' ? 0.24 : 0.24 + Math.random() * 0.36, phase: Math.random() * TAU, pace: 2 + Math.random() * 1.3,
      manner: kind === 'seed' ? 2 : die < 0.5 ? 0 : die < 0.87 ? 1 : 2,
      lay: 0.75 + Math.random() * 0.5, lean: Math.random() - 0.5, rest: 0, cover: 0, lit: 1, fade: 1, old: false, loose: false,
    };
  }

  private fresh(y: number): Scrap {
    this.lane = (this.lane + 0.618 + Math.random() * 0.12) % 1;
    return this.make(this.lane * (this.stage.width + 120) - 60, y);
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    const { height, roof } = this.stage;
    this.roof.fill((x) => this.make(x, 0), 0.9);
    this.ground.fill((x) => this.make(x, 0), 0.9);
    this.hog.pose(this.footing);
    this.sky.length = Math.min(this.sky.length, this.want);
    while (this.sky.length < this.want) this.sky.push(this.fresh(Math.random() * height));
    for (const s of this.sky) if (s.y < 0 || s.y > height - 90 || (s.y > roof.top - 60 && s.y < roof.bottom)) s.y = Math.random() * Math.max(20, roof.top - 80);
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt);
    const { wind } = this.force;
    this.wind += (air.wind - this.wind) * Math.min(1, dt * 1.2);
    this.clear += (air.clear - this.clear) * Math.min(1, dt * 1.2);
    this.breeze.step(dt, this.stage.width, this.clock, pointer, 20 * wind ** 1.42 + 270 * this.wind + (this.going ? 520 : 0), clamp(this.wind + (wind - 1) * 0.35, 0, 2));
    this.breeze.full = this.sky.length > this.want + MAX_LOOSE;
    const lively = 1 + this.wind * 2 + wind * 0.5;
    for (const heap of [this.roof, this.ground]) {
      heap.brush(this.breeze, pointer, 26 * (0.6 + 0.4 * this.grade), 300, this.launch);
      heap.blow(dt, this.breeze, 0.34 * lively + (this.going ? 5 : 0), this.launch);
      heap.step(dt, this.launch);
    }
    this.hog.step(dt, pointer, this.footing, this.going);
    this.drop(dt, pointer);
  }

  private drop(dt: number, pointer: Pointer): void {
    const { width, height, roof } = this.stage, pace = 0.75 + 0.25 * this.force.speed, feel = { ...FEEL, fall: FEEL.fall * pace * (0.7 + 0.3 * this.grade), sway: FEEL.sway * (0.55 + 0.45 * this.grade) }, sky = this.sky;
    let kept = 0;
    for (const s of sky) {
      const was = s.y;
      fly(s, dt, feel, this.breeze.at(s.x));
      this.breeze.carry(s, dt, pointer);
      if (s.x < -60) s.x += width + 120;
      else if (s.x > width + 60) s.x -= width + 120;
      if (!this.going && s.vy > 0) {
        if (s.near > LANDS && s.x > roof.left && s.x < roof.right) {
          const top = this.roof.top(s.x) - 2;
          if (was <= top + 8 && s.y >= top && s.y < roof.top + 20) { this.roof.add(s); continue; }
        }
        if (this.ground.room(s.x) > 0 && this.ground.catches(s, was, 3)) { this.ground.add(s); continue; }
      }
      if (s.y > height + 40) continue;
      sky[kept++] = s;
    }
    sky.length = kept;
    if (this.going) return;
    const goal = this.want * (1 - 0.9 * this.clear) * (1 + 0.7 * this.wind);
    this.due += dt * (this.want / 4) * (1 + this.wind) * (sky.length < goal ? 1 : 0);
    while (this.due >= 1) { this.due--; if (sky.length < goal) sky.push(this.fresh(-24 - Math.random() * 60)); }
  }

  frontDue(): boolean { return this.lift < 1 || this.roof.due || this.ground.due || this.hog.shown; }

  paintBack(ctx: Ctx, paint: Paint): void {
    this.sheet.ready(ctx, paint, LONG * (this.stage.empty ? 1 : 0.6));
    const calm = (this.stage.empty ? 1 : 0.6) * this.lift * (1 - 0.5 * this.clear);
    for (const s of this.sky) if (s.y > -30) this.sheet.draw(ctx, s, (0.76 + 0.24 * s.near) * calm, 0.84 + 0.16 * s.near);
    this.sheet.done(ctx);
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    this.sheet.ready(ctx, paint, LONG * (this.stage.empty ? 1 : 0.6));
    const alpha = Math.min(1, this.lift * (this.going ? 1.5 : 1));
    this.ground.paint(ctx, this.sheet, alpha);
    this.hog.paint(ctx, paint, alpha);
    this.roof.paint(ctx, this.sheet, alpha);
  }
}
