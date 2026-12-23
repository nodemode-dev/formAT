import { clamp, type Ctx, type Paint } from './scene';

const PITCH = 3;
const REPOSE = 1.15;

export class Drift {
  h = new Float32Array(2);
  cap = new Float32Array(2);
  x = 0;
  base = 0;
  width = PITCH;
  pitch = PITCH;
  private slack = new Float32Array(2);
  private bow = new Float32Array(2);
  private readonly seed = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];

  lump(at: number): number {
    const [a, b, c, d] = this.seed;
    return clamp(0.5 + 0.27 * Math.sin(at / 118 + a) + 0.17 * Math.sin(at / 61 + b) + 0.1 * Math.sin(at / 29 + c) + 0.05 * Math.sin(at / 13 + d), 0, 1);
  }

  place(x: number, width: number, base: number, capAt: (at: number) => number): void {
    const n = Math.max(2, Math.round(width / PITCH) + 1);
    if (n !== this.h.length) {
      const next = new Float32Array(n), last = this.h.length - 1;
      for (let i = 0; i < n; i++) {
        const p = (i / (n - 1)) * last, k = Math.min(last - 1, Math.floor(p));
        next[i] = this.h[k] + (this.h[k + 1] - this.h[k]) * (p - k);
      }
      this.h = next;
      this.cap = new Float32Array(n);
      this.slack = new Float32Array(n);
      this.bow = new Float32Array(n);
    }
    this.x = x;
    this.width = width;
    this.base = base;
    this.pitch = width / (n - 1);
    for (let i = 0; i < n; i++) this.cap[i] = Math.max(0, capAt(i * this.pitch));
    for (let i = 0; i < n - 1; i++) this.slack[i] = Math.max(REPOSE * this.pitch, Math.abs(this.cap[i + 1] - this.cap[i]) * 1.1);
    for (let i = 1; i < n - 1; i++) this.bow[i] = this.cap[i - 1] - 2 * this.cap[i] + this.cap[i + 1];
  }

  holds(x: number, margin = 0): boolean { return x >= this.x - margin && x <= this.x + this.width + margin; }

  at(x: number): number {
    const p = clamp((x - this.x) / this.pitch, 0, this.h.length - 1), k = Math.min(this.h.length - 2, Math.floor(p));
    return this.h[k] + (this.h[k + 1] - this.h[k]) * (p - k);
  }

  top(x: number): number { return this.base - this.at(x); }

  limit(x: number): number { return this.cap[clamp(Math.round((x - this.x) / this.pitch), 0, this.cap.length - 1)]; }

  grow(dt: number, rate: number): void {
    for (let i = 0; i < this.h.length; i++) {
      const room = this.cap[i] - this.h[i];
      if (room > 0) this.h[i] += Math.min(room, rate * dt * (0.25 + room / this.cap[i]) * (0.45 + 1.1 * this.lump(i * this.pitch + 40)));
    }
  }

  fill(share: number): void {
    for (let i = 0; i < this.h.length; i++) this.h[i] = this.cap[i] * share;
  }

  melt(keep: number): void {
    for (let i = 0; i < this.h.length; i++) this.h[i] *= keep;
  }

  settle(dt: number): number {
    const h = this.h, n = h.length, pull = Math.min(0.24, dt * 13);
    let shed = 0;
    for (let i = 0; i < n; i++) {
      const over = h[i] - this.cap[i] * 1.35 - 2;
      if (over > 0) { const lost = over * Math.min(1, dt * 9); h[i] -= lost; shed += lost * this.pitch; }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n - 1; i++) {
        const lean = h[i] - h[i + 1], over = Math.abs(lean) - this.slack[i];
        if (over <= 0) continue;
        const move = Math.sign(lean) * over * pull;
        h[i] -= move;
        h[i + 1] += move;
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const bend = h[i - 1] - 2 * h[i] + h[i + 1] - (this.cap[i] > 0 ? this.bow[i] * Math.min(1, h[i] / this.cap[i]) : 0);
      if (Math.abs(bend) > 0.3) h[i] += bend * Math.min(0.2, dt * 9);
    }
    return shed;
  }

  carve(from: number, to: number, level: (x: number) => number): number {
    const a = Math.max(0, Math.ceil((from - this.x) / this.pitch)), b = Math.min(this.h.length - 1, Math.floor((to - this.x) / this.pitch));
    let taken = 0;
    for (let i = a; i <= b; i++) {
      const over = this.h[i] - Math.max(0, level(this.x + i * this.pitch));
      if (over > 0) { this.h[i] -= over; taken += over * this.pitch; }
    }
    return taken;
  }

  add(x: number, area: number, reach: number): void {
    const mid = (x - this.x) / this.pitch, span = Math.max(1, reach / this.pitch);
    const a = Math.max(0, Math.ceil(mid - span)), b = Math.min(this.h.length - 1, Math.floor(mid + span));
    let sum = 0;
    for (let i = a; i <= b; i++) sum += 1 - Math.abs(i - mid) / (span + 1);
    if (sum <= 0) return;
    for (let i = a; i <= b; i++) this.h[i] += (area / this.pitch) * ((1 - Math.abs(i - mid) / (span + 1)) / sum);
  }

  paint(ctx: Ctx, paint: Paint, lip: (at: number, h: number) => number): void {
    const { h, pitch, x, base } = this, n = h.length;
    const px = (i: number): number => x + i * pitch;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px(0), base + lip(0, h[0]));
    ctx.lineTo(px(0), base - h[0]);
    for (let i = 0; i < n - 1; i++) ctx.quadraticCurveTo(px(i), base - h[i], (px(i) + px(i + 1)) / 2, base - (h[i] + h[i + 1]) / 2);
    ctx.lineTo(px(n - 1), base - h[n - 1]);
    for (let i = n - 1; i >= 0; i -= 2) ctx.lineTo(px(i), base + lip(i * pitch, h[i]));
    ctx.closePath();
    ctx.fillStyle = paint.snow;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = paint.edge;
    ctx.stroke();
    ctx.clip();
    const wide = 9;
    paint.grain.forEach((grain, band) => {
      ctx.beginPath();
      ctx.moveTo(px(0), base + 40);
      for (let i = 0; i < n; i += 2) {
        const l = h[Math.max(0, i - wide)], r = h[Math.min(n - 1, i + wide)];
        const fall = (l - r) / (2 * wide * pitch), swell = this.lump(i * pitch * 0.85 + 300 + band * 14);
        const deep = h[i] * (0.66 - 1.5 * fall) - 5 + swell * 16 + band * (5 + h[i] * 0.11);
        ctx.lineTo(px(i), base - h[i] + Math.max(1.5 + band * 1.5, deep));
      }
      ctx.lineTo(px(n - 1), base + 40);
      ctx.closePath();
      ctx.fillStyle = grain;
      ctx.fill();
    });
    ctx.restore();
  }
}
