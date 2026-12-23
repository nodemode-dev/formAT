import { clamp, TAU } from './scene';

const SHEET = 512;
const MASK = SHEET - 1;
const GRID = 8;
const PIECE = 256;
const NEVER = -99;
const RIM = 6;
const MOST = 1150000;

export interface Tones { mist: number[]; drop: number[]; dense: number }

const smooth = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };

let sheet: Uint8Array | null = null;

function speck(into: Float32Array, x: number, y: number, r: number): void {
  const reach = Math.ceil(r + 2), cx = Math.floor(x), cy = Math.floor(y);
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const dx = cx + i + 0.5 - x, dy = cy + j + 0.5 - y, d = Math.hypot(dx, dy), at = ((cy + j) & MASK) * SHEET + ((cx + i) & MASK);
      if (d > r + 1.5) continue;
      if (d > r) { into[at] = Math.min(into[at], 0.2 + 0.2 * (d - r)); continue; }
      const lean = (dx * -0.5 + dy * 0.86) / r, rim = d / r;
      into[at] = clamp(0.42 + 0.34 * rim * rim + 0.34 * lean * rim + (Math.hypot(dx + r * 0.3, dy + r * 0.36) < Math.max(0.7, r * 0.26) ? 0.16 + 0.1 * Math.min(3, r) : 0), 0, 1);
    }
  }
}

function droplets(): Uint8Array {
  if (sheet) return sheet;
  const size = SHEET * SHEET, raw = new Float32Array(size), out = new Uint8Array(size);
  for (let i = 0; i < size; i++) out[i] = Math.random() * 255;
  for (let i = 0; i < size; i++) {
    const a = out[i], b = out[(i + 1) % size], c = out[(i + SHEET) % size], d = out[(i + SHEET + 1) % size];
    raw[i] = 0.36 + ((a + b + c + d) / 1020) * 0.26 + (a > 236 ? 0.13 : 0);
  }
  for (let n = 0; n < 2300; n++) speck(raw, Math.random() * SHEET, Math.random() * SHEET, 0.9 + Math.random() ** 2);
  for (let n = 0; n < 170; n++) speck(raw, Math.random() * SHEET, Math.random() * SHEET, 1.9 + Math.random() ** 2 * 1.9);
  for (let i = 0; i < size; i++) out[i] = clamp(raw[i], 0, 1) * 255;
  sheet = out;
  return out;
}

export class Pane {
  private panes: CanvasRenderingContext2D[] = [];
  private live = new Uint8Array(0);
  private across = 0;
  cols = 0;
  rows = 0;
  k = 1;
  hold = 20;
  creep = 11;
  private wide = 0;
  private tall = 0;
  private width = 0;
  private height = 0;
  private lean = false;
  private depth = new Float32Array(0);
  private born = new Float32Array(0);
  private cover = new Float32Array(0);
  private busy = new Float32Array(0);
  private early = new Float32Array(0);
  private image: ImageData | null = null;
  private pixels = new Uint32Array(0);
  private readonly alpha = new Uint8Array(256 * 256);
  private readonly tint = new Uint32Array(256);
  private readonly drops = droplets();
  private row = 0;
  private turn = 0;
  ready = false;

  size(width: number, height: number, lean: boolean): boolean {
    if (width === this.width && height === this.height && lean === this.lean) return false;
    this.width = width;
    this.height = height;
    this.lean = lean;
    this.k = Math.min(1, Math.sqrt((lean ? MOST * 0.4 : MOST) / (width * height)));
    this.cols = Math.ceil(width * this.k);
    this.rows = Math.ceil(height * this.k);
    this.wide = Math.ceil(this.cols / GRID) + 2;
    this.tall = Math.ceil(this.rows / GRID) + 2;
    const cells = this.cols * this.rows;
    this.depth = new Float32Array(cells).fill(NEVER);
    this.born = new Float32Array(cells);
    this.cover = new Float32Array(this.wide * this.tall);
    this.busy = new Float32Array(Math.ceil(this.cols / 32) * Math.ceil(this.rows / 32)).fill(-1e6);
    this.early = new Float32Array(this.busy.length);
    this.across = Math.ceil(this.cols / PIECE);
    this.panes = Array.from({ length: this.across * Math.ceil(this.rows / PIECE) }, () => {
      const c = document.createElement('canvas');
      c.width = c.height = PIECE;
      return c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    });
    this.live = new Uint8Array(this.panes.length);
    this.image = null;
    this.row = 0;
    return true;
  }

  mend(): void {
    this.depth.fill(NEVER);
    this.busy.fill(-1e6);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const ratio = ctx.getTransform().a || 1, snap = (v: number): number => Math.round((v * PIECE * ratio) / this.k) / ratio;
    for (let p = 0; p < this.panes.length; p++) {
      if (!this.live[p]) continue;
      const i = p % this.across, j = Math.floor(p / this.across), x = snap(i), y = snap(j);
      ctx.drawImage(this.panes[p].canvas, x, y, snap(i + 1) - x, snap(j + 1) - y);
    }
  }

  dye({ mist, drop, dense }: Tones): void {
    for (let t = 0; t < 256; t++) {
      const f = smooth((t / 255 - 0.62) / 0.3), mix = (i: number): number => Math.round(mist[i] + (drop[i] - mist[i]) * f);
      this.tint[t] = (mix(2) << 16) | (mix(1) << 8) | mix(0);
    }
    for (let c = 0; c < 256; c++) {
      const v = c / 255, body = v ** 1.25, near = smooth(v * 2.4);
      for (let t = 0; t < 256; t++) {
        const g = t / 255, bare = smooth((g - (0.62 - v * 1.3)) / 0.42), bead = smooth((g - 0.68) / 0.3);
        this.alpha[(c << 8) | t] = c ? clamp((body * (0.56 + 0.72 * g) * (0.62 + 0.38 * bare) + bead * near * 0.13) * dense, 0, 1) * 255 : 0;
      }
    }
    this.ready = true;
  }

  ease(aim: (x: number, y: number, column: number, line: number) => number, share: number): number {
    const { wide, tall, cover, across, live } = this, pitch = GRID / this.k, last = live.length / across - 1;
    let moved = 0;
    live.fill(0);
    for (let j = 0, i = 0; j < tall; j++) {
      const up = Math.min(last, Math.floor((Math.max(1, j) * GRID - 1) / PIECE)) * across, down = Math.min(last, Math.floor((j * GRID) / PIECE)) * across;
      for (let c = 0; c < wide; c++, i++) {
        const was = cover[i], by = (Math.min(0.995, aim(c * pitch, j * pitch, c, j)) - was) * share;
        cover[i] = Math.abs(by) < 0.0004 && by < 0 && was < 0.004 ? 0 : was + by;
        if (Math.abs(by) > moved) moved = Math.abs(by);
        if (was < 0.002 && cover[i] < 0.002) continue;
        const l = Math.min(across - 1, Math.floor((Math.max(1, c) * GRID - 1) / PIECE)), r = Math.min(across - 1, Math.floor((c * GRID) / PIECE));
        live[up + l] = live[up + r] = live[down + l] = live[down + r] = 1;
      }
    }
    return moved;
  }

  get grid(): { wide: number; tall: number; pitch: number } { return { wide: this.wide, tall: this.tall, pitch: GRID / this.k }; }

  at(x: number, y: number): number {
    const gx = clamp((x * this.k) / GRID, 0, this.wide - 1.01), gy = clamp((y * this.k) / GRID, 0, this.tall - 1.01), i = Math.floor(gx), j = Math.floor(gy), at = j * this.wide + i, fx = gx - i, fy = gy - j, c = this.cover;
    return (c[at] * (1 - fx) + c[at + 1] * fx) * (1 - fy) + (c[at + this.wide] * (1 - fx) + c[at + this.wide + 1] * fx) * fy;
  }

  private inset(age: number): number { return age <= this.hold ? 0 : (age - this.hold) / this.creep; }

  clearAt(x: number, y: number, now: number): boolean {
    const i = clamp(Math.floor(y * this.k), 0, this.rows - 1) * this.cols + clamp(Math.floor(x * this.k), 0, this.cols - 1);
    return this.depth[i] - this.inset(now - this.born[i]) * 14 > 0;
  }

  wipe(ax: number, ay: number, bx: number, by: number, r: number, now: number): void {
    const { k, cols, rows, depth, born } = this, reach = r * k + RIM;
    ax *= k; ay *= k; bx *= k; by *= k; r *= k;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach)), x1 = Math.min(cols - 1, Math.ceil(Math.max(ax, bx) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach)), y1 = Math.min(rows - 1, Math.ceil(Math.max(ay, by) + reach));
    if (x1 < x0 || y1 < y0) return;
    const dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy || 1;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5 - ay;
      for (let x = x0, i = y * cols + x0; x <= x1; x++, i++) {
        const px = x + 0.5 - ax, t = clamp((px * dx + py * dy) / long, 0, 1), ox = px - dx * t, oy = py - dy * t, d2 = ox * ox + oy * oy;
        if (d2 > reach * reach) continue;
        const s = r - Math.sqrt(d2), was = depth[i];
        if (was > NEVER && s <= was - this.inset(now - born[i]) * 14) continue;
        depth[i] = s;
        born[i] = now;
      }
    }
    for (let j = y0 >> 5; j <= y1 >> 5; j++) {
      for (let i = x0 >> 5; i <= x1 >> 5; i++) {
        const tile = j * Math.ceil(cols / 32) + i;
        if (this.busy[tile] < -1e5) this.early[tile] = now;
        this.busy[tile] = now;
      }
    }
    this.paint(x0, y0, x1 + 1, y1 + 1, now);
    this.show(x0, y0, x1 + 1 - x0, y1 + 1 - y0);
  }

  age(now: number, share: number): boolean {
    const across = Math.ceil(this.cols / 32), n = this.busy.length, every = Math.max(1, Math.round(1 / share));
    let any = false;
    this.turn = (this.turn + 1) % every;
    for (let t = this.turn; t < n; t += every) {
      const since = now - this.busy[t];
      if (since > 1e5 || now - this.early[t] < this.hold) continue;
      const x0 = (t % across) * 32, y0 = Math.floor(t / across) * 32, x1 = Math.min(this.cols, x0 + 32), y1 = Math.min(this.rows, y0 + 32);
      if (since > this.hold + this.creep * 1.25) {
        this.busy[t] = -1e6;
        for (let y = y0; y < y1; y++) this.depth.fill(NEVER, y * this.cols + x0, y * this.cols + x1);
      }
      this.paint(x0, y0, x1, y1, now);
      this.show(x0, y0, x1 - x0, y1 - y0);
      any = true;
    }
    return any;
  }

  pass(now: number, share: number): boolean {
    const to = Math.min(this.rows, this.row + Math.ceil(this.rows * share));
    this.paint(0, this.row, this.cols, to, now);
    this.row = to;
    if (to < this.rows) return false;
    this.row = 0;
    this.show(0, 0, this.cols, this.rows);
    return true;
  }

  private show(x: number, y: number, w: number, h: number): void {
    if (!this.image || !this.ready) return;
    for (let j = Math.floor(y / PIECE); j * PIECE < y + h; j++) {
      for (let i = Math.floor(x / PIECE); i * PIECE < x + w; i++) {
        const at = j * this.across + i, l = Math.max(x, i * PIECE), t = Math.max(y, j * PIECE), r = Math.min(x + w, (i + 1) * PIECE), b = Math.min(y + h, (j + 1) * PIECE);
        if (this.live[at]) this.panes[at].putImageData(this.image, -i * PIECE, -j * PIECE, l, t, r - l, b - t);
      }
    }
  }

  private paint(x0: number, y0: number, x1: number, y1: number, now: number): void {
    if (!this.ready || !this.cols) return;
    if (!this.image) { this.image = new ImageData(this.cols, this.rows); this.pixels = new Uint32Array(this.image.data.buffer); }
    const { cols, wide, cover, depth, born, alpha, tint, drops, pixels, hold, creep } = this;
    for (let y = y0; y < y1; y++) {
      const j = Math.floor(y / GRID), fy = y / GRID - j, line = (y & MASK) * SHEET;
      for (let g = Math.floor(x0 / GRID); g * GRID < x1; g++) {
        const at = j * wide + g, left = cover[at] * (1 - fy) + cover[at + wide] * fy, right = cover[at + 1] * (1 - fy) + cover[at + wide + 1] * fy;
        const from = Math.max(x0, g * GRID), to = Math.min(x1, (g + 1) * GRID);
        if (left < 0.003 && right < 0.003) { pixels.fill(0, y * cols + from, y * cols + to); continue; }
        const rise = ((right - left) * 255) / GRID;
        let c = left * 255 + rise * (from - g * GRID);
        for (let x = from, i = y * cols + from; x < to; x++, i++, c += rise) {
          let t = drops[line + (x & MASK)], a = alpha[((c | 0) << 8) | t];
          const s = depth[i];
          if (s > -RIM) {
            const age = now - born[i], back = age > hold ? (age - hold) / creep : 0, soft = 1.1 + back * 7;
            const e = s - back * (9 + (drops[((y >> 2) & MASK) * SHEET + ((x >> 2) & MASK)] / 255) * 9), keep = back < 0.55 ? 0 : (back - 0.55) * 1.1;
            if (e >= soft) a *= keep;
            else if (e > 0) a *= keep + (1 - keep) * (1 - e / soft);
            else if (back < 1) {
              const wet = (1 - back) * (e > -1.7 ? 1 + e / 1.7 : 0), dim = (1 - back) * (e > -1.7 ? 0.2 : 0.3 * (1 + (e + 1.7) / (RIM - 1.7)));
              a = Math.min(255, a * (1 - dim) + wet * (t > 118 ? 48 : 13) * (c > 150 ? 1 : c / 150));
              if (wet > 0.4) t = Math.max(t, 210);
            }
          }
          pixels[i] = (a << 24) | tint[t];
        }
      }
    }
  }
}

export function lattice(size: number, octaves: number): Float32Array {
  const out = new Float32Array(size * size), sum = Array.from({ length: octaves }, (_, o) => 0.5 ** o).reduce((a, b) => a + b, 0);
  for (let o = 0; o < octaves; o++) {
    const n = 4 << o, knots = Float32Array.from({ length: n * n }, () => Math.random());
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * n, j = Math.floor(gy), fy = smooth(gy - j), r0 = (j % n) * n, r1 = ((j + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * n, i = Math.floor(gx), fx = smooth(gx - i), a = i % n, b = (i + 1) % n;
        out[y * size + x] += (((knots[r0 + a] * (1 - fx) + knots[r0 + b] * fx) * (1 - fy) + (knots[r1 + a] * (1 - fx) + knots[r1 + b] * fx) * fy) * 0.5 ** o) / sum;
      }
    }
  }
  let low = 1, high = 0;
  for (const v of out) { if (v < low) low = v; if (v > high) high = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - low) / (high - low);
  return out;
}

export function sample(from: Float32Array, size: number, x: number, y: number): number {
  const gx = (x - Math.floor(x)) * size, gy = (y - Math.floor(y)) * size, i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, a = i % size, b = (i + 1) % size, r0 = (j % size) * size, r1 = ((j + 1) % size) * size;
  return (from[r0 + a] * (1 - fx) + from[r0 + b] * fx) * (1 - fy) + (from[r1 + a] * (1 - fx) + from[r1 + b] * fx) * fy;
}

export function rgb(ctx: CanvasRenderingContext2D, colour: string): number[] {
  ctx.fillStyle = '#000000';
  ctx.fillStyle = colour;
  const hex = String(ctx.fillStyle);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
}

export function beadArt(body: string, shade: string, glint: string, r: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), size = Math.ceil(r * 2 + 6), mid = size / 2;
  c.width = c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.beginPath();
  g.arc(mid, mid, r, 0, TAU);
  g.save();
  g.clip();
  g.fillStyle = body;
  g.globalAlpha = 0.74;
  g.fillRect(0, 0, size, size);
  const low = g.createRadialGradient(mid - r * 0.25, mid - r * 0.5, r * 0.55, mid - r * 0.1, mid - r * 0.2, r * 1.32);
  low.addColorStop(0, 'transparent');
  low.addColorStop(0.55, 'transparent');
  low.addColorStop(1, shade);
  g.globalAlpha = 0.95;
  g.fillStyle = low;
  g.fillRect(0, 0, size, size);
  g.restore();
  g.strokeStyle = shade;
  g.globalAlpha = 0.5;
  g.lineWidth = Math.max(1, r * 0.09);
  g.stroke();
  g.fillStyle = glint;
  g.globalAlpha = 0.95;
  g.beginPath();
  g.ellipse(mid - r * 0.36, mid - r * 0.42, r * 0.2, r * 0.13, -0.75, 0, TAU);
  g.fill();
  return c;
}
