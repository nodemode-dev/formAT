import { Pool } from './pool';
import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { Stars } from './stars';
import { rgb } from './tint';

interface Lantern { x: number; y: number; vx: number; vy: number; near: number; size: number; tilt: number; dtilt: number; phase: number; kind: number; age: number; lit: number }

const ART = 128;
const PAPERS = ['--ft-lantern-1', '--ft-lantern-2', '--ft-lantern-3'];

export class Lanterns extends Basic {
  private readonly pool = new Pool();
  private readonly stars = new Stars();
  private flock: Lantern[] = [];
  private art: HTMLCanvasElement[] = [];
  private glow: HTMLCanvasElement | null = null;
  private paint: Paint | null = null;
  private due = 0;
  private wind = 0;

  private get want(): number {
    const { width, height, empty } = this.stage;
    return Math.round(clamp((width * height) / 52000, 5, 26) * (empty ? 1 : 0.55) * (0.35 + 0.65 * this.force.count) * this.share);
  }

  protected settle(first: boolean): void {
    const { width, height, roof, empty } = this.stage;
    this.pool.place(width, height, empty ? clamp(height - roof.bottom - 40, 4, Math.min(64, height * 0.08)) : 0);
    if (first) this.pool.level = this.pool.deepest * 0.6;
    this.stars.place(width, height * 0.9, Math.round(clamp((width * height) / 15000, 16, 80) * (empty ? 1 : 0.5) * this.share));
    if (first) while (this.flock.length < this.want) this.flock.push(this.make(Math.random()));
    while (this.flock.length > this.want + 8) this.flock.shift();
  }

  private make(high: number): Lantern {
    const { width, height, empty } = this.stage, near = Math.random() ** 1.3, size = (30 + 50 * near) * (empty ? 1 : 0.78), afloat = height - this.pool.deepest - size * 0.55;
    return {
      x: (0.02 + 0.96 * Math.random()) * width, y: high >= 0 ? afloat * (1 - high) : empty ? afloat : height + size, vx: 0, vy: 0, near, size,
      tilt: 0, dtilt: 0, phase: Math.random() * TAU, kind: Math.floor(Math.random() * PAPERS.length), age: high < 0 ? 0 : 1, lit: 0,
    };
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.pool.fill();
    while (this.flock.length < this.want) this.flock.push(this.make(Math.random()));
    for (const l of this.flock) { l.age = 1; l.tilt = 0.08 * Math.sin(l.phase); }
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.8, 1.8);
    this.wind += (air.wind - this.wind) * Math.min(1, dt * 0.8);
    const { width, height, roof, empty } = this.stage, pace = 0.75 + 0.25 * this.force.speed;
    if (this.going) this.pool.drain(dt, 2.4); else this.pool.rise(dt, 0.6);
    this.pool.wade(pointer, () => undefined);
    this.pool.step(dt);
    const breeze = (6 * Math.sin(this.clock * 0.11) + 4 * Math.sin(this.clock * 0.29 + 2)) * Math.sqrt(this.force.wind) + 46 * this.wind;
    for (const l of this.flock) {
      l.age = Math.min(1, l.age + dt / 5);
      const climb = -(13 + 17 * l.near) * pace * clamp((l.age - 0.25) * 2, empty ? 0 : 1, 1), sway = 7 * Math.sin(this.clock * 0.42 + l.phase) * (0.5 + l.near);
      let ax = (breeze * (0.5 + 0.6 * l.near) + sway - l.vx) * 0.7, ay = (climb - l.vy) * 0.8;
      if (pointer.inside && !this.going) {
        const dx = l.x - pointer.x, dy = l.y - l.size * 0.1 - pointer.y, d = Math.hypot(dx, dy) + 1, reach = 70 + l.size, k = clamp(1 - d / reach, 0, 1);
        if (k > 0) {
          ax += (dx / d) * 190 * k + clamp(pointer.vx, -900, 900) * 0.55 * k;
          ay += (dy / d) * 150 * k + clamp(pointer.vy, -900, 900) * 0.4 * k;
          l.lit += (k - l.lit) * Math.min(1, dt * 4);
        }
      }
      l.lit *= Math.exp(-dt * 0.8);
      if (l.near > 0.55 && empty) {
        const half = l.size * 0.34, top = l.y - l.size * 0.5;
        if (l.x + half > roof.left && l.x - half < roof.right && top < roof.bottom + 34 && top > roof.bottom - 30) { ay += (roof.bottom + 34 - top) * 9; ax += (l.x > (roof.left + roof.right) / 2 ? 1 : -1) * 34; }
      }
      l.vx += ax * dt;
      l.vy += ay * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.dtilt += (-l.tilt * 7 + clamp(l.vx * 0.012 - ax * 0.0016, -0.6, 0.6) * 5 - l.dtilt * 1.7) * dt;
      l.tilt = clamp(l.tilt + l.dtilt * dt, -0.7, 0.7);
      if (l.x < -70) l.x += width + 140; else if (l.x > width + 70) l.x -= width + 140;
    }
    for (let i = 0; i < this.flock.length; i++) for (let j = i + 1; j < this.flock.length; j++) {
      const a = this.flock[i], b = this.flock[j];
      if (Math.abs(a.near - b.near) > 0.3) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) + 0.1, room = (a.size + b.size) * 0.46;
      if (d < room) { const k = ((room - d) / room) * 60 * dt; a.vx -= (dx / d) * k; b.vx += (dx / d) * k; a.vy -= (dy / d) * k * 0.5; b.vy += (dy / d) * k * 0.5; }
    }
    this.flock = this.flock.filter((l) => l.y > -l.size && l.y < height + 90);
    this.due -= dt;
    if (!this.going && this.flock.length < this.want && this.due < 0) { this.due = 0.5 + Math.random() * 1.6; this.flock.push(this.make(-1)); this.flock.sort((a, b) => a.near - b.near); }
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    const flame = rgb(paint.ink('--ft-lantern-glow'));
    this.glow = document.createElement('canvas');
    this.glow.width = this.glow.height = ART;
    const g = this.glow.getContext('2d') as Ctx, halo = g.createRadialGradient(ART / 2, ART / 2, 0, ART / 2, ART / 2, ART / 2);
    halo.addColorStop(0, `rgba(${flame},.42)`);
    halo.addColorStop(0.3, `rgba(${flame},.18)`);
    halo.addColorStop(0.65, `rgba(${flame},.045)`);
    halo.addColorStop(1, `rgba(${flame},0)`);
    g.fillStyle = halo;
    g.fillRect(0, 0, ART, ART);
    this.art = PAPERS.map((token) => {
      const art = document.createElement('canvas'), k = 2;
      art.width = ART * k;
      art.height = ART * 1.2 * k;
      const c = art.getContext('2d') as Ctx, paper = rgb(paint.ink(token)), core = rgb(paint.ink('--ft-lantern-core')), dark = rgb(paint.ink('--ft-lantern-edge'));
      c.scale(k, k);
      c.translate(ART / 2, 12);
      const body = (): void => {
        c.beginPath();
        c.moveTo(-27, 104);
        c.bezierCurveTo(-37, 66, -47, 44, -40, 22);
        c.bezierCurveTo(-35, 4, -18, 0, 0, 0);
        c.bezierCurveTo(18, 0, 35, 4, 40, 22);
        c.bezierCurveTo(47, 44, 37, 66, 27, 104);
        c.quadraticCurveTo(0, 111, -27, 104);
        c.closePath();
      };
      body();
      const lit = c.createRadialGradient(0, 92, 4, 0, 74, 100);
      lit.addColorStop(0, `rgb(${core})`);
      lit.addColorStop(0.24, `rgba(${core},.96)`);
      lit.addColorStop(0.55, `rgb(${paper})`);
      lit.addColorStop(1, `rgb(${dark})`);
      c.fillStyle = lit;
      c.globalAlpha = 0.95;
      c.fill();
      c.save();
      c.clip();
      c.globalAlpha = 0.24;
      c.strokeStyle = `rgb(${dark})`;
      c.lineWidth = 1.4;
      c.beginPath();
      for (const x of [-0.62, -0.2, 0.24, 0.64]) { c.moveTo(x * 26, 0); c.bezierCurveTo(x * 52, 22, x * 54, 56, x * 30, 108); }
      c.stroke();
      c.globalAlpha = 0.16;
      c.beginPath();
      for (const y of [30, 57, 82]) { c.moveTo(-50, y); c.quadraticCurveTo(0, y + 8, 50, y); }
      c.stroke();
      c.restore();
      c.globalAlpha = 0.9;
      c.strokeStyle = `rgb(${dark})`;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, 105, 27, 4.4, 0, 0, TAU);
      c.stroke();
      c.fillStyle = `rgb(${core})`;
      c.beginPath();
      c.moveTo(0, 90);
      c.bezierCurveTo(7, 98, 6, 107, 0, 107);
      c.bezierCurveTo(-6, 107, -7, 98, 0, 90);
      c.fill();
      return art;
    });
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const { height, empty } = this.stage, calm = this.lift * (empty ? 1 : 0.6);
    this.stars.draw(ctx, paint, this.clock, calm * 0.8);
    if (this.pool.level > 1) { this.pool.paint(ctx, paint, this.lift * 0.58); this.mirror(ctx); }
    for (const l of this.flock) {
      const show = calm * this.beside(l.x, l.size * 0.5) * clamp((l.y + l.size) / 90, 0, 1) * (empty ? Math.min(1, l.age * 4) : clamp((height + 40 - l.y) / 70, 0, 1)), far = 0.4 + 0.6 * l.near, warm = 0.88 + 0.06 * Math.sin(this.clock * 0.9 + l.phase) + 0.06 * Math.sin(this.clock * 0.37 + l.phase * 2) + 0.3 * l.lit;
      const halo = l.size * (2.5 + 0.5 * l.lit);
      ctx.globalAlpha = clamp(show * far * warm, 0, 1);
      if (this.glow) ctx.drawImage(this.glow, l.x - halo / 2, l.y - halo * 0.44, halo, halo);
      ctx.save();
      ctx.translate(l.x, l.y - l.size * 0.5);
      ctx.rotate(l.tilt);
      ctx.globalAlpha = clamp(show * (0.45 + 0.55 * l.near) * (0.9 + 0.1 * warm), 0, 1);
      ctx.drawImage(this.art[l.kind], -l.size * 0.5, 0, l.size, l.size * 1.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private mirror(ctx: Ctx): void {
    if (!this.glow) return;
    const { height } = this.stage, top = this.pool.surface;
    for (const l of this.flock) {
      const up = clamp(1 - (top - l.y) / (height * 0.75), 0, 1) * Math.min(1, l.age * 4);
      if (up <= 0.02) continue;
      for (let i = 0; i < 5; i++) {
        const y = this.pool.at(l.x) + 4 + (i / 5) * this.pool.level, wide = l.size * (0.5 + 0.26 * i) * (0.8 + 0.2 * Math.sin(this.clock * 1.1 + i * 1.9 + l.phase)), x = l.x + 5 * Math.sin(this.clock * 0.9 + i * 1.4 + l.phase);
        ctx.globalAlpha = this.lift * up * (0.4 + 0.6 * l.near) * (0.75 - i * 0.13);
        ctx.drawImage(this.glow, x - wide / 2, y - 3, wide, 7);
      }
    }
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
