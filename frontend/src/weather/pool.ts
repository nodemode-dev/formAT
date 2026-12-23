import { clamp, type Ctx, type Paint, type Pointer } from './scene';

const CELL = 4;
const TENSION = 190;

export type Splash = (x: number, y: number, count: number, speed: number, lean: number) => void;

export class Pool {
  level = 0;
  deepest = 0;
  private eta = new Float32Array(2);
  private vel = new Float32Array(2);
  private width = CELL;
  private height = 0;
  private clock = Math.random() * 100;
  private last: { x: number; y: number } | null = null;

  place(width: number, height: number, deepest: number): void {
    const n = Math.max(4, Math.ceil(width / CELL) + 2);
    if (n !== this.eta.length) { this.eta = new Float32Array(n); this.vel = new Float32Array(n); }
    this.width = width;
    this.height = height;
    this.deepest = deepest;
  }

  get surface(): number { return this.height - this.level; }

  fill(): void {
    this.level = this.deepest;
    this.eta.fill(0);
    this.vel.fill(0);
  }

  rise(dt: number, rate: number): void { this.level += (this.deepest - this.level) * Math.min(1, dt * rate); }

  drain(dt: number, rate: number): void { this.level -= this.level * Math.min(1, dt * rate); }

  at(x: number): number {
    const p = clamp(x / CELL, 0, this.eta.length - 1.001), i = Math.floor(p);
    return this.y(i) + (this.y(i + 1) - this.y(i)) * (p - i);
  }

  slope(x: number, reach = 10): number { return (this.at(x + reach) - this.at(x - reach)) / (2 * reach); }

  poke(x: number, force: number): void {
    const i = Math.round(x / CELL);
    if (i > 0 && i < this.vel.length - 1) { this.vel[i] -= force; this.vel[i - 1] += force * 0.4; this.vel[i + 1] += force * 0.4; }
  }

  heave(x: number, wide: number, force: number): void {
    const mid = x / CELL, r = wide / CELL, to = Math.min(this.vel.length - 2, Math.floor(mid + r * 2));
    for (let i = Math.max(1, Math.ceil(mid - r * 2)); i <= to; i++) this.vel[i] += force * Math.exp(-(((i - mid) / r) ** 2));
  }

  wade(pointer: Pointer, splash: Splash): void {
    if (!pointer.inside) { this.last = null; return; }
    for (const to of pointer.path) {
      const from = this.last ?? to, dx = to.x - from.x;
      if (to.y > this.surface - 14 && Math.abs(dx) > 0.5) {
        const n = clamp(Math.ceil(Math.abs(dx) / CELL), 1, 80);
        for (let k = 1; k <= n; k++) {
          const i = Math.round((from.x + (dx * k) / n) / CELL), kick = clamp(Math.abs(pointer.vx) * 0.16, 10, 150);
          if (i > 1 && i < this.vel.length - 2) { this.vel[i] -= kick; this.vel[i + Math.sign(dx)] += kick * 0.8; }
        }
        if (Math.random() < 0.6) splash(to.x, this.surface, 3, 60 + Math.min(150, Math.abs(pointer.vx) * 0.12), clamp(pointer.vx * 0.12, -120, 120));
      }
      this.last = { x: to.x, y: to.y };
    }
  }

  step(dt: number): void {
    this.clock += dt;
    const { eta, vel } = this, n = eta.length, turns = Math.max(1, Math.ceil(dt / 0.0125)), h = dt / turns, k = (TENSION / CELL) ** 2, calm = Math.exp(-h * 1.7), high = Math.max(2, this.level * 0.62);
    for (let t = 0; t < turns; t++) {
      for (let i = 1; i < n - 1; i++) vel[i] = (vel[i] + (k * (eta[i - 1] - 2 * eta[i] + eta[i + 1]) - 9 * eta[i]) * h) * calm;
      for (let i = 1; i < n - 1; i++) eta[i] = clamp(eta[i] + vel[i] * h, -high, high);
      eta[0] = eta[1];
      eta[n - 1] = eta[n - 2];
    }
  }

  private y(i: number): number {
    return this.surface + this.eta[i] + Math.min(1, this.level / 16) * (1.7 * Math.sin((i * CELL) / 74 + this.clock * 1.05) + Math.sin((i * CELL) / 33 - this.clock * 1.6));
  }

  private line(ctx: Ctx): void {
    ctx.moveTo(0, this.y(0));
    for (let i = 0; i < this.eta.length - 1; i++) ctx.quadraticCurveTo(i * CELL, this.y(i), (i + 0.5) * CELL, (this.y(i) + this.y(i + 1)) / 2);
  }

  paint(ctx: Ctx, paint: Paint, lift: number): void {
    const { width, height } = this, deep = ctx.createLinearGradient(0, this.surface - 3, 0, height + 1);
    deep.addColorStop(0, paint.water);
    deep.addColorStop(1, paint.deep);
    ctx.fillStyle = deep;
    ctx.globalAlpha = 0.5 * lift;
    ctx.beginPath();
    this.line(ctx);
    ctx.lineTo(width, height + 2);
    ctx.lineTo(0, height + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = paint.rain;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.7 * lift * Math.min(1, this.level / 3);
    ctx.beginPath();
    this.line(ctx);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  shine(ctx: Ctx, light: string, none: string, x: number, reach: number, alpha: number): void {
    if (alpha < 0.01) return;
    const from = clamp(Math.floor((x - reach) / CELL), 0, this.eta.length - 1), to = clamp(Math.ceil((x + reach) / CELL), 0, this.eta.length - 1), glow = ctx.createLinearGradient(x - reach, 0, x + reach, 0);
    glow.addColorStop(0, none);
    glow.addColorStop(0.5, light);
    glow.addColorStop(1, none);
    ctx.strokeStyle = glow;
    ctx.lineCap = 'butt';
    for (const [down, thick, share] of [[0, 1.4, 1], [3.4, 5, 0.3], [9, 7, 0.14]]) {
      ctx.globalAlpha = alpha * share;
      ctx.lineWidth = thick;
      ctx.beginPath();
      for (let i = from; i <= to; i++) ctx.lineTo(i * CELL, this.y(i) + down);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
