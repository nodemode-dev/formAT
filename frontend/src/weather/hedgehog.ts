import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';

const SIZE = 25;
const NEAR = 74;

export class Hedgehog {
  private stage!: Stage;
  private x = -100;
  private y = 0;
  private way = 1;
  private out = false;
  private drawn = false;
  private wait = 6 + Math.random() * 10;
  private pause = 0;
  private curl = 0;
  private calm = 0;
  private turn = 0;
  private v = 0;
  private clock = 0;

  get shown(): boolean {
    const was = this.drawn;
    this.drawn = this.out;
    return was || this.out;
  }

  place(stage: Stage): void {
    this.stage = stage;
    if (!stage.empty) this.out = false;
  }

  pose(top: (x: number) => number): void {
    this.out = this.stage.empty;
    this.way = 1;
    this.curl = 0;
    this.x = this.stage.width * 0.22;
    this.y = top(this.x);
  }

  step(dt: number, pointer: Pointer, top: (x: number) => number, going: boolean): void {
    const { width, empty } = this.stage;
    this.clock += dt;
    if (!this.out) {
      if (!empty || going) return;
      this.wait -= dt;
      if (this.wait > 0) return;
      this.out = true;
      this.way = Math.random() < 0.5 ? 1 : -1;
      this.x = this.way > 0 ? -SIZE * 1.6 : width + SIZE * 1.6;
      this.y = top(clamp(this.x, 0, width));
      this.curl = this.turn = this.v = 0;
    }
    const dx = this.x - pointer.x, d = Math.hypot(dx, this.y - SIZE * 0.5 - pointer.y), scared = pointer.inside && d < NEAR && (Math.hypot(pointer.vx, pointer.vy) > 40 || this.curl > 0.3);
    this.calm = scared ? 2.4 : this.calm - dt;
    this.curl = clamp(this.curl + (this.calm > 0 ? dt / 0.22 : -dt / 0.7), 0, 1);
    this.pause -= dt;
    if (this.pause < -4 && Math.random() < dt * 0.3) this.pause = 1.2 + Math.random() * 1.8;
    if (this.curl > 0.5) {
      if (pointer.inside && d < SIZE * 1.5) this.v += clamp(pointer.vx, -900, 900) * dt * 2.4;
      this.v *= Math.exp(-dt * 1.5);
      this.v = clamp(this.v, -260, 260);
      this.x += this.v * dt;
      this.turn += (this.v / (SIZE * 0.62)) * dt;
    } else {
      this.v = 0;
      this.turn *= Math.exp(-dt * 8);
      if (this.curl < 0.1 && this.pause < 0) this.x += this.way * 21 * dt * (going ? 3 : 1);
    }
    this.y += (top(clamp(this.x, 0, width)) - this.y) * Math.min(1, dt * 5);
    if (this.x < -SIZE * 2.4 || this.x > width + SIZE * 2.4) { this.out = false; this.wait = 24 + Math.random() * 34; }
  }

  paint(ctx: Ctx, paint: Paint, lift: number): void {
    if (!this.out) return;
    const s = SIZE, walk = this.curl < 0.1 && this.pause < 0 ? 1 : 0, bob = walk * Math.abs(Math.sin(this.clock * 6)) * 1.1, sniff = this.pause > 0 ? Math.sin(this.clock * 9) * 0.05 : 0;
    ctx.save();
    ctx.translate(this.x, this.y + 4 - bob);
    ctx.globalAlpha = lift;
    ctx.lineCap = 'round';
    if (this.curl > 0.5) this.ball(ctx, paint, s * 0.62 * (0.94 + 0.06 * this.curl));
    else {
      ctx.scale(this.way, 1);
      const squash = 1 - 0.24 * this.curl;
      ctx.strokeStyle = paint.ink('--ft-hog-face');
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      for (const [at, off] of [[-0.42, 0], [-0.2, 2], [0.24, 1], [0.42, 3]]) { ctx.moveTo(at * s, -3); ctx.lineTo(at * s + walk * Math.sin(this.clock * 12 + off * 1.6) * 3.2, 0.6 + bob); }
      ctx.stroke();
      ctx.fillStyle = paint.ink('--ft-hog-face');
      ctx.beginPath();
      ctx.moveTo(s * 0.16, -s * 0.04);
      ctx.quadraticCurveTo(s * 0.18, -s * 0.52, s * 0.5 * squash, -s * 0.42);
      ctx.quadraticCurveTo(s * 0.74 * squash, -s * (0.3 + sniff), s * 0.98 * squash, -s * (0.2 + sniff));
      ctx.quadraticCurveTo(s * 0.84 * squash, -s * 0.02, s * 0.16, -s * 0.04);
      ctx.fill();
      ctx.fillStyle = paint.ink('--ft-eye');
      ctx.beginPath();
      ctx.arc(s * 0.98 * squash, -s * (0.21 + sniff), s * 0.07, 0, TAU);
      ctx.arc(s * 0.6 * squash, -s * 0.3, s * 0.045, 0, TAU);
      ctx.fill();
      ctx.fillStyle = paint.ink('--ft-hog');
      ctx.beginPath();
      ctx.moveTo(-s * 0.66, -s * 0.02);
      ctx.bezierCurveTo(-s * 0.82, -s * 0.66, -s * 0.2, -s * 0.88, s * 0.14, -s * 0.74);
      ctx.bezierCurveTo(s * 0.42, -s * 0.62, s * 0.44, -s * 0.3, s * 0.32, -s * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = paint.ink('--ft-hog-face');
      ctx.beginPath();
      ctx.arc(s * 0.36, -s * 0.44, s * 0.09, 0, TAU);
      ctx.fill();
      for (const [tone, wide, rows] of [['--ft-hog-spine-deep', 1.7, 0], ['--ft-hog-spine', 1, 0.5]] as const) {
        ctx.strokeStyle = paint.ink(tone);
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (let row = 0; row < 6; row++) for (let i = 0; i < 5 + row * 2; i++) {
          const a = Math.PI * (0.03 + ((i + (row % 2) * 0.5 + rows * 0.5) / (5 + row * 2)) * 0.86), r = 0.14 + row * 0.122, cx = -s * 0.15 - Math.cos(a) * s * r * 0.84, cy = -s * 0.1 - Math.sin(a) * s * r * 0.86, lean = a - 0.5;
          if (cx > s * 0.36) continue;
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - Math.cos(lean) * s * 0.17, cy - Math.sin(lean) * s * 0.17);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private ball(ctx: Ctx, paint: Paint, r: number): void {
    ctx.translate(0, -r * 0.9);
    ctx.rotate(this.turn);
    ctx.fillStyle = paint.ink('--ft-hog');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    for (const [tone, wide, off] of [['--ft-hog-spine-deep', 1.7, 0], ['--ft-hog-spine', 1, 0.12]] as const) {
      ctx.strokeStyle = paint.ink(tone);
      ctx.lineWidth = wide;
      ctx.beginPath();
      for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 9 + ring * 5; i++) { const a = (i / (9 + ring * 5)) * TAU + ring * 0.4 + off, k = r * (0.24 + ring * 0.25); ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k); ctx.lineTo(Math.cos(a + 0.24) * (k + r * 0.3), Math.sin(a + 0.24) * (k + r * 0.3)); }
      ctx.stroke();
    }
  }
}
