import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';

interface Blade { x: number; high: number; lean: number; wide: number; seed: number; bend: number; far: boolean }
interface Flower { x: number; high: number; seed: number; bend: number; kind: number; size: number; seeds: number; grown: number; bare: number }
interface Seed { x: number; y: number; vx: number; vy: number; turn: number; size: number; phase: number; life: number }
interface Fly { x: number; y: number; vx: number; vy: number; tone: number; size: number; phase: number; beat: number; seat: Flower | 'roof' | null; at: number; stay: number; goal: { x: number; y: number }; face: number; scare: number }

const CLOCK = 3;
const FULL = 26;
const REGROW = 14;
const WINGS = [['--ft-wing-1', '--ft-wing-1-edge'], ['--ft-wing-2', '--ft-wing-2-edge'], ['--ft-wing-3', '--ft-wing-3-edge']];

export class Meadow extends Basic {
  private blades: Blade[] = [];
  private flowers: Flower[] = [];
  private seeds: Seed[] = [];
  private flies: Fly[] = [];
  private wind = 0;
  private drift = 0;
  private sown = '';

  protected settle(first: boolean): void {
    const { width, height, roof, empty } = this.stage, room = height - roof.bottom, tall = empty ? clamp(room * 0.42, 18, 92) : clamp(room - 4, 6, 18), at = `${width | 0},${tall | 0}`;
    if (at !== this.sown) {
      this.sown = at;
      for (const f of this.flies) if (f.seat && f.seat !== 'roof') f.seat = null;
      const n = Math.round(clamp(width / 3.3, 80, 520) * (this.share < 1 ? 0.6 : 1));
      this.blades = Array.from({ length: n }, () => {
        const x = Math.random() * width, tuft = 0.55 + 0.45 * Math.sin(x / 83 + 1) * Math.sin(x / 37 + 2), side = Math.abs(x / width - 0.5) * 2, high = tall * (0.2 + 0.4 * tuft + 0.4 * side ** 2) * (0.55 + Math.random() * 0.6);
        return { x, high, lean: (Math.random() - 0.5) * high * 0.6, wide: 0.9 + Math.random() * 1.3, seed: x / 100 + Math.random() * 0.7, bend: 0, far: Math.random() < 0.45 };
      });
      const m = empty ? Math.round(clamp(width / 46, 8, 36)) : 0;
      this.flowers = Array.from({ length: m }, (_, i) => {
        const u = (i + 0.15 + Math.random() * 0.7) / m, side = Math.abs(u - 0.5) * 2, kind = i % 4 === 1 ? CLOCK : Math.floor(Math.random() * CLOCK);
        return { x: u * width, high: tall * (kind === CLOCK ? 0.78 : 0.5) * (0.62 + 0.45 * side + Math.random() * 0.35), seed: u * 11 + Math.random(), bend: 0, kind, size: (kind === CLOCK ? 11 : 6.4) * (0.8 + Math.random() * 0.4) * clamp(tall / 70, 0.6, 1.1), seeds: FULL, grown: 1, bare: 0 };
      });
    }
    const want = Math.max(1, Math.round(clamp(width / 260, 2, 6) * (empty ? 1 : 0.4) * (0.4 + 0.6 * this.force.count) * this.share));
    while (this.flies.length > want) this.flies.pop();
    while (this.flies.length < want) this.flies.push({ x: Math.random() * width, y: height * (0.2 + 0.6 * Math.random()), vx: 0, vy: 0, tone: this.flies.length % WINGS.length, size: 12 + Math.random() * 4.5, phase: Math.random() * TAU, beat: 0, seat: null, at: 0, stay: 2 + Math.random() * 6, goal: { x: Math.random() * width, y: height * 0.5 }, face: 1, scare: 0 });
    if (first) for (let i = 0; i < 6; i++) this.seeds.push(this.loose(Math.random() * width, height * (0.15 + 0.7 * Math.random()), 0.5));
  }

  private loose(x: number, y: number, life = 1): Seed { return { x, y, vx: 0, vy: 0, turn: (Math.random() - 0.5) * 0.8, size: 5 + Math.random() * 3.6, phase: Math.random() * TAU, life }; }

  private tip(f: Flower): { x: number; y: number } {
    const sway = this.sway(f.seed, f.high) + f.bend;
    return { x: f.x + sway, y: this.stage.height - Math.sqrt(Math.max(1, f.high ** 2 - (sway * 0.8) ** 2)) };
  }

  private sway(seed: number, high: number): number {
    return high * (0.07 * Math.sin(this.clock * 0.9 + seed * 2.3) + 0.045 * Math.sin(this.clock * 1.7 + seed * 4) + 0.16 * this.wind) * Math.min(1.8, 0.6 + 0.4 * this.force.wind);
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    const { roof, empty } = this.stage;
    this.flies.forEach((f, i) => { f.scare = 0; f.beat = 0.6; if (i === 0) { f.seat = 'roof'; f.at = roof.left + (roof.right - roof.left) * 0.8; f.x = f.at; f.y = roof.top; } else if (empty) f.seat = this.flowers[(i * 7) % Math.max(1, this.flowers.length)] ?? null; });
    for (const f of this.flies) if (f.seat && f.seat !== 'roof') { const t = this.tip(f.seat); f.x = t.x; f.y = t.y - f.seat.size * 0.6; }
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.3, 1.1);
    this.wind += (air.wind + 0.35 * Math.sin(this.clock * 0.21) * Math.sqrt(this.force.wind) - this.wind) * Math.min(1, dt);
    const { width, height } = this.stage, speed = Math.hypot(pointer.vx, pointer.vy);
    for (const b of this.blades) {
      const dx = b.x - pointer.x, over = pointer.inside && Math.abs(dx) < 44 && pointer.y > height - b.high - 26;
      b.bend += ((over ? (Math.sign(dx) || 1) * (1 - Math.abs(dx) / 44) * Math.min(26, b.high * 0.7) + clamp(pointer.vx * 0.02, -14, 14) : 0) - b.bend) * Math.min(1, dt * (over ? 10 : 2.4));
    }
    for (const f of this.flowers) {
      const t = this.tip(f), dx = t.x - pointer.x, dy = t.y - pointer.y, d = Math.hypot(dx, dy), over = pointer.inside && d < 52;
      f.bend += ((over ? (Math.sign(dx) || 1) * (1 - d / 52) * f.high * 0.42 + clamp(pointer.vx * 0.03, -20, 20) : 0) - f.bend) * Math.min(1, dt * (over ? 8 : 2));
      if (f.kind !== CLOCK) continue;
      f.grown = f.seeds > 0 ? Math.min(1, f.grown + dt * 0.7) : Math.max(0, f.grown - dt * 2);
      if (f.seeds > 0 && over && speed > 130 && !this.going) { const n = Math.min(f.seeds, 1 + Math.floor(Math.random() * 5)); f.seeds -= n; for (let i = 0; i < n; i++) this.shed(f, t, pointer); }
      else if (f.seeds > 0 && f.grown === 1 && !this.going && Math.random() < dt * 0.018 * (1 + 3 * Math.abs(this.wind)) * this.force.count) { f.seeds--; this.shed(f, t, null); }
      if (f.seeds <= 0) f.bare += dt;
      if (f.bare > REGROW) { f.bare = 0; f.seeds = FULL; f.grown = 0; }
    }
    this.drift -= dt * this.force.count * this.share;
    if (this.drift < 0 && !this.going) { this.drift = 1.2 + Math.random() * 2.4; if (this.seeds.length < 40) this.seeds.push({ ...this.loose(-12, height * (0.1 + 0.7 * Math.random())), vx: 20 }); }
    const breeze = 17 + 60 * this.wind + 6 * Math.sin(this.clock * 0.3);
    for (const s of this.seeds) {
      const near = pointer.inside ? clamp(1 - Math.hypot(s.x - pointer.x, s.y - pointer.y) / 90, 0, 1) : 0;
      s.vx += (breeze + 14 * Math.sin(this.clock * 0.7 + s.phase) - s.vx) * Math.min(1, dt * 0.9) + clamp(pointer.vx, -900, 900) * near * dt * 1.6;
      s.vy += (3 + 12 * Math.sin(this.clock * 0.53 + s.phase * 2) - s.vy) * Math.min(1, dt * 0.9) + clamp(pointer.vy, -900, 900) * near * dt * 1.4;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.turn += (clamp(s.vx * 0.006, -0.7, 0.7) + 0.16 * Math.sin(this.clock * 0.9 + s.phase) - s.turn) * Math.min(1, dt * 1.6);
      s.life -= dt / 26;
      if (s.y > height - 10) s.life -= dt / 2;
    }
    this.seeds = this.seeds.filter((s) => s.life > 0 && s.x < width + 24 && s.x > -40 && s.y > -30).slice(-150);
    for (const f of this.flies) this.flutter(f, dt, pointer, speed);
  }

  private shed(f: Flower, t: { x: number; y: number }, pointer: Pointer | null): void {
    const a = Math.random() * TAU, r = f.size * 0.8, s = this.loose(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r);
    s.vx = (pointer ? clamp(pointer.vx * 0.16, -130, 130) : 18) + Math.cos(a) * 26;
    s.vy = (pointer ? clamp(pointer.vy * 0.12, -90, 60) : 0) - 24 + Math.sin(a) * 20;
    this.seeds.push(s);
  }

  private aim(f: Fly): void {
    const { width, height, roof, empty } = this.stage, die = Math.random();
    f.seat = null;
    if (die < 0.42 && this.flowers.length) { const at = this.flowers[Math.floor(Math.random() * this.flowers.length)]; if (at.kind !== CLOCK && !this.flies.some((o) => o.seat === at)) { f.seat = at; f.stay = 4 + Math.random() * 6; return; } }
    if (die < 0.58) { f.seat = 'roof'; f.at = roof.left + 24 + Math.random() * Math.max(1, roof.right - roof.left - 48); f.stay = 4 + Math.random() * 5; return; }
    f.goal = { x: width * (0.05 + 0.9 * Math.random()), y: empty ? height * (0.12 + 0.76 * Math.random()) : height * (0.1 + 0.5 * Math.random()) };
    f.stay = 3 + Math.random() * 4;
  }

  private flutter(f: Fly, dt: number, pointer: Pointer, speed: number): void {
    const { roof } = this.stage, dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy) + 1;
    f.scare = Math.max(0, f.scare - dt);
    if (pointer.inside && d < 90 && speed > 260 && f.scare < 0.4) { f.scare = 1.6; f.seat = null; f.goal = { x: f.x + (dx / d) * 260, y: f.y + (dy / d) * 200 - 70 }; f.stay = 1.6; }
    const seat = f.seat === 'roof' ? { x: f.at, y: roof.top } : f.seat ? this.tip(f.seat) : null, goal = seat ? { x: seat.x, y: seat.y - (f.seat && f.seat !== 'roof' ? f.seat.size * 0.55 : 0) } : f.goal, gx = goal.x - f.x, gy = goal.y - f.y, far = Math.hypot(gx, gy);
    if (seat && far < 5) {
      f.x += gx * Math.min(1, dt * 12);
      f.y += gy * Math.min(1, dt * 12);
      f.vx = f.vy = 0;
      f.phase += dt * 1.5;
      f.beat += ((0.5 + 0.5 * Math.sin(f.phase)) * 0.75 - f.beat) * Math.min(1, dt * 5);
      f.stay -= dt;
      if (f.stay < 0) this.aim(f);
      return;
    }
    if (!seat) { f.stay -= dt; if (f.stay < 0 || far < 24) this.aim(f); }
    f.phase += dt * (15 + 5 * f.scare);
    f.beat = 0.5 + 0.5 * Math.sin(f.phase);
    const pace = (seat && far < 60 ? 26 + far * 0.7 : 66) * (1 + 0.9 * Math.min(1, f.scare));
    f.vx += ((gx / (far + 1)) * pace + 34 * Math.sin(this.clock * 1.9 + f.size * 7) * Math.min(1, far / 60) + this.wind * 22 - f.vx) * Math.min(1, dt * 2.6);
    f.vy += ((gy / (far + 1)) * pace + 40 * Math.sin(this.clock * 2.7 + f.size * 5) * Math.min(1, far / 60) - f.vy) * Math.min(1, dt * 2.6);
    f.x += f.vx * dt;
    f.y += f.vy * dt - Math.cos(f.phase) * 16 * dt;
    if (Math.abs(f.vx) > 6) f.face += (Math.sign(f.vx) - f.face) * Math.min(1, dt * 6);
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    const calm = this.lift * (this.stage.empty ? 1 : 0.7);
    for (const far of [true, false]) {
      this.grass(ctx, paint, far);
      if (far) for (const f of this.flowers) this.flower(ctx, paint, f);
    }
    ctx.lineCap = 'round';
    for (const s of this.seeds) this.seed(ctx, paint, s, calm);
    for (const f of this.flies) if (!this.perched(f)) this.butterfly(ctx, paint, f, calm);
    ctx.globalAlpha = 1;
  }

  private grass(ctx: Ctx, paint: Paint, far: boolean): void {
    const { height } = this.stage;
    ctx.fillStyle = paint.ink(far ? '--ft-meadow-far' : '--ft-meadow');
    ctx.globalAlpha = this.lift;
    ctx.beginPath();
    for (const b of this.blades) {
      if (b.far !== far) continue;
      const reach = b.lean + this.sway(b.seed, b.high) + b.bend, y = height - Math.sqrt(Math.max(1, b.high ** 2 - (reach * 0.7) ** 2)), x = b.x + reach, mx = b.x + reach * 0.28, my = height - (height - y) * 0.58;
      ctx.moveTo(b.x - b.wide, height + 1);
      ctx.quadraticCurveTo(mx - b.wide * 0.8, my, x, y);
      ctx.quadraticCurveTo(mx + b.wide * 0.8, my, b.x + b.wide, height + 1);
    }
    ctx.fill();
  }

  private flower(ctx: Ctx, paint: Paint, f: Flower): void {
    const t = this.tip(f), { height } = this.stage, s = f.size;
    ctx.globalAlpha = this.lift;
    ctx.strokeStyle = paint.ink('--ft-stem');
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x, height + 1);
    ctx.quadraticCurveTo(f.x + (t.x - f.x) * 0.25, height - f.high * 0.6, t.x, t.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(clamp((t.x - f.x) / f.high, -0.8, 0.8));
    if (f.kind === CLOCK) this.clockHead(ctx, paint, f, s);
    else {
      const [petal, heart, count, long, wide] = ([['--ft-daisy', '--ft-daisy-heart', 11, 1, 0.25], ['--ft-poppy', '--ft-poppy-heart', 5, 0.92, 0.6], ['--ft-corn', '--ft-corn-heart', 9, 0.95, 0.27]] as const)[f.kind];
      ctx.fillStyle = paint.ink(petal);
      ctx.scale(1, 0.78);
      ctx.beginPath();
      for (let i = 0; i < count; i++) { const a = (i / count) * TAU + f.seed, cx = Math.cos(a) * s * long * 0.56, cy = Math.sin(a) * s * long * 0.56; ctx.moveTo(cx + Math.cos(a) * s * long * 0.5, cy + Math.sin(a) * s * long * 0.5); ctx.ellipse(cx, cy, s * long * 0.5, s * wide, a, 0, TAU); }
      ctx.fill();
      ctx.fillStyle = paint.ink(heart);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private clockHead(ctx: Ctx, paint: Paint, f: Flower, s: number): void {
    ctx.fillStyle = paint.ink('--ft-stem');
    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, TAU);
    ctx.fill();
    if (f.seeds <= 0) return;
    const r = s * (0.35 + 0.65 * f.grown);
    ctx.strokeStyle = ctx.fillStyle = paint.ink('--ft-fluff');
    ctx.globalAlpha = this.lift * 0.13;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = this.lift * 0.72;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let i = 0; i < f.seeds; i++) {
      const a = i * 2.399963 + f.seed, k = 0.52 + 0.48 * Math.sqrt(((i * 7) % FULL) / FULL), x = Math.cos(a) * r * k, y = Math.sin(a) * r * k;
      ctx.moveTo(Math.cos(a) * 1.8, Math.sin(a) * 1.8);
      ctx.lineTo(x, y);
      for (const o of [-0.95, -0.32, 0.32, 0.95]) { ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a + o) * r * 0.24, y + Math.sin(a + o) * r * 0.24); }
    }
    ctx.stroke();
  }

  private seed(ctx: Ctx, paint: Paint, s: Seed, calm: number): void {
    const show = calm * Math.min(1, s.life * 5);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.turn);
    ctx.strokeStyle = paint.ink('--ft-fluff');
    ctx.globalAlpha = show * 0.85;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, s.size);
    ctx.lineTo(0, 0);
    for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.34; ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a) * s.size * 0.5, Math.sin(a) * s.size * 0.42, Math.cos(a) * s.size * 0.9, Math.sin(a) * s.size * 0.62 + Math.abs(i) * 0.2); }
    ctx.stroke();
    ctx.strokeStyle = paint.ink('--ft-seed');
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, s.size * 0.92);
    ctx.lineTo(0, s.size * 1.3);
    ctx.stroke();
    ctx.restore();
  }

  private butterfly(ctx: Ctx, paint: Paint, f: Fly, calm: number): void {
    const [wing, edge] = WINGS[f.tone], s = f.size, open = 0.46 + 0.54 * (1 - f.beat), face = Math.abs(f.face) < 0.3 ? 0.3 * (Math.sign(f.face) || 1) : f.face;
    ctx.save();
    ctx.translate(f.x, f.y - (f.seat && !f.vx ? s * 0.35 : 0));
    ctx.scale(face < 0 ? -1 : 1, 1);
    ctx.rotate(clamp(f.vy * 0.004, -0.4, 0.4) - 0.28);
    for (const back of [true, false]) {
      ctx.save();
      ctx.scale(1, back ? open * 0.86 : 1);
      ctx.rotate(back ? 0.24 : 0);
      if (!back) ctx.scale(1, open);
      ctx.globalAlpha = calm * (back ? 0.62 : 1);
      ctx.fillStyle = paint.ink(edge);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 0.1, -s * 0.9, s * 1.02, -s * 1.42, s * 0.94, -s * 0.72);
      ctx.bezierCurveTo(s * 0.9, -s * 0.3, s * 0.36, -s * 0.08, 0, 0);
      ctx.bezierCurveTo(-s * 0.2, -s * 0.5, -s * 0.94, -s * 0.94, -s * 0.84, -s * 0.36);
      ctx.bezierCurveTo(-s * 0.78, 0, -s * 0.3, s * 0.06, 0, 0);
      ctx.fill();
      ctx.fillStyle = paint.ink(wing);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.05);
      ctx.bezierCurveTo(s * 0.14, -s * 0.76, s * 0.84, -s * 1.18, s * 0.78, -s * 0.68);
      ctx.bezierCurveTo(s * 0.74, -s * 0.36, s * 0.32, -s * 0.16, 0, -s * 0.05);
      ctx.bezierCurveTo(-s * 0.18, -s * 0.44, -s * 0.76, -s * 0.76, -s * 0.7, -s * 0.36);
      ctx.bezierCurveTo(-s * 0.62, -s * 0.08, -s * 0.26, -s * 0.02, 0, -s * 0.05);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = calm;
    ctx.strokeStyle = paint.ink('--ft-wing-body');
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, s * 0.05);
    ctx.lineTo(s * 0.4, -s * 0.07);
    ctx.stroke();
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(s * 0.4, -s * 0.07);
    ctx.quadraticCurveTo(s * 0.62, -s * 0.18, s * 0.72, -s * 0.44);
    ctx.moveTo(s * 0.4, -s * 0.07);
    ctx.quadraticCurveTo(s * 0.7, -s * 0.1, s * 0.86, -s * 0.28);
    ctx.stroke();
    ctx.restore();
  }

  frontDue(): boolean { return this.onlyWhile(this.flies.some((f) => this.perched(f))); }

  paintFront(ctx: Ctx, paint: Paint): void {
    for (const f of this.flies) if (this.perched(f)) this.butterfly(ctx, paint, f, this.lift);
    ctx.globalAlpha = 1;
  }

  private perched(f: Fly): boolean { return f.seat === 'roof' && f.y < this.stage.roof.top + 5; }
}
