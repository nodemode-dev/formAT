import type { Pool } from './pool';
import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';

interface Duck { x: number; y: number; v: number; tilt: number; size: number; phase: number; dip: number }

const YOUNG = 4;
const CLEAR = 30;

export class Ducks {
  private row: Duck[] = [];
  private way = 1;
  private wait = 7 + Math.random() * 12;
  private rush = 0;
  private clock = 0;
  private stage!: Stage;

  place(stage: Stage): void {
    this.stage = stage;
    if (!stage.empty) this.row = [];
  }

  private hatch(x: number, pool: Pool): void {
    const n = 2 + Math.floor(Math.random() * (YOUNG - 1));
    this.row = Array.from({ length: n + 1 }, (_, i) => ({ x: x - this.way * (i ? 34 + (i - 1) * 21 : 0), y: pool.surface, v: 0, tilt: 0, size: i ? 8.4 + Math.random() : 17, phase: Math.random() * TAU, dip: 0 }));
  }

  pose(pool: Pool): void {
    if (!this.stage.empty || pool.surface - this.stage.roof.bottom < CLEAR) { this.row = []; return; }
    this.way = -1;
    this.hatch(this.stage.width * 0.74, pool);
    for (const d of this.row) d.y = pool.at(d.x);
  }

  step(dt: number, pointer: Pointer, pool: Pool, going: boolean): void {
    const { width, roof, empty } = this.stage;
    this.clock += dt;
    if (!this.row.length) {
      if (going || !empty || pool.level < pool.deepest * 0.6 || pool.surface - roof.bottom < CLEAR) return;
      this.wait -= dt;
      if (this.wait > 0) return;
      this.way = Math.random() < 0.5 ? 1 : -1;
      this.hatch(this.way > 0 ? -30 : width + 30, pool);
    }
    const lead = this.row[0], near = pointer.inside && Math.abs(pointer.x - lead.x) < 150 && pointer.y > pool.surface - 90, speed = Math.hypot(pointer.vx, pointer.vy);
    this.rush = clamp(this.rush + (near && speed > 160 ? dt * 2.4 : -dt * 0.5), 0, 1);
    this.row.forEach((d, i) => {
      const goal = i ? this.row[i - 1].x - this.way * (i === 1 ? 32 : 19) : Infinity, off = (goal - d.x) * this.way, want = i ? clamp(off * 2.2, -8, 78) : 19 + 52 * this.rush;
      d.v += (want + (i ? 3 * Math.sin(this.clock * 1.3 + d.phase) : 0) - d.v) * Math.min(1, dt * 2);
      d.x += d.v * this.way * dt;
      const reach = d.size * 0.6;
      d.y += (pool.at(d.x) - d.y) * Math.min(1, dt * 14);
      d.tilt += (Math.atan2(pool.at(d.x + reach) - pool.at(d.x - reach), reach * 2) * 0.8 - d.tilt) * Math.min(1, dt * 9);
      d.dip = Math.max(0, d.dip - dt);
      if (i && !d.dip && this.rush < 0.1 && Math.random() < dt * 0.05) d.dip = 1.8;
      if (Math.random() < dt * (3 + d.v * 0.1)) pool.poke(d.x + this.way * d.size * 0.8, 8 + d.size * 0.5);
    });
    const last = this.row[this.row.length - 1];
    if ((this.way > 0 ? last.x > width + 30 : last.x < -30) || (going && pool.level < 3)) { this.row = []; this.wait = 45 + Math.random() * 55; }
  }

  paint(ctx: Ctx, paint: Paint, lift: number): void {
    this.row.forEach((d, i) => this.duck(ctx, paint, d, i === 0, lift));
    ctx.globalAlpha = 1;
  }

  private duck(ctx: Ctx, paint: Paint, d: Duck, grown: boolean, lift: number): void {
    const s = d.size, dive = d.dip > 0 ? Math.sin((d.dip / 1.8) * Math.PI) : 0, nod = grown ? 0.05 * Math.sin(this.clock * 3 + d.phase) * Math.min(1, d.v / 20) : 0, [body, deep] = grown ? ['--ft-duck', '--ft-duck-deep'] : ['--ft-duckling', '--ft-duckling-deep'];
    ctx.save();
    ctx.translate(d.x, d.y + s * 0.12);
    ctx.scale(this.way, 1);
    ctx.rotate(d.tilt * this.way + dive * 1.25);
    ctx.globalAlpha = lift;
    ctx.fillStyle = paint.ink(body);
    ctx.beginPath();
    ctx.moveTo(-s * 1.02, -s * 0.62);
    ctx.quadraticCurveTo(-s * 0.98, s * 0.2, -s * 0.1, s * 0.24);
    ctx.quadraticCurveTo(s * 0.88, s * 0.24, s * 0.82, -s * 0.34);
    ctx.quadraticCurveTo(s * 0.76, -s * 0.56, s * (0.72 + nod), -s * 0.78);
    ctx.lineTo(s * (0.34 + nod), -s * 0.86);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.54, -s * 0.18, -s * 0.52);
    ctx.quadraticCurveTo(-s * 0.7, -s * 0.46, -s * 1.02, -s * 0.62);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * (0.56 + nod), -s * 0.98, s * (grown ? 0.31 : 0.4), 0, TAU);
    ctx.fill();
    ctx.fillStyle = paint.ink(deep);
    ctx.beginPath();
    ctx.moveTo(-s * 0.84, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.36, -s * 0.52, s * 0.3, -s * 0.36);
    ctx.quadraticCurveTo(s * 0.16, s * 0.1, -s * 0.3, s * 0.02);
    ctx.quadraticCurveTo(-s * 0.68, -s * 0.06, -s * 0.84, -s * 0.4);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-duck-bill');
    ctx.beginPath();
    ctx.moveTo(s * (0.82 + nod), -s * 1.08);
    ctx.quadraticCurveTo(s * (1.1 + nod), -s * 1.02, s * (1.18 + nod), -s * 0.9);
    ctx.quadraticCurveTo(s * (1 + nod), -s * 0.84, s * (0.8 + nod), -s * 0.88);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-eye');
    ctx.beginPath();
    ctx.arc(s * (0.66 + nod), -s * 1.04, s * 0.06 + 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
