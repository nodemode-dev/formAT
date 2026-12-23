import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb } from './tint';

interface Fish { x: number; y: number; vx: number; vy: number; school: number; dx: number; dy: number; size: number; phase: number; flip: number }
interface School { seed: number; pace: number; token: number; big: number }
interface Jelly { x: number; y: number; vx: number; vy: number; size: number; phase: number; tilt: number }
interface Bubble { x: number; y: number; vx: number; vy: number; r: number; phase: number; pop: number }
interface Kelp { x: number; tall: number; seed: number; wide: number; near: boolean; push: number }

const KNOTS = 9;
const SOFT = [1.2, 0.8, 0.42];
const SCHOOLS: ReadonlyArray<School> = [
  { seed: 1.3, pace: 1, token: 0, big: 1 },
  { seed: 5.9, pace: 0.72, token: 1, big: 1.35 },
];
const FISH = [['--ft-fish-1', '--ft-fish-1-belly'], ['--ft-fish-2', '--ft-fish-2-belly']];

export class Sea extends Basic {
  private fish: Fish[] = [];
  private jellies: Jelly[] = [];
  private bubbles: Bubble[] = [];
  private kelp: Kelp[] = [];
  private spill = 0;
  private vents: number[] = [];
  private kelpAt = '';
  private tide = 0;

  protected settle(first: boolean): void {
    const { width, height, empty } = this.stage, k = (empty ? 1 : 0.55) * this.share, many = 0.45 + 0.55 * this.force.count;
    const want = Math.round(clamp((width * height) / 21000, 10, 54) * k * many);
    while (this.fish.length > want) this.fish.pop();
    while (this.fish.length < want) {
      const school = this.fish.length % 5 < 3 ? 0 : 1, a = Math.random() * TAU, d = Math.sqrt(Math.random()), spread = school ? 74 : 96, [hx, hy] = this.head(SCHOOLS[school]);
      const dx = Math.cos(a) * d * spread * 1.5, dy = Math.sin(a) * d * spread * 0.62;
      this.fish.push({ x: hx + dx, y: hy + dy, vx: 20, vy: 0, school, dx, dy, size: (8 + Math.random() * 4) * SCHOOLS[school].big, phase: Math.random() * TAU, flip: 1 });
    }
    const drift = Math.round(clamp(width / 420, 1, 4) * (empty ? 1 : 0.5) * Math.sqrt(many));
    while (this.jellies.length > drift) this.jellies.pop();
    while (this.jellies.length < drift) { const n = this.jellies.length; this.jellies.push({ x: ((n * 0.618 + 0.12) % 1) * width, y: height * (0.2 + 0.55 * ((n * 0.382 + 0.3) % 1)), vx: 0, vy: 0, size: 17 + Math.random() * 15, phase: Math.random() * TAU, tilt: 0 }); }
    if (first || this.vents.length === 0) this.vents = Array.from({ length: 4 }, (_, i) => (i + 0.2 + Math.random() * 0.6) / 4);
    const at = `${width | 0},${height | 0},${empty}`;
    if (at === this.kelpAt) return;
    this.kelpAt = at;
    const beds = empty ? Math.round(clamp(width / 46, 10, 40)) : 0;
    this.kelp = Array.from({ length: beds }, (_, i) => {
      const u = (i + Math.random() * 0.8) / beds, edge = Math.abs(u - 0.5) * 2, near = i % 3 === 0;
      return { x: u * width, tall: (24 + 130 * edge ** 1.7) * (0.6 + Math.random() * 0.7) * clamp(height / 820, 0.6, 1.2), seed: Math.random() * TAU, wide: 3.4 + Math.random() * 3.6, near, push: 0 };
    });
  }

  private head(s: School): [number, number] {
    const { width, height, empty } = this.stage, t = this.clock * 0.055 * s.pace, y = empty ? 0.5 + 0.36 * Math.sin(t * 1.7 + s.seed * 2) : 0.42 + 0.3 * Math.sin(t * 1.7 + s.seed * 2);
    return [width * (0.5 + 0.56 * Math.sin(t + s.seed)), height * y];
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    const { width, height } = this.stage;
    for (const f of this.fish) { const [x, y] = this.head(SCHOOLS[f.school]); f.x = x + f.dx; f.y = y + f.dy; f.vx = 24 * (f.school ? -1 : 1); f.vy = 0; f.flip = Math.sign(f.vx); }
    this.bubbles = Array.from({ length: 26 }, (_, i) => this.puff(((i * 0.618) % 1) * width, ((i * 0.377 + 0.1) % 1) * height));
  }

  private puff(x: number, y: number): Bubble { return { x, y, vx: 0, vy: -20, r: 1.6 + Math.random() ** 2.2 * 7.5, phase: Math.random() * TAU, pop: 0 }; }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.8, 1.4);
    this.tide += (air.wind - this.tide) * Math.min(1, dt);
    this.swim(dt, pointer);
    this.float(dt, pointer);
    this.fizz(dt, pointer);
    for (const k of this.kelp) {
      const dx = k.x - pointer.x, over = pointer.inside && Math.abs(dx) < 60 && pointer.y > this.stage.height - k.tall - 20;
      k.push += ((over ? clamp(pointer.vx / 9, -46, 46) + Math.sign(dx || 1) * 10 : 0) - k.push) * Math.min(1, dt * (over ? 5 : 1.3));
    }
  }

  private swim(dt: number, pointer: Pointer): void {
    const { height, roof, empty } = this.stage, heads = SCHOOLS.map((s) => this.head(s)), mid = { x: (roof.left + roof.right) / 2, y: (roof.top + roof.bottom) / 2 }, pace = 0.8 + 0.2 * this.force.speed;
    for (const f of this.fish) {
      const [hx, hy] = heads[f.school], tx = hx + f.dx + 16 * Math.sin(this.clock * 0.6 + f.phase), ty = hy + f.dy + 11 * Math.sin(this.clock * 0.8 + f.phase * 1.7);
      let ax = (tx - f.x) * 0.55, ay = (ty - f.y) * 0.55, grip = 1.5;
      if (empty) {
        const ox = f.x - mid.x, oy = f.y - mid.y, rx = (roof.right - roof.left) / 2 + 26, ry = (roof.bottom - roof.top) / 2 + 40, in2 = (ox / rx) ** 2 + (oy / ry) ** 2;
        if (in2 < 1) ay += Math.sign(oy || 1) * (1 - in2) * 210;
      }
      if (pointer.inside) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy) + 1, speed = Math.hypot(pointer.vx, pointer.vy), reach = 92 + Math.min(70, speed * 0.08);
        if (d < reach) { const k = 1 - d / reach; ax += (dx / d) * k * (640 + speed * 0.7); ay += (dy / d) * k * (520 + speed * 0.5); grip = 2.6; }
      }
      f.vx += (ax - f.vx * grip * 0.6) * dt;
      f.vy += (ay - f.vy * grip * 0.8) * dt;
      const fast = Math.hypot(f.vx, f.vy), most = 260 * pace;
      if (fast > most) { f.vx *= most / fast; f.vy *= most / fast; }
      f.x += f.vx * dt * pace + this.tide * 24 * dt;
      f.y = clamp(f.y + f.vy * dt * pace, 8, height - 8);
      f.phase += dt * (0.6 + fast * 0.06);
      if (Math.abs(f.vx) > 5) f.flip += (Math.sign(f.vx) - f.flip) * Math.min(1, dt * 7);
    }
  }

  private float(dt: number, pointer: Pointer): void {
    const { width, height, roof, empty } = this.stage;
    for (const j of this.jellies) {
      j.phase += dt * 1.45;
      const beat = Math.max(0, Math.sin(j.phase)) ** 3;
      let ax = 5 * Math.sin(this.clock * 0.13 + j.size), ay = -beat * 74 + 11;
      if (pointer.inside) {
        const dx = j.x - pointer.x, dy = j.y - pointer.y, d = Math.hypot(dx, dy) + 1, reach = 80 + j.size;
        if (d < reach) { const k = 1 - d / reach; ax += (dx / d) * k * 150; ay += (dy / d) * k * 130; }
      }
      if (empty && j.y > roof.top - 70 && j.y < roof.bottom + 34 + j.size && j.x > roof.left - 40 && j.x < roof.right + 40) ax += (j.x > (roof.left + roof.right) / 2 ? 1 : -1) * 34;
      j.vx += (ax - j.vx * 0.9) * dt;
      j.vy += (ay - j.vy * 1.1) * dt;
      j.x += (j.vx + this.tide * 18) * dt;
      j.y += j.vy * dt;
      j.tilt += (clamp(j.vx * 0.018, -0.5, 0.5) - j.tilt) * Math.min(1, dt * 1.4);
      if (j.y < -j.size * 5) { j.y = height + j.size * 2; j.x = Math.random() * width; }
      else if (j.y > height + j.size * 3) j.y = height + j.size * 2;
      if (j.x < -60) j.x = width + 50; else if (j.x > width + 60) j.x = -50;
    }
  }

  private fizz(dt: number, pointer: Pointer): void {
    const { width, height, roof, empty } = this.stage, speed = Math.hypot(pointer.vx, pointer.vy);
    if (!this.going) {
      this.spill += dt * (1.4 + 4.2 * this.force.count) * (empty ? 1 : 0.6) * this.share;
      for (; this.spill > 1; this.spill--) this.bubbles.push(this.puff((Math.random() < 0.7 ? this.vents[Math.floor(Math.random() * this.vents.length)] + (Math.random() - 0.5) * 0.02 : Math.random()) * width, height + 8));
      if (pointer.inside && speed > 220 && Math.random() < dt * 16) this.bubbles.push({ ...this.puff(pointer.x + (Math.random() - 0.5) * 14, pointer.y + 4), r: 1.4 + Math.random() * 2.6 });
      if (Math.random() < dt * 0.05) this.vents[Math.floor(Math.random() * this.vents.length)] = Math.random();
    }
    for (const b of this.bubbles) {
      if (b.pop > 0) { b.pop += dt * 3.2; continue; }
      let to = -(26 + b.r * 6.4), side = 15 * Math.sin(this.clock * 2.1 + b.phase) * (0.4 + b.r / 9) + this.tide * 30;
      if (empty && b.x > roof.left && b.x < roof.right && b.y - b.r < roof.bottom + 1 && b.y > roof.top) {
        to = Math.min(0, (b.y - b.r - roof.bottom) * -6);
        b.y = Math.max(b.y, roof.bottom + b.r);
        side = (b.x > (roof.left + roof.right) / 2 ? 1 : -1) * 32;
      }
      if (pointer.inside) {
        const dx = b.x - pointer.x, dy = b.y - pointer.y, d = Math.hypot(dx, dy) + 1;
        if (d < 46) { const k = 1 - d / 46; side += (dx / d) * k * 130 + pointer.vx * 0.12 * k; to += (dy / d) * k * 90; }
      }
      b.vx += (side - b.vx) * Math.min(1, dt * 2.6);
      b.vy += (to - b.vy) * Math.min(1, dt * 2.2);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < 6 + b.r) b.pop = 0.01;
    }
    this.bubbles = this.bubbles.filter((b) => b.pop < 1).slice(-170);
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    const { width, height, empty } = this.stage, calm = this.lift * (empty ? 1 : 0.6), top = rgb(paint.ink('--ft-sea-top')), deep = rgb(paint.ink('--ft-sea-deep')), power = Number(paint.ink('--ft-sea-power'));
    const water = ctx.createLinearGradient(0, 0, 0, height);
    water.addColorStop(0, `rgba(${top},${power})`);
    water.addColorStop(0.5, `rgba(${deep},${power * 0.55})`);
    water.addColorStop(1, `rgba(${deep},${power * 0.95})`);
    ctx.globalAlpha = calm;
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, width, height);
    this.shafts(ctx, paint, calm);
    this.weed(ctx, paint, false, calm);
    for (const j of this.jellies) this.jelly(ctx, paint, j, calm * this.beside(j.x, j.size));
    for (const f of this.fish) this.swimmer(ctx, paint, f, calm * this.beside(f.x));
    this.weed(ctx, paint, true, calm);
    this.foam(ctx, paint, calm);
    ctx.globalAlpha = 1;
  }

  private shafts(ctx: Ctx, paint: Paint, calm: number): void {
    const { width, height } = this.stage, light = rgb(paint.ink('--ft-sea-light')), long = height * 0.86, fade = ctx.createLinearGradient(0, 0, 0, long);
    fade.addColorStop(0, `rgba(${light},.2)`);
    fade.addColorStop(1, `rgba(${light},0)`);
    ctx.fillStyle = fade;
    for (let i = 0; i < 6; i++) {
      const x = width * ((i + 0.5) / 6 + 0.05 * Math.sin(this.clock * 0.1 + i * 2)), w = width * (0.028 + 0.018 * Math.sin(this.clock * 0.17 + i * 1.7)), skew = height * 0.24;
      ctx.globalAlpha = calm * (0.52 + 0.4 * Math.sin(this.clock * 0.23 + i * 2.6)) * 0.46;
      for (const k of SOFT) {
        ctx.beginPath();
        ctx.moveTo(x - w * k, 0);
        ctx.lineTo(x + w * k, 0);
        ctx.lineTo(x + w * 2.8 * k - skew, long);
        ctx.lineTo(x - w * 2.4 * k - skew, long);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private weed(ctx: Ctx, paint: Paint, near: boolean, calm: number): void {
    const { height } = this.stage;
    ctx.fillStyle = paint.ink(near ? '--ft-kelp' : '--ft-kelp-far');
    ctx.globalAlpha = calm;
    ctx.beginPath();
    for (const k of this.kelp) {
      if (k.near !== near) continue;
      const left: Array<[number, number]> = [], right: Array<[number, number]> = [];
      for (let i = 0; i <= KNOTS; i++) {
        const u = i / KNOTS, sway = (13 * Math.sin(this.clock * 0.7 + k.seed - u * 2.1) + 5 * Math.sin(this.clock * 1.2 + k.seed * 2 - u * 3.4) + this.tide * 46 + k.push) * u ** 1.4 * clamp(k.tall / 90, 0.35, 1.4);
        const x = k.x + sway, y = height + 4 - u * k.tall, w = k.wide * (1 - u) ** 0.55 * (0.75 + 0.35 * Math.sin(u * 15 + k.seed));
        left.push([x - w, y]);
        right.unshift([x + w, y]);
      }
      const ring = [...left, ...right];
      ctx.moveTo(ring[0][0], ring[0][1]);
      for (let i = 1; i < ring.length - 1; i++) ctx.quadraticCurveTo(ring[i][0], ring[i][1], (ring[i][0] + ring[i + 1][0]) / 2, (ring[i][1] + ring[i + 1][1]) / 2);
      ctx.lineTo(ring[ring.length - 1][0], ring[ring.length - 1][1]);
    }
    ctx.fill();
  }

  private swimmer(ctx: Ctx, paint: Paint, f: Fish, calm: number): void {
    const [back, belly] = FISH[f.school], s = f.size, wag = Math.sin(f.phase * 2.1), turn = clamp(Math.atan2(f.vy, Math.abs(f.vx) + 20), -0.7, 0.7);
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(Math.abs(f.flip) < 0.18 ? 0.18 * (Math.sign(f.flip) || 1) : f.flip, 1);
    ctx.rotate(turn);
    ctx.globalAlpha = calm * 0.92;
    ctx.fillStyle = paint.ink(back);
    ctx.beginPath();
    ctx.moveTo(s, 0.02 * s);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.52, -s * 0.72, -s * 0.06);
    ctx.lineTo(-s * 1.24, -s * (0.36 - 0.16 * wag));
    ctx.quadraticCurveTo(-s * 1.02, 0.04 * s * wag, -s * 1.24, s * (0.36 + 0.16 * wag));
    ctx.lineTo(-s * 0.72, s * 0.08);
    ctx.quadraticCurveTo(s * 0.3, s * 0.5, s, 0.02 * s);
    ctx.fill();
    ctx.fillStyle = paint.ink(belly);
    ctx.beginPath();
    ctx.moveTo(s * 0.94, s * 0.05);
    ctx.quadraticCurveTo(s * 0.2, s * 0.46, -s * 0.66, s * 0.08);
    ctx.quadraticCurveTo(s * 0.2, s * 0.16, s * 0.94, s * 0.05);
    ctx.fill();
    ctx.fillStyle = paint.ink('--ft-fish-eye');
    ctx.beginPath();
    ctx.arc(s * 0.62, -s * 0.07, s * 0.085, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private jelly(ctx: Ctx, paint: Paint, j: Jelly, calm: number): void {
    const s = j.size, beat = Math.sin(j.phase), wide = s * (1 - 0.13 * beat), high = s * (0.86 + 0.13 * beat), tone = rgb(paint.ink('--ft-jelly')), core = rgb(paint.ink('--ft-jelly-core'));
    ctx.save();
    ctx.translate(j.x, j.y);
    ctx.rotate(j.tilt);
    const glow = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 2.7);
    glow.addColorStop(0, `rgba(${tone},.17)`);
    glow.addColorStop(1, `rgba(${tone},0)`);
    ctx.globalAlpha = calm;
    ctx.fillStyle = glow;
    ctx.fillRect(-s * 2.7, -s * 2.7, s * 5.4, s * 5.4);
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(${tone},.5)`;
    ctx.lineWidth = Math.max(0.8, s * 0.045);
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      const x = (i / 3.4) * wide * 0.9, long = s * (1.7 + 0.5 * Math.cos(i * 1.9)), wave = (u: number): number => Math.sin(j.phase * 0.8 - u * 3.2 + i) * s * 0.17 * u - j.tilt * s * u * 0.9;
      ctx.moveTo(x, high * 0.12);
      ctx.bezierCurveTo(x + wave(0.4), long * 0.36, x * 0.8 + wave(0.75), long * 0.7, x * 0.7 + wave(1.1), long);
    }
    ctx.stroke();
    ctx.lineWidth = s * 0.13;
    ctx.strokeStyle = `rgba(${core},.26)`;
    ctx.beginPath();
    for (const x of [-0.2, 0.06, 0.26]) { const w = Math.sin(j.phase * 0.7 + x * 8) * s * 0.12; ctx.moveTo(x * s, high * 0.1); ctx.quadraticCurveTo(x * s + w, s * 0.6, x * s * 0.8 - w, s * 1.15); }
    ctx.stroke();
    const bell = ctx.createLinearGradient(0, -high, 0, high * 0.3);
    bell.addColorStop(0, `rgba(${core},.8)`);
    bell.addColorStop(0.55, `rgba(${tone},.52)`);
    bell.addColorStop(1, `rgba(${tone},.3)`);
    ctx.fillStyle = bell;
    ctx.beginPath();
    ctx.moveTo(-wide, high * 0.16);
    ctx.bezierCurveTo(-wide * 1.04, -high * 0.72, -wide * 0.5, -high, 0, -high);
    ctx.bezierCurveTo(wide * 0.5, -high, wide * 1.04, -high * 0.72, wide, high * 0.16);
    for (let i = 4; i > 0; i--) { const a = -wide + (wide * 2 * (i - 1)) / 4; ctx.quadraticCurveTo(a + wide / 4, high * 0.34, a, high * 0.16); }
    ctx.fill();
    ctx.restore();
  }

  private foam(ctx: Ctx, paint: Paint, calm: number): void {
    ctx.strokeStyle = paint.ink('--ft-foam');
    ctx.fillStyle = paint.ink('--ft-foam');
    ctx.lineWidth = 1;
    for (const b of this.bubbles) {
      const r = b.r * (1 + 0.7 * b.pop);
      ctx.globalAlpha = calm * 0.72 * (1 - b.pop);
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TAU);
      ctx.stroke();
      if (b.pop > 0) continue;
      ctx.globalAlpha = calm * 0.1;
      ctx.fill();
      if (b.r < 2.4) continue;
      ctx.globalAlpha = calm * 0.85;
      ctx.beginPath();
      ctx.arc(b.x - r * 0.34, b.y - r * 0.36, r * 0.18, 0, TAU);
      ctx.fill();
    }
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
