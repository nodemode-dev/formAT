import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';

const SIZE = 17;
const NEAR = 66;
const AIR = 0.62;

export class Frog {
  private stage!: Stage;
  private x = -1;
  private from = 0;
  private to = 0;
  private hop = 0;
  private wait = 9;
  private blink = 3;
  private shut = 0;
  private croak = 5;
  private puff = 0;
  private face = -1;
  private look = { x: 0, y: 0 };
  private clock = Math.random() * 20;

  place(stage: Stage): void {
    this.stage = stage;
    if (this.x < 0) this.x = stage.width * 0.8;
    this.x = clamp(this.x, 30, Math.max(31, stage.width - 30));
    this.hop = 0;
  }

  step(dt: number, pointer: Pointer): void {
    if (!this.stage.empty) return;
    const { width, height } = this.stage;
    this.clock += dt;
    this.wait -= dt;
    this.blink -= dt;
    this.croak -= dt;
    if (this.blink < 0) { this.blink = 2.4 + Math.random() * 4; this.shut = 0.16; }
    this.shut = Math.max(0, this.shut - dt);
    if (this.croak < 0) { this.croak = 8 + Math.random() * 12; this.puff = 1; }
    this.puff = Math.max(0, this.puff - dt / 1.5);
    if (this.hop > 0) {
      this.hop -= dt / AIR;
      this.x = this.to + (this.from - this.to) * Math.max(0, this.hop);
      if (this.hop <= 0) { this.hop = 0; this.wait = Math.max(this.wait, 0.7); }
      return;
    }
    const dx = this.x - pointer.x, dy = height - SIZE * 0.6 - pointer.y, d = Math.hypot(dx, dy);
    const goal = pointer.inside ? { x: clamp(-dx / 120, -1, 1), y: clamp(-dy / 160, -1, 1) } : { x: 0, y: 0 };
    this.look.x += (goal.x - this.look.x) * Math.min(1, dt * 6);
    this.look.y += (goal.y - this.look.y) * Math.min(1, dt * 6);
    const spooked = pointer.inside && d < NEAR;
    if (!spooked && this.wait > 0) return;
    if (spooked && this.wait > 14) return;
    const way = spooked ? Math.sign(dx) || 1 : Math.random() < 0.5 ? -1 : 1, far = 70 + Math.random() * 90, x = this.x + way * far;
    this.from = this.x;
    this.to = x < 30 || x > width - 30 ? this.x - way * far : x;
    this.face = Math.sign(this.to - this.from);
    this.hop = 1;
    this.wait = 11 + Math.random() * 3;
  }

  paint(ctx: Ctx, paint: Paint, lift: number): void {
    if (!this.stage.empty) return;
    const s = SIZE, up = this.hop > 0 ? Math.sin(this.hop * Math.PI) : 0, long = up > 0 ? 1 : 0, breath = 0.03 * Math.sin(this.clock * 2.4);
    ctx.save();
    ctx.translate(this.x, this.stage.height - 1 - up * 46);
    ctx.scale(this.face, 1);
    ctx.rotate(this.hop > 0 ? (0.5 - this.hop) * 0.9 : 0);
    ctx.globalAlpha = lift;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = paint.ink('--ft-frog-deep');
    ctx.lineWidth = s * 0.24;
    ctx.beginPath();
    if (long) { ctx.moveTo(-s * 0.4, -s * 0.36); ctx.quadraticCurveTo(-s * 1.1, -s * 0.5, -s * 1.5, s * 0.05); ctx.moveTo(s * 0.36, -s * 0.3); ctx.quadraticCurveTo(s * 0.6, 0, s * 0.86, s * 0.12); }
    else { ctx.moveTo(-s * 0.36, -s * 0.44); ctx.quadraticCurveTo(-s * 1.08, -s * 0.66, -s * 0.72, -s * 0.12); ctx.lineTo(-s * 0.3, -s * 0.09); ctx.moveTo(s * 0.4, -s * 0.36); ctx.quadraticCurveTo(s * 0.34, -s * 0.14, s * 0.5, -s * 0.08); ctx.lineTo(s * 0.68, -s * 0.07); }
    ctx.stroke();
    ctx.fillStyle = paint.ink('--ft-frog');
    ctx.beginPath();
    ctx.moveTo(-s * 0.86, -s * 0.18);
    ctx.bezierCurveTo(-s * 0.8, -s * (0.82 + breath), s * 0.02, -s * (1.04 + breath), s * 0.44, -s * 0.94);
    ctx.bezierCurveTo(s * 0.94, -s * 0.86, s * 0.94, -s * 0.46, s * 0.66, -s * 0.34);
    ctx.bezierCurveTo(s * 0.34, -s * 0.06, -s * 0.5, s * 0.02, -s * 0.86, -s * 0.18);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-frog-belly');
    const throat = Math.sin(this.puff * Math.PI * 3) ** 2 * (this.puff > 0 ? 1 : 0);
    ctx.beginPath();
    ctx.moveTo(s * 0.82, -s * 0.54);
    ctx.quadraticCurveTo(s * (0.86 + 0.3 * throat), -s * (0.3 - 0.12 * throat), s * 0.44, -s * (0.18 - 0.14 * throat));
    ctx.quadraticCurveTo(s * 0.12, -s * 0.1, -s * 0.2, -s * 0.14);
    ctx.quadraticCurveTo(s * 0.32, -s * 0.42, s * 0.82, -s * 0.54);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-frog');
    ctx.beginPath();
    ctx.arc(s * 0.4, -s * 1, s * 0.24, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = paint.ink('--ft-frog-deep');
    ctx.lineWidth = 1;
    if (this.shut > 0) { ctx.beginPath(); ctx.arc(s * 0.42, -s * 1.02, s * 0.15, 0.2, Math.PI - 0.2); ctx.stroke(); }
    else {
      ctx.fillStyle = paint.ink('--ft-frog-eye');
      ctx.beginPath();
      ctx.arc(s * 0.43, -s * 1.03, s * 0.165, 0, TAU);
      ctx.fill();
      ctx.fillStyle = paint.ink('--ft-eye');
      ctx.beginPath();
      ctx.ellipse(s * (0.43 + 0.05 * this.look.x * this.face), -s * (1.03 - 0.05 * this.look.y), s * 0.1, s * 0.065, 0, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(s * 0.86, -s * 0.6);
    ctx.quadraticCurveTo(s * 0.6, -s * 0.5, s * 0.36, -s * 0.52);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
