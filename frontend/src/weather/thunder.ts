import { rgb, type Rgb } from './boat';
import { Rain } from './rain';
import { clamp, FORCE, type Air, type Ctx, type Paint, type Pointer, type Stage } from './scene';

interface Cut { height: number; size: number; top: number; foot: number; tower: number; ragged: number; pace: number; near: number; hang: number }
interface Row { cut: Cut; cover: Uint8Array; light: Uint8Array; face: HTMLCanvasElement; at: number }
interface Glow { x: number; y: number; rx: number; ry: number; hang: number; age: number; rise: number; fall: number; ready: boolean; core: HTMLCanvasElement; wide: HTMLCanvasElement }

const CELL = 2;
const TILE = 960;
const ROWS: readonly Cut[] = [
  { height: 100, size: 20, top: 0.26, foot: 0.7, tower: 18, ragged: 14, pace: 1.5, near: 0.5, hang: 0.56 },
  { height: 130, size: 28, top: 0.29, foot: 0.68, tower: 30, ragged: 20, pace: 2.8, near: 0.78, hang: 0.78 },
  { height: 160, size: 34, top: 0.27, foot: 0.62, tower: 34, ragged: 26, pace: 4.6, near: 1, hang: 1 },
];
const SPARE = 2;
const LIMIT = 0.08;
const LEAST = 6;
const SHARE = 0.11;
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: Rgb, alpha = 1): string => `rgb(${c.map(Math.round).join(' ')} / ${alpha})`;
const lum = (r: number, g: number, b: number): number => 0.2126 * LINEAR[r | 0] + 0.7152 * LINEAR[g | 0] + 0.0722 * LINEAR[b | 0];

function towards(from: Rgb, to: Rgb, goal: number): number {
  const was = lum(from[0], from[1], from[2]), room = lum(to[0], to[1], to[2]) - was, gain = (a: number): number => lum(from[0] + (to[0] - from[0]) * a, from[1] + (to[1] - from[1]) * a, from[2] + (to[2] - from[2]) * a) - was;
  if (room <= goal || goal < 0.0004) return 0;
  let a = goal / room;
  for (let i = 0; i < 3; i++) { const up = gain(a); a = Math.min(0.6, up > 0.0002 ? a * (goal / up) ** 0.6 : a * 1.8); }
  const up = gain(a);
  return up > goal ? (a * goal) / up : a;
}

function sheet(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function* murmur(out: Float32Array, height: number, cell: number, octaves: number): Generator<void> {
  for (let o = 0, amp = 0.5; o < octaves; o++, amp /= 2, cell /= 2) {
    const nx = Math.max(1, Math.round(TILE / cell)), grid = Float32Array.from({ length: nx * (Math.ceil(height / cell) + 2) }, () => Math.random() * 2 - 1);
    const from = new Uint16Array(TILE), ease = new Float32Array(TILE);
    for (let x = 0; x < TILE; x++) { const f = (x * nx) / TILE, t = f - (from[x] = Math.floor(f)); ease[x] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0; y < height; y++) {
      const f = y / cell, j = Math.floor(f), t = f - j, v = t * t * t * (t * (t * 6 - 15) + 10), a = j * nx, b = a + nx;
      for (let x = 0, k = y * TILE; x < TILE; x++, k++) {
        const i = from[x], n = i + 1 === nx ? 0 : i + 1, u = ease[x], p = grid[a + i], q = grid[b + i], top = p + (grid[a + n] - p) * u;
        out[k] += amp * (top + (q + (grid[b + n] - q) * u - top) * v);
      }
      if (y % 12 === 11) yield;
    }
  }
}

function* billow(out: Float32Array, height: number, cell: number, amp: number): Generator<void> {
  const nx = Math.round(TILE / cell), wide = TILE / nx, tops = new Float32Array(out.length);
  for (let j = -1; j < Math.ceil(height / cell) + 1; j++) {
    for (let i = 0; i < nx; i++) {
      const cx = (i + Math.random()) * wide, cy = (j + Math.random()) * cell, r = cell * (0.82 + Math.random() * 0.46), rr = r * r;
      for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(height - 1, cy + r); y++) {
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
          const d = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / rr, k = y * TILE + ((x + TILE) % TILE);
          if (d > tops[k]) tops[k] = d;
        }
      }
    }
    yield;
  }
  for (let k = 0; k < out.length; k++) out[k] += amp * tops[k];
  yield;
}

function* grow(row: Row): Generator<void> {
  const { height, size, top, foot, tower, ragged } = row.cut, n = TILE * height;
  const [puffs, wx, wy, swell, rag] = Array.from({ length: 5 }, () => new Float32Array(n));
  yield* billow(puffs, height, size, 0.6);
  yield* billow(puffs, height, size * 0.46, 0.28);
  yield* billow(puffs, height, size * 0.22, 0.12);
  yield* murmur(wx, height, size * 0.6, 3);
  yield* murmur(wy, height, size * 0.6, 3);
  yield* murmur(swell, height, size * 3.4, 3);
  yield* murmur(rag, height, size * 1.5, 4);
  let above = new Float32Array(TILE), here = new Float32Array(TILE);
  for (let y = 0; y < height; y++) {
    for (let x = 0, k = y * TILE; x < TILE; x++, k++) {
      const sx = (Math.round(x + wx[k] * 9) + TILE) % TILE, sy = clamp(Math.round(y + wy[k] * 9), 0, height - 1), puff = puffs[sy * TILE + sx];
      const rise = clamp((y - top * height - swell[k] * tower) / (size * 1.5), -1, 1), drop = clamp((foot * height + rag[k] * ragged - y) / (size * 1.1), -1, 1);
      const dense = clamp((puff - 0.45) * 1.15 + rise * 0.75 - 0.1, 0, 1) * clamp(drop * 1.1 + (puff - 0.5) * 0.8 + rag[k] * 0.35, 0, 1) * Math.min(1, y / 7);
      here[x] = dense + (above[x ? x - 1 : TILE - 1] * 0.55 + above[x] * 0.45) * 0.9;
      row.cover[k] = 255 * (1 - Math.exp(-dense * 3.6));
      row.light[k] = 255 * Math.exp(-here[x] * 0.2) * (1 - 0.38 * smooth(top * height, foot * height, y));
    }
    [above, here] = [here, above];
    if (y % 6 === 5) yield;
  }
}

export class Thunder extends Rain {
  protected override readonly more: number = 1.22;
  protected override readonly heft: number = 1.16;
  private readonly rows: Row[] = ROWS.map((cut) => ({ cut, cover: new Uint8Array(TILE * cut.height), light: new Uint8Array(TILE * cut.height), face: sheet(TILE, cut.height), at: Math.random() * TILE }));
  private readonly bank = sheet(1, 1);
  private job: Generator<void> | null = this.rise();
  private grown = false;
  private show = 0;
  private hang = 0;
  private firm = 1;
  private stale = 0;
  private wait = LEAST + Math.random() * 3;
  private glow: Glow | null = null;
  private spark: Generator<void> | null = null;
  private hues = '';
  private tones: Rgb[][] = [];
  private roofing: Rgb = [0, 0, 0];
  private ground: Rgb = [0, 0, 0];
  private flare: Rgb = [0, 0, 0];
  private part = 0.5;

  private *rise(): Generator<void> { for (const row of this.rows) yield* grow(row); }

  private get weight(): number { return clamp(Math.log(this.force.count / FORCE.light.count) / Math.log(FORCE.storm.count / FORCE.light.count), 0, 1); }

  private get solid(): number { return this.stage.empty ? 1 : lum(this.ground[0], this.ground[1], this.ground[2]) > 0.4 ? 0.26 : 0.52; }

  private depth(): number {
    const { empty, roof, height } = this.stage, full = 132 + 106 * this.weight;
    return empty ? Math.min(full, Math.max(70, roof.top * 0.68)) : Math.min(full * 0.58, height * 0.18);
  }

  override place(stage: Stage): void {
    super.place(stage);
    const w = Math.ceil(stage.width / CELL) + SPARE, h = Math.ceil(330 / CELL);
    if (this.bank.width !== w || this.bank.height !== h) { this.bank.width = w; this.bank.height = h; }
    if (!this.hang) { this.hang = this.depth(); this.firm = this.solid; }
    this.stale = 0;
  }

  override still(): void {
    super.still();
    while (this.job) this.work(Infinity);
    this.show = 1;
    this.hang = this.depth();
    this.firm = this.solid;
    this.stale = 0;
    this.glow = this.spark = null;
    this.wait = Math.max(this.wait, LEAST);
  }

  private work(until: number): void {
    const task = this.job ?? this.spark;
    if (!task) return;
    while (performance.now() < until) {
      if (!task.next().done) continue;
      if (this.job) { this.job = null; this.grown = true; }
      else { this.spark = null; if (this.glow) this.glow.ready = true; }
      return;
    }
  }

  override step(dt: number, pointer: Pointer, air: Air): void {
    super.step(dt, pointer, air);
    this.work(performance.now() + 1.6);
    if (this.grown) this.show = Math.min(1, this.show + dt / 2.4);
    this.hang += (this.depth() - this.hang) * Math.min(1, dt * 0.7);
    this.firm += (this.solid - this.firm) * Math.min(1, dt * 1.4);
    if (this.clear < 0.02) this.part = 0.3 + 0.4 * ((this.clock * 0.13) % 1);
    for (const row of this.rows) row.at = (row.at + (row.cut.pace * (1 + 1.6 * this.breeze) * dt) / CELL / this.zoom) % TILE;
    this.stale -= dt;
    this.storm(dt);
  }

  private storm(dt: number): void {
    const g = this.glow;
    if (g) {
      g.x -= ROWS[2].pace * (1 + 1.6 * this.breeze) * dt;
      if (g.ready) g.age += dt;
      if (g.age > g.rise + g.fall + 0.6) this.glow = null;
      return;
    }
    if (this.show < 1 || this.going) return;
    this.wait -= dt * (1 - 0.8 * this.clear);
    if (this.wait > 0) return;
    this.wait = Math.max(LEAST, (21 - 13 * this.weight) * (0.75 + Math.random() * 0.6));
    this.kindle();
  }

  private kindle(): void {
    const { width, height } = this.stage, size = (0.8 + Math.random() * 0.4) * (0.62 + 0.38 * this.weight), most = Math.sqrt((SHARE * width * height) / Math.PI);
    const rx = Math.min(250 * size, most * 1.35, width * 0.3), ry = Math.min(this.hang * 0.62, rx * 0.66, most / 1.35);
    const x = width * (0.1 + 0.8 * Math.random()), y = this.hang * (0.36 + 0.2 * Math.random()), w = Math.ceil((rx * 2) / CELL), h = Math.ceil((ry * 2) / CELL);
    this.glow = { x, y, rx, ry, hang: this.hang, age: 0, rise: 0.46 + Math.random() * 0.24, fall: 1.3 + Math.random() * 0.7, ready: false, core: sheet(w, h), wide: sheet(w, h) };
    this.spark = this.burn(this.glow);
  }

  private *burn(g: Glow): Generator<void> {
    const w = g.core.width, h = g.core.height, z = this.zoom, solid = this.firm, skin: Rgb = [0, 0, 0], most = LIMIT * (this.stage.empty ? 1 : 0.55);
    const core = new ImageData(w, h), wide = new ImageData(w, h), heart = new Uint32Array(core.data.buffer), rim = new Uint32Array(wide.data.buffer), ink = this.flare[0] | this.flare[1] << 8 | this.flare[2] << 16;
    for (let v = 0; v < h; v++) {
      const dy = (v + 0.5 - h / 2) / (h / 2), py = (g.y - g.ry) / CELL + v;
      for (let u = 0; u < w; u++) {
        const dx = (u + 0.5 - w / 2) / (w / 2), far = dx * dx + dy * dy;
        if (far >= 1 || py < 0) continue;
        const veil = this.sky(py);
        for (let c = 0; c < 3; c++) skin[c] = this.ground[c] + (this.roofing[c] - this.ground[c]) * veil * solid;
        let back = veil * 0.62, front = 0, edge = 0;
        for (let r = 0; r < 3; r++) {
          const row = this.rows[r], ty = Math.floor((py - this.lie(row) / CELL) / z);
          if (ty < 0 || ty >= row.cut.height) continue;
          const k = ty * TILE + (Math.floor(((g.x - g.rx) / CELL + u) / z + row.at + TILE * 4) % TILE), a = row.cover[k] / 255, tone = this.tones[r][row.light[k]];
          for (let c = 0; c < 3; c++) skin[c] += (tone[c] - skin[c]) * a * solid;
          const bright = row.light[k] / 255;
          if (r < 2) back += (0.3 + 1.05 * bright - back) * a * 0.8;
          else { front = a; edge = a * (1 - a) * 1.3 + a * bright * 0.45; }
        }
        const fade = (1 - far) ** 1.5, through = clamp(back * (1 - 0.86 * front) + edge, 0, 1), k = v * w + u;
        const a = towards(skin, this.flare, 0.36 * most * (through * fade) ** 1.2);
        for (let c = 0; c < 3; c++) skin[c] += (this.flare[c] - skin[c]) * a;
        rim[k] = ink | (a * 255) << 24;
        heart[k] = ink | (towards(skin, this.flare, 0.64 * most * (through * fade ** 1.7) ** 1.2) * 255) << 24;
      }
      yield;
    }
    g.core.getContext('2d')?.putImageData(core, 0, 0);
    g.wide.getContext('2d')?.putImageData(wide, 0, 0);
  }

  private get zoom(): number { return clamp(this.hang / 230, 0.66, 1.05); }

  private get low(): number { return Math.max(40, this.hang - 34 * this.clear); }

  private sky(row: number): number { return 1 - smooth(0.2, 0.8, (row * CELL) / this.low); }

  private lie(row: Row): number { return this.low * row.cut.hang - row.cut.foot * row.cut.height * CELL * this.zoom - 4 - 40 * (1 - smooth(0, 1, this.show)) * row.cut.near; }

  private swell(age: number, rise: number, fall: number): number {
    if (age <= 0) return 0;
    return age < rise ? smooth(0, rise, age) : (1 - smooth(0, fall, age - rise)) ** 1.35;
  }

  protected override ink(paint: Paint): string { return paint.ink('--ft-storm-rain'); }

  private tint(ctx: Ctx, paint: Paint): void {
    const names = ['--ft-cloud-shade', '--ft-cloud', '--ft-cloud-lit', '--ft-glow', '--bg-primary'].map((n) => paint.ink(n)), hues = names.join();
    if (hues === this.hues) return;
    this.hues = hues;
    const [shade, body, lit, glow, ground] = names.map((n) => rgb(ctx, n));
    this.flare = glow;
    this.ground = ground;
    this.firm = this.solid;
    this.glow = this.spark = null;
    this.roofing = blend(shade, body, 0.62);
    this.tones = this.rows.map(({ cut }) => {
      const far = 1 - cut.near, low = blend(shade, body, far), high = blend(lit, body, far * 1.1);
      return Array.from({ length: 256 }, (_, i) => (i < 107 ? blend(low, body, i / 107) : blend(body, high, (i - 107) / 148)));
    });
    this.rows.forEach((row, r) => {
      const image = new ImageData(TILE, row.cut.height), data = new Uint32Array(image.data.buffer), inks = Uint32Array.from(this.tones[r], (c) => c[0] | c[1] << 8 | c[2] << 16);
      for (let k = 0; k < data.length; k++) data[k] = inks[row.light[k]] | row.cover[k] << 24;
      row.face.getContext('2d')?.putImageData(image, 0, 0);
    });
    this.stale = 0;
  }

  private gather(): void {
    const ctx = this.bank.getContext('2d'), { width, height } = this.bank;
    if (!ctx) return;
    this.stale = 0.066;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);
    const veil = ctx.createLinearGradient(0, 0, 0, this.hang / CELL);
    for (const s of [0, 0.25, 0.45, 0.6, 0.75, 0.95]) veil.addColorStop(s, css(this.roofing, this.sky((s * this.hang) / CELL)));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, this.hang / CELL);
    const z = this.zoom;
    for (const row of this.rows) for (let x = -row.at * z; x < width; x += TILE * z) ctx.drawImage(row.face, x, this.lie(row) / CELL, TILE * z, row.cut.height * z);
    ctx.globalCompositeOperation = 'destination-out';
    const edge = ctx.createLinearGradient(0, 0, 0, 22);
    for (const s of [0, 0.3, 0.6, 1]) edge.addColorStop(s, css([0, 0, 0], 0.9 * (1 - s) ** 1.7));
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, 22);
    if (this.clear < 0.01) return;
    ctx.save();
    ctx.translate(width * this.part, 0);
    ctx.scale((width * 0.34) / 100, (this.hang * 1.5) / CELL / 100);
    const gap = ctx.createRadialGradient(0, 0, 8, 0, 0, 100);
    gap.addColorStop(0, css([0, 0, 0], 0.92 * this.clear));
    gap.addColorStop(0.5, css([0, 0, 0], 0.7 * this.clear));
    gap.addColorStop(1, css([0, 0, 0], 0));
    ctx.fillStyle = gap;
    ctx.fillRect(-100, -100, 200, 200);
    ctx.restore();
  }

  override paintBack(ctx: Ctx, paint: Paint): void {
    if (this.grown) this.paintSky(ctx, paint);
    super.paintBack(ctx, paint);
    if (this.glow?.ready) this.catchLight(ctx, this.glow);
  }

  private paintSky(ctx: Ctx, paint: Paint): void {
    this.tint(ctx, paint);
    if (this.stale <= 0) this.gather();
    const over = this.firm * smooth(0, 1, this.show) * this.lift * (1 - 0.12 * this.clear), g = this.glow;
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = over;
    ctx.drawImage(this.bank, 0, 0, this.bank.width * CELL, this.bank.height * CELL);
    if (g?.ready) {
      const dim = this.lift * (1 - 0.7 * this.clear) * (1 - clamp(Math.abs(this.hang - g.hang) / 30, 0, 1));
      ctx.globalAlpha = dim * this.swell(g.age, g.rise, g.fall);
      ctx.drawImage(g.wide, g.x - g.rx, g.y - g.ry, g.rx * 2, g.ry * 2);
      ctx.globalAlpha = dim * this.swell(g.age - 0.06, g.rise, g.fall * 0.86);
      ctx.drawImage(g.core, g.x - g.rx, g.y - g.ry, g.rx * 2, g.ry * 2);
    }
    ctx.globalAlpha = 1;
  }

  private catchLight(ctx: Ctx, g: Glow): void {
    const now = this.swell(g.age - 0.05, g.rise, g.fall) * this.lift * this.firm;
    if (now < 0.02) return;
    const reach = g.rx * 1.25, low = this.hang + g.ry * 1.5;
    ctx.strokeStyle = css(this.flare);
    for (let band = 0; band < 2; band++) {
      ctx.globalAlpha = now * (band ? 0.22 : 0.1);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of this.drops) {
        const off = Math.abs(d.x - g.x) / reach + Math.max(0, d.y - this.hang * 0.6) / low;
        if (d.y < 0 || off > 1 || off < 0.5 !== !!band) continue;
        const t = (0.015 + d.near * 0.016) * 0.7;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * t, d.y - d.vy * t);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  override paintFront(ctx: Ctx, paint: Paint): void {
    super.paintFront(ctx, paint);
    const g = this.glow;
    if (g?.ready) this.pool.shine(ctx, css(this.flare), css(this.flare, 0), g.x, g.rx * 1.3, 0.34 * this.swell(g.age - 0.08, g.rise, g.fall) * this.lift);
  }
}
