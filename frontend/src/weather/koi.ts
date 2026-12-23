import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';

interface Fish { x: number; near: number; vx: number; vn: number; turn: number; size: number; phase: number; coat: number; goal: { x: number; near: number }; stay: number; fright: number }

const JOINTS = 9;
const SQUASH = 0.56;
const COATS: ReadonlyArray<ReadonlyArray<[number, number, string]>> = [
  [[0.12, 0.3, '--ft-koi-patch'], [0.46, 0.68, '--ft-koi-patch']],
  [[0.04, 0.2, '--ft-koi-patch'], [0.32, 0.46, '--ft-koi-dark'], [0.6, 0.8, '--ft-koi-patch']],
  [[0.02, 0.86, '--ft-koi-gold']],
];

export class Koi {
  private fish: Fish[] = [];
  private stage!: Stage;
  private depth = 0;
  private clock = Math.random() * 60;

  place(stage: Stage, depth: number): void {
    this.stage = stage;
    this.depth = depth;
    const want = stage.empty && depth > 26 ? clamp(Math.round(stage.width / 380), 2, 4) : 0;
    while (this.fish.length > want) this.fish.pop();
    while (this.fish.length < want) {
      const n = this.fish.length, x = stage.width * ((n * 0.382 + 0.24) % 1);
      this.fish.push({ x, near: 0.35 + 0.4 * Math.random(), vx: 12, vn: 0, turn: Math.random() < 0.5 ? 0 : Math.PI, size: 38 + Math.random() * 11, phase: Math.random() * TAU, coat: n % COATS.length, goal: { x, near: 0.5 }, stay: 0, fright: 0 });
    }
  }

  step(dt: number, pointer: Pointer, surface: number): void {
    const { width } = this.stage, speed = Math.hypot(pointer.vx, pointer.vy), over = pointer.inside && pointer.y > surface - 26, px = pointer.x, pn = clamp((pointer.y - surface) / Math.max(20, this.depth), 0.16, 0.86);
    this.clock += dt;
    this.fish.forEach((f, i) => {
      f.stay -= dt;
      f.fright = Math.max(0, f.fright - dt * 0.7);
      const dx = f.x - px;
      if (over && speed > 330 && Math.abs(dx) < 130 && f.fright < 0.4) { f.fright = 1; f.goal = { x: clamp(f.x + (Math.sign(dx) || 1) * (190 + Math.random() * 120), 30, width - 30), near: 0.2 + 0.6 * Math.random() }; f.stay = 2.5; }
      else if (over && speed < 60 && f.fright < 0.1 && Math.abs(dx) < 520) { const a = i * 2.1 + this.clock * 0.22; f.goal = { x: px + Math.cos(a) * 32, near: clamp(pn + Math.sin(a) * 0.24, 0.14, 0.88) }; f.stay = 1; }
      else if (f.stay < 0) { f.stay = 5 + Math.random() * 7; f.goal = { x: 40 + Math.random() * (width - 80), near: 0.2 + 0.62 * Math.random() }; }
      const gx = f.goal.x - f.x, gn = (f.goal.near - f.near) * this.depth, far = Math.hypot(gx, gn) + 0.1, pace = Math.min(far * 0.8, 24 + 170 * f.fright);
      f.vx += ((gx / far) * pace - f.vx) * Math.min(1, dt * (1.2 + 4 * f.fright));
      f.vn += ((gn / far) * pace - f.vn) * Math.min(1, dt * (1.2 + 4 * f.fright));
      f.x += f.vx * dt;
      f.near = clamp(f.near + (f.vn / this.depth) * dt, 0.12, 0.9);
      const fast = Math.hypot(f.vx, f.vn);
      if (fast > 3) { let bend = Math.atan2(f.vn / SQUASH, f.vx) - f.turn; bend = Math.atan2(Math.sin(bend), Math.cos(bend)); f.turn += clamp(bend, -3, 3) * Math.min(1, dt * (1.6 + 4 * f.fright)); }
      f.phase += dt * (1.6 + fast * 0.085);
    });
  }

  paint(ctx: Ctx, paint: Paint, line: (x: number, near: number) => number, lift: number): void {
    for (const f of this.fish) {
      const s = f.size * (0.8 + 0.3 * f.near), spine: Array<[number, number, number]> = [], wide = (u: number): number => s * 0.22 * Math.sin(Math.PI * Math.min(1, 0.14 + u * 0.9)) ** 0.7 * (1 - 0.66 * u);
      for (let i = 0; i < JOINTS; i++) { const u = i / (JOINTS - 1); spine.push([s * (0.5 - u), Math.sin(f.phase - u * 3.4) * s * 0.1 * u ** 1.3, Math.max(0.7, wide(u))]); }
      const side = (way: number, from: number, to: number): void => { for (let i = from; i !== to + Math.sign(to - from || 1); i += Math.sign(to - from || 1)) ctx.lineTo(spine[i][0], spine[i][1] + way * spine[i][2]); };
      ctx.save();
      ctx.translate(f.x, line(f.x, f.near));
      ctx.scale(1, SQUASH);
      ctx.rotate(f.turn);
      ctx.globalAlpha = lift * 0.42;
      ctx.fillStyle = paint.ink('--ft-koi');
      const [tx, ty] = spine[JOINTS - 1], flick = Math.sin(f.phase - 4) * s * 0.1;
      ctx.beginPath();
      ctx.moveTo(tx + s * 0.05, ty);
      ctx.quadraticCurveTo(tx - s * 0.16, ty - s * 0.05 + flick, tx - s * 0.36, ty - s * 0.15 + flick);
      ctx.quadraticCurveTo(tx - s * 0.22, ty + flick, tx - s * 0.34, ty + s * 0.13 + flick);
      ctx.quadraticCurveTo(tx - s * 0.14, ty + s * 0.05 + flick, tx + s * 0.05, ty);
      const flap = 0.12 * Math.sin(f.phase * 0.8);
      for (const way of [-1, 1]) { ctx.moveTo(s * 0.24, way * s * 0.12); ctx.quadraticCurveTo(s * 0.16, way * s * (0.34 + flap), s * 0.02, way * s * (0.33 + flap)); ctx.quadraticCurveTo(s * 0.04, way * s * 0.18, s * 0.1, way * s * 0.12); }
      ctx.fill();
      ctx.globalAlpha = lift * 0.82;
      ctx.beginPath();
      ctx.moveTo(s * 0.57, 0);
      side(-1, 0, JOINTS - 1);
      side(1, JOINTS - 1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.clip();
      for (const [from, to, tone] of COATS[f.coat]) {
        const a = Math.round(from * (JOINTS - 1)), b = Math.max(a + 1, Math.round(to * (JOINTS - 1)));
        ctx.fillStyle = paint.ink(tone);
        ctx.beginPath();
        ctx.moveTo(spine[a][0] + s * 0.05, spine[a][1]);
        side(-0.98, a, b);
        ctx.lineTo(spine[b][0] - s * 0.05, spine[b][1]);
        side(0.7, b, a);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
