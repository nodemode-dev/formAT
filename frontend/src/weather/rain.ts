import { Pool } from './pool';
import { clamp, FORCE, TAU, type Ctx, type Force, type Paint, type Pointer, type Scene, type Stage } from './scene';

interface Drop { x: number; y: number; vx: number; vy: number; near: number }
interface Bead { x: number; y: number; vx: number; vy: number; r: number; life: number }

const REACH = 116;
const MAX_BEADS = 220;
const LANDS = 0.5;

export class Rain implements Scene {
  private stage!: Stage;
  private drops: Drop[] = [];
  private beads: Bead[] = [];
  private force: Force = FORCE.steady;
  private readonly pool = new Pool();
  private gust = 0;
  private clock = Math.random() * 100;
  private lift = 0;
  private going = false;
  private share = 1;
  private drip = 0;

  get gone(): boolean { return this.going && this.lift <= 0; }

  place(stage: Stage): void {
    const first = !this.stage;
    this.stage = stage;
    this.pool.place(stage.width, stage.height, clamp(stage.height - stage.roof.bottom - 5, 3, 26 * this.force.deep));
    this.people(first);
  }

  private people(scatter: boolean): void {
    const { width, height, empty } = this.stage;
    const want = Math.round(clamp((width * height) / 2900, 50, 420) * (empty ? 1 : 0.7) * this.force.count * this.share);
    while (this.drops.length > want) this.drops.pop();
    while (this.drops.length < want) this.drops.push(this.drop({} as Drop, scatter || this.drops.length > 0 ? Math.random() * height : -Math.random() * height));
  }

  private drop(d: Drop, y: number): Drop {
    d.near = Math.random();
    d.x = Math.random() * (this.stage.width + 220 + 70 * this.force.wind) - 120;
    d.y = y;
    d.vx = 0;
    d.vy = (700 + d.near * 620) * (0.6 + 0.4 * this.force.speed);
    return d;
  }

  tune(force: Force): void {
    if (force === this.force) return;
    this.force = force;
    if (this.stage) this.place(this.stage);
  }

  thin(): void { this.share = 0.55; this.people(true); }

  leave(): void { this.going = true; }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.pool.fill();
    this.beads = [];
    for (const d of this.drops) d.vx = -58 * (0.6 + d.near * 0.5);
  }

  step(dt: number, pointer: Pointer): void {
    const { width, height, roof } = this.stage;
    this.clock += dt;
    this.lift = clamp(this.lift + (this.going ? -dt / 0.9 : dt / 0.7), 0, 1);
    if (this.going) this.pool.drain(dt, 3);
    else this.pool.rise(dt, 0.12 * this.force.build);
    const speed = Math.hypot(pointer.vx, pointer.vy), live = pointer.inside && speed > 25;
    this.gust += ((live ? clamp(pointer.vx * 0.32, -330, 330) : 0) - this.gust) * Math.min(1, dt * (live ? 2.2 : 0.9));
    const wind = (-58 + 26 * Math.sin(this.clock * 0.17)) * Math.sqrt(this.force.wind) * this.force.speed + this.gust, surface = this.pool.surface;
    for (const d of this.drops) {
      let aim = wind * (0.6 + d.near * 0.5);
      if (pointer.inside) {
        const dx = d.x - pointer.x, dy = d.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < REACH * REACH) aim += (Math.sign(dx) || 1) * (1 - Math.sqrt(d2) / REACH) * 1250;
      }
      d.vx += (aim - d.vx) * Math.min(1, dt * 11);
      const was = d.y;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.near > LANDS && d.x > roof.left && d.x < roof.right && was <= roof.top && d.y >= roof.top) {
        this.splash(d.x, roof.top, 2 + (Math.random() * 2 | 0), 74, d.vx * 0.14);
        this.again(d);
      } else if (d.near > LANDS && d.y >= surface) {
        this.pool.poke(d.x, 130 + d.near * 170);
        if (Math.random() < 0.5) this.splash(d.x, surface, 2, 62, d.vx * 0.1);
        this.again(d);
      } else if (d.y > height + 30) this.again(d);
    }
    this.run(dt, roof.left + 4, roof.right - 4);
    this.pool.wade(pointer, (x, y, count, speed, lean) => this.splash(x, y, count, speed, lean));
    this.pool.step(dt);
    this.beads = this.beads.filter((b) => {
      b.vy += 1150 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.vy > 0 && b.y > roof.top && b.y < roof.bottom && b.x > roof.left && b.x < roof.right) return false;
      if (b.vy > 0 && b.y >= surface) { this.pool.poke(b.x, b.r > 1.5 ? 420 : 40); if (b.r > 1.5) this.splash(b.x, surface, 3, 80, 0); return false; }
      return b.life > 0 && b.x > -10 && b.x < width + 10;
    });
  }

  private again(d: Drop): void {
    if (this.going) d.y = -100000;
    else this.drop(d, -30 - Math.random() * 60);
  }

  private run(dt: number, left: number, right: number): void {
    if (this.going) return;
    this.drip -= dt;
    if (this.drip > 0) return;
    this.drip = 0.22 + Math.random() * 0.5;
    const onLeft = Math.random() < 0.5;
    this.beads.push({ x: onLeft ? left - 5 : right + 5, y: this.stage.roof.top + 12, vx: onLeft ? -14 : 14, vy: 20, r: 1.7, life: 3 });
  }

  private splash(x: number, y: number, count: number, speed: number, lean: number): void {
    for (let i = 0; i < count && this.beads.length < MAX_BEADS; i++) {
      const a = -Math.PI * (0.18 + 0.64 * Math.random()), v = speed * (0.5 + Math.random() * 0.9);
      this.beads.push({ x, y: y - 1, vx: Math.cos(a) * v + lean, vy: Math.sin(a) * v, r: 0.5 + Math.random() * 0.6, life: 0.4 });
    }
  }

  frontDue(): boolean { return true; }

  paintBack(ctx: Ctx, paint: Paint): void {
    const calm = this.stage.empty ? 1 : 0.6;
    ctx.strokeStyle = paint.rain;
    ctx.lineCap = 'round';
    for (let band = 0; band < 3; band++) {
      ctx.globalAlpha = (0.24 + band * 0.18) * calm * this.lift;
      ctx.lineWidth = 0.7 + band * 0.4;
      ctx.beginPath();
      for (const d of this.drops) {
        if (Math.min(2, Math.floor(d.near * 3)) !== band || d.y < -40) continue;
        const t = 0.015 + d.near * 0.016;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * t, d.y - d.vy * t);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    const { roof } = this.stage;
    this.pool.paint(ctx, paint, this.lift);
    ctx.strokeStyle = paint.rain;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.4 * this.lift;
    ctx.beginPath();
    ctx.moveTo(roof.left + 10, roof.top - 0.5);
    ctx.lineTo(roof.right - 10, roof.top - 0.5);
    ctx.stroke();
    ctx.fillStyle = paint.rain;
    ctx.globalAlpha = 0.8 * this.lift;
    ctx.beginPath();
    for (const b of this.beads) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, TAU); }
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
