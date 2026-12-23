import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb, type Rgb } from './tint';

interface Stone {
  x: number; y: number; vx: number; vy: number;
  r: number; mass: number; turn: number; spin: number;
  kind: number; give: number; hits: number;
  on: number; was: number; lain: number; life: number; calm: number; asleep: boolean; past: boolean;
}
interface Far { x: number; y: number; vx: number; vy: number; near: number }
interface Chip { x: number; y: number; vx: number; vy: number; r: number; turn: number; life: number }

const GRAVITY = 2600;
const CORNER = 12;
const SLICE = 0.0085;
const FINGER = 12;
const REACH = 88;
const HARD = 520;
const ROLL = 44;
const MAX_STONES = 420;
const MAX_CHIPS = 150;
const KINDS = 7;
const TURNS = 24;
const SIZES = [3, 5.6, 10.5];
const ROOF = 1;
const GROUND = 2;

export class Hail extends Basic {
  private stones: Stone[] = [];
  private fars: Far[] = [];
  private chips: Chip[] = [];
  private wind = 0;
  private due = 0;
  private stir = 0;
  private wait = 0;
  private posed = '';
  private open = false;
  private last: { x: number; y: number } | null = null;
  private roofAt = { x: 0, y: 0, floor: 0 };
  private readonly seed = [Math.random() * TAU, Math.random() * TAU, Math.random() * TAU];
  private art: { paint: Paint; ratio: number; hail: Rgb; shade: Rgb; sheets: HTMLCanvasElement[]; made: Set<number> } | null = null;

  protected settle(first: boolean): void {
    const { width, height, roof, empty } = this.stage, mid = (roof.left + roof.right) / 2, was = this.roofAt;
    if (!first) {
      const shrink = !empty && this.open ? 0.72 : 1;
      for (const s of this.stones) {
        if (shrink < 1) this.size(s, s.r * shrink);
        if (s.on === ROOF) { s.x += mid - was.x; s.y += roof.top - was.y; }
        else if (s.on === GROUND) s.y += height - was.floor;
        s.x = clamp(s.x, s.r, Math.max(s.r, width - s.r));
        s.past &&= empty;
        this.rouse(s);
      }
      if (!empty) this.stones = this.stones.filter((s) => s.y < roof.top || s.x < roof.left || s.x > roof.right);
    }
    this.open = empty;
    this.roofAt = { x: mid, y: roof.top, floor: height };
    const want = Math.round(clamp((width * height) / 11500, 18, 120) * (empty ? 1 : 0.75) * this.force.count * this.share);
    while (this.fars.length > want) this.fars.pop();
    while (this.fars.length < want) this.fars.push(this.far({} as Far, first ? -Math.random() * height * 1.4 : Math.random() * height));
    this.stir = 0.6;
  }

  private get most(): number { return Math.round(MAX_STONES * this.share * clamp(0.34 + this.force.count * 0.26, 0, 1) * (this.stage.empty ? 1 : 0.62)); }

  private get pace(): number { return 0.7 + 0.3 * this.force.speed; }

  private dip(x: number): number {
    const [a, b, c] = this.seed, wave = 0.5 + 0.28 * Math.sin(x / 71 + a) + 0.17 * Math.sin(x / 38 + b) + 0.09 * Math.sin(x / 21 + c);
    return clamp(wave, 0, 1) ** 1.5 * (this.stage.empty ? 7.5 : 4) * this.force.deep;
  }

  private size(s: Stone, r: number): void {
    s.r = r;
    s.mass = r * r * r;
  }

  private grain(): number {
    const { deep } = this.force, u = Math.random(), big = Math.random() < 0.035 ? 1.45 : 1;
    return (2.1 + 4.5 * deep * u ** 2.3) * big * (this.stage.empty ? 1 : 0.72);
  }

  private stone(x: number, y: number, vx: number, vy: number, r: number): Stone {
    return { x, y, vx, vy, r, mass: r * r * r, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 16, kind: (Math.random() * KINDS) | 0, give: Math.random(), hits: 0, on: 0, was: 0, lain: 0, life: 6 + Math.random() * 11, calm: 0, asleep: false, past: false };
  }

  private far(f: Far, y: number): Far {
    f.near = Math.random();
    f.vy = (760 + f.near * 420) * this.pace;
    f.vx = this.wind * (0.6 + f.near * 0.3);
    const slip = (f.vx / f.vy) * this.stage.height;
    f.x = Math.random() * (this.stage.width + Math.abs(slip) + 40) - 20 - Math.max(0, slip);
    f.y = y;
    return f;
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    const { width, height, roof, empty } = this.stage, key = `${Math.round(width / 240)}|${empty}|${this.force.count}`;
    if (this.posed === key) return;
    this.posed = key;
    this.stones = [];
    this.chips = [];
    const lying = Math.round(this.most * 0.72), wide = roof.right - roof.left - 30;
    for (let i = 0; i < lying; i++) {
      const top = i % 5 < (empty ? 2 : 3), r = this.grain(), x = top ? roof.left + 15 + wide * (0.5 + (Math.random() - 0.5) * Math.sqrt(Math.random())) : this.hollow(r, width);
      if (!top && !empty && x > roof.left - r - 3 && x < roof.right + r + 3) continue;
      let y = (top ? roof.top : height + this.dip(x)) - r;
      for (const o of this.stones) {
        const dx = Math.abs(o.x - x), reach = (o.r + r) * 0.96;
        if (dx < reach && (o.on === ROOF) === top) y = Math.min(y, o.y - Math.sqrt(reach * reach - dx * dx));
      }
      if (y < (top ? roof.top : height) - (empty ? 24 : 12)) continue;
      const s = this.stone(x, y, 0, 0, r);
      s.on = top ? ROOF : GROUND;
      s.lain = 1;
      this.stones.push(s);
    }
    this.wind = 0;
    for (let i = 0; i < 80; i++) this.slice(SLICE);
    this.chips = [];
    this.wind = -60 * this.force.wind ** 0.8;
    for (const f of this.fars) this.far(f, Math.random() * height);
    for (let i = 0; i < 9 * this.force.count; i++) this.stones.push(this.stone(Math.random() * width, Math.random() * (roof.top - 30), this.wind, 1000, this.grain()));
  }

  private slice(h: number): void {
    for (const s of this.stones) this.move(s, h);
    this.sort();
    this.knock();
  }

  private hollow(r: number, width: number): number {
    let best = r + Math.random() * (width - 2 * r);
    for (let i = 0; i < 2; i++) { const x = r + Math.random() * (width - 2 * r); if (this.dip(x) > this.dip(best)) best = x; }
    return best;
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 0.6, 1.3);
    this.posed = '';
    const { wind, speed, count } = this.force, { width, height } = this.stage, c = this.clock;
    const gust = 1 + 0.34 * Math.sin(c * 1.15) + 0.2 * Math.sin(c * 2.7 + 1), clear = this.going ? 1 : air.clear;
    this.wind = (-46 + 22 * Math.sin(c * 0.19)) * wind ** 0.8 * speed - 580 * air.wind * gust;
    const rate = clamp((width * height) / 72000, 4, 26) * count ** 1.25 * this.share * (1 + 0.5 * Math.sin(c * 0.83) * Math.sin(c * 0.37)) * (1 + 0.35 * air.wind);
    this.due = Math.min(4, this.due + rate * dt * (1 - clear) ** 1.5);
    while (this.due >= 1) {
      this.due--;
      if (this.stones.length >= this.most * 1.3) continue;
      const vy = this.terminal(5), slip = (this.wind / vy) * height, r = this.grain();
      const s = this.stone(Math.random() * (width + Math.abs(slip)) - Math.max(0, slip), -20 - Math.random() * 40, this.wind, vy, r);
      s.past = this.stage.empty && Math.random() < 0.3;
      this.stones.push(s);
    }
    this.stream(dt, pointer, clear);
    this.sweep(pointer);
    const slices = Math.max(1, Math.ceil(dt / SLICE));
    for (let i = 0; i < slices; i++) this.slice(dt / slices);
    this.melt(dt);
    this.crumbs(dt);
    this.stir = Math.max(0, this.stir - dt);
  }

  private terminal(r: number): number { return (930 + 34 * r) * this.pace; }

  private stream(dt: number, pointer: Pointer, clear: number): void {
    const { height } = this.stage;
    for (const f of this.fars) {
      if (f.y > height + 20 || f.y < -height * 2) {
        if (!this.going && Math.random() > clear + 0.02 && Math.random() < dt * 14) this.far(f, -20 - Math.random() * 60);
        else f.y = height + 40;
        continue;
      }
      let aim = this.wind * (0.6 + f.near * 0.3);
      if (pointer.inside) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < REACH * REACH) aim += (Math.sign(dx) || 1) * (1 - Math.sqrt(d2) / REACH) * 900;
      }
      f.vx += (aim - f.vx) * Math.min(1, dt * 7);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
  }

  private move(s: Stone, h: number): void {
    const { width, roof } = this.stage;
    s.was = s.on;
    if (s.asleep) return;
    const top = s.y;
    if (s.on) {
      const mid = (roof.left + roof.right) / 2, half = (roof.right - roof.left) / 2;
      const pull = s.on === ROOF ? 74 * ((s.x - mid) / half) ** 3 + this.wind * 0.26 : (this.dip(s.x + 3) - this.dip(s.x - 3)) * GRAVITY * 0.12 + this.wind * 0.07;
      s.vx += pull * h;
      const drop = ROLL * h;
      s.vx = Math.abs(s.vx) <= drop ? 0 : (s.vx - Math.sign(s.vx) * drop) * Math.exp(-h * 0.6);
      s.lain += h;
    } else {
      s.vx += (this.wind * 0.9 - s.vx) * Math.min(1, h * (s.hits ? 0.5 : 1.6));
    }
    const vt = this.terminal(s.r), drag = s.vy > 0 ? (s.vy / vt) ** 2 : 0;
    s.vy += GRAVITY * (1 - Math.min(2, drag)) * h;
    s.x += s.vx * h;
    s.y += s.vy * h;
    s.turn += s.spin * h;
    s.on = 0;
    this.box(s, top, h);
    const floor = this.stage.height + this.dip(s.x);
    if (s.y + s.r > floor) { s.y = floor - s.r; this.meet(s, 0, -1, h, GROUND); }
    if (s.was === GROUND || s.on === GROUND) {
      if (s.x < s.r) { s.x = s.r; s.vx = Math.abs(s.vx) * 0.4; }
      else if (s.x > width - s.r) { s.x = width - s.r; s.vx = -Math.abs(s.vx) * 0.4; }
    }
    if (s.on && Math.abs(s.vx) < 5 && Math.abs(s.vy) < 40) { s.calm += h; if (s.calm > 0.4) { s.asleep = true; s.vx = s.vy = s.spin = 0; } }
    else if (!s.on || Math.abs(s.vx) > 9) s.calm = 0;
  }

  private box(s: Stone, before: number, h: number): void {
    const { roof, empty, height } = this.stage, r = s.r, low = empty ? roof.bottom : height + 60;
    if (s.past) { if (s.y > low + r) s.past = false; return; }
    if (s.y < roof.top - r || s.y > low + r || s.x < roof.left - r || s.x > roof.right + r) return;
    const cx = clamp(s.x, roof.left + CORNER, roof.right - CORNER), cy = clamp(s.y, roof.top + CORNER, low - CORNER);
    let dx = s.x - cx, dy = s.y - cy;
    if (before <= roof.top && s.y > roof.top - r && Math.abs(dx) < 0.01) { s.y = roof.top - r; this.meet(s, 0, -1, h, ROOF); return; }
    const d = Math.hypot(dx, dy);
    if (d >= CORNER + r) return;
    if (d < 0.01) {
      if (Math.min(s.x - roof.left, roof.right - s.x) < s.y - roof.top) { const side = s.x < (roof.left + roof.right) / 2 ? -1 : 1; s.x = side < 0 ? roof.left - r : roof.right + r; this.meet(s, side, 0, h, 0); }
      else { s.y = roof.top - r; this.meet(s, 0, -1, h, ROOF); }
      return;
    }
    dx /= d;
    dy /= d;
    s.x = cx + dx * (CORNER + r);
    s.y = cy + dy * (CORNER + r);
    this.meet(s, dx, dy, h, dy < -0.8 ? ROOF : 0);
  }

  private meet(s: Stone, nx: number, ny: number, h: number, on: number): void {
    const into = -(s.vx * nx + s.vy * ny), tx = -ny, ty = nx;
    let along = s.vx * tx + s.vy * ty, out = 0, grip = 1 - Math.exp(-h * 20);
    if (into > 90) {
      const off = Math.random() - 0.5;
      out = into * ((s.hits > 1 ? 0.32 : 0.41) + s.give * 0.17);
      along += off * into * (s.hits ? 0.22 : 0.34);
      s.spin += (off * into * 0.16) / s.r;
      s.hits++;
      grip = 0.35;
      if (into > HARD) this.crack(s, nx, ny, into);
    } else if (on && ny < -0.8) s.on = on;
    const roll = (5 * along + 2 * s.spin * s.r) / 7;
    along += (roll - along) * grip;
    s.spin += (roll / s.r - s.spin) * grip;
    s.vx = nx * out + tx * along;
    s.vy = ny * out + ty * along;
  }

  private crack(s: Stone, nx: number, ny: number, into: number): void {
    const n = clamp(Math.round((into * s.r) / 1700 + Math.random() * 1.5 - 0.4), 0, 7), x = s.x - nx * s.r, y = s.y - ny * s.r;
    this.shed(x, y - 0.5, n, into * 0.2, s.r);
    if (s.r < 6 || s.hits > 1 || Math.random() > 0.2) return;
    this.shed(s.x, s.y, 5, 190, s.r * 1.3);
    const r = s.r, part = this.stone(s.x + r * 0.5, s.y - r * 0.3, s.vx + 130 + Math.random() * 90, -260 - Math.random() * 120, r * 0.58);
    part.hits = 1;
    this.stones.push(part);
    this.size(s, r * 0.72);
    s.vx -= 90;
  }

  private shed(x: number, y: number, n: number, speed: number, r: number): void {
    for (let i = 0; i < n && this.chips.length < MAX_CHIPS; i++) {
      const a = -Math.PI * (0.1 + 0.8 * Math.random()), v = speed * (0.5 + Math.random());
      this.chips.push({ x, y, vx: Math.cos(a) * v * 1.25, vy: Math.sin(a) * v, r: 0.7 + Math.random() * Math.min(1.5, r * 0.16), turn: Math.random() * TAU, life: 0.3 + Math.random() * 0.35 });
    }
  }

  private crumbs(dt: number): void {
    const { roof, height } = this.stage, drag = Math.exp(-dt * 1.4);
    let n = 0;
    for (const p of this.chips) {
      const above = p.y <= roof.top;
      p.vy += 1500 * dt;
      p.vx *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.vx * dt * 0.2;
      p.life -= dt;
      const floor = above && p.x > roof.left && p.x < roof.right ? roof.top : height;
      if (p.y > floor - 1) { p.y = floor - 1; p.vy *= -0.3; p.vx *= 0.6; }
      if (p.life > 0) this.chips[n++] = p;
    }
    this.chips.length = n;
  }

  private sort(): void {
    const all = this.stones;
    for (let i = 1; i < all.length; i++) {
      const s = all[i];
      let k = i - 1;
      for (; k >= 0 && all[k].x > s.x; k--) all[k + 1] = all[k];
      all[k + 1] = s;
    }
  }

  private knock(): void {
    const all = this.stones, n = all.length;
    let wide = 0;
    for (const s of all) if (s.r > wide) wide = s.r;
    for (let i = 0; i < n; i++) {
      const a = all[i], far = a.r + wide;
      for (let k = i + 1; k < n; k++) {
        const b = all[k], dx = b.x - a.x;
        if (dx > far) break;
        if ((a.asleep && b.asleep) || a.past !== b.past) continue;
        const dy = b.y - a.y, reach = (a.r + b.r) * 0.96;
        if (dy >= reach || dy <= -reach) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach * reach) this.clash(a, b, dx, dy, Math.sqrt(d2) || 0.01, reach);
      }
    }
  }

  private clash(a: Stone, b: Stone, dx: number, dy: number, d: number, reach: number): void {
    const nx = dx / d, ny = dy / d, speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, soft = speed > -46;
    const ma = a.asleep && soft ? 0 : 1 / a.mass, mb = b.asleep && soft ? 0 : 1 / b.mass, sum = ma + mb;
    if (!sum) return;
    const over = ((reach - d) * 0.8) / sum;
    a.x -= nx * over * ma;
    a.y -= ny * over * ma;
    b.x += nx * over * mb;
    b.y += ny * over * mb;
    if (ny > 0.35 && b.was && !a.on) a.on = b.was;
    else if (ny < -0.35 && a.was && !b.on) b.on = a.was;
    if (speed >= 0) return;
    const push = (-(1 + (soft ? 0 : 0.5)) * speed) / sum;
    a.vx -= nx * push * ma;
    a.vy -= ny * push * ma;
    b.vx += nx * push * mb;
    b.vy += ny * push * mb;
    if (soft) return;
    const twist = ((b.vx - a.vx) * -ny + (b.vy - a.vy) * nx) * 0.12;
    a.spin -= twist / a.r;
    b.spin -= twist / b.r;
    this.rouse(a);
    this.rouse(b);
    if (speed < -HARD) this.shed((a.x + b.x) / 2, (a.y + b.y) / 2, 2, 130, a.r);
  }

  private rouse(s: Stone): void {
    s.asleep = false;
    s.calm = 0;
  }

  private melt(dt: number): void {
    const { height, width } = this.stage, crowd = this.stones.length / this.most, haste = crowd > 0.7 ? 1 + (crowd - 0.7) * 14 : 1;
    let n = 0, moving = false;
    for (const s of this.stones) {
      if (this.going) this.size(s, s.r * Math.exp(-dt * 2.6));
      else if (s.lain * haste > s.life) this.size(s, s.r * Math.exp(-dt * 0.55 * haste) - dt * 0.25);
      if (s.asleep) {
        s.lain += dt;
        const roof = s.on === ROOF, base = roof ? this.stage.roof.top : height + this.dip(s.x);
        if (s.y + s.r < base - 0.4) { if (Math.random() < dt * 2.5 || this.going) this.rouse(s); } else s.y = base - s.r;
      } else if (s.on) moving = true;
      if (s.r > 0.7 && s.y < height + 40 && s.x > -260 && s.x < width + 260) this.stones[n++] = s;
    }
    this.stones.length = n;
    if (moving) this.stir = Math.max(this.stir, 0.1);
  }

  private sweep(pointer: Pointer): void {
    if (!pointer.inside || this.going) { this.last = null; return; }
    if (!pointer.path.length) { this.prod(pointer.x, pointer.y, 0, 0); return; }
    for (const to of pointer.path) {
      const from = this.last ?? to, dx = to.x - from.x, dy = to.y - from.y, n = clamp(Math.ceil(Math.hypot(dx, dy) / 5), 1, 90);
      for (let i = 1; i <= n; i++) this.prod(from.x + (dx * i) / n, from.y + (dy * i) / n, pointer.vx, pointer.vy);
      this.last = { x: to.x, y: to.y };
    }
  }

  private prod(x: number, y: number, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    for (const s of this.stones) {
      const reach = s.r + (s.on ? FINGER : FINGER + 7), dx = s.x - x, dy = s.y - y;
      if (dx > reach) break;
      if (dx < -reach || dy > reach || dy < -reach || dx * dx + dy * dy > reach * reach) continue;
      this.stir = 0.4;
      if (s.on) {
        const side = Math.abs(dx) < 1.5 ? Math.sign(vx) || (s.kind & 1 ? 1 : -1) : Math.sign(dx), go = Math.max(0, vx * side) * (0.72 + 0.4 * s.give);
        s.x += side * (Math.sqrt(reach * reach - dy * dy) - Math.abs(dx));
        if (s.vx * side < go) s.vx = side * Math.min(1050, go);
        s.spin = s.vx / s.r;
        this.rouse(s);
        if (speed > 380 && Math.random() < 0.3) { s.vy = -60 - Math.random() * Math.min(300, speed * 0.24); s.on = 0; }
        continue;
      }
      const d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d, into = (s.vx - vx * 0.8) * nx + (s.vy - vy * 0.8) * ny;
      s.x = x + nx * reach;
      s.y = y + ny * reach;
      if (into >= 0) continue;
      s.vx -= nx * into * 1.42;
      s.vy -= ny * into * 1.42;
      s.spin += (nx * 900) / s.r / 8;
      s.hits = Math.max(1, s.hits);
      if (into < -HARD) this.shed(s.x - nx * s.r, s.y - ny * s.r, 2, 120, s.r);
    }
  }

  frontDue(dt: number): boolean {
    this.wait += dt;
    if (this.stir <= 0 && this.lift >= 1 && this.wait < 0.14) return false;
    this.wait = 0;
    return true;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    const calm = (this.stage.empty ? 1 : 0.62) * this.lift;
    ctx.strokeStyle = ctx.fillStyle = paint.ink('--ft-hail-shade');
    ctx.lineCap = 'round';
    for (let band = 0; band < 3; band++) {
      ctx.globalAlpha = (0.38 + band * 0.19) * calm;
      ctx.lineWidth = 1.4 + band * 0.7;
      ctx.beginPath();
      for (const f of this.fars) {
        if (Math.min(2, Math.floor(f.near * 3)) !== band || f.y < -20 || f.y > this.stage.height + 20) continue;
        const t = 0.0032 + f.near * 0.0022;
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - f.vx * t, f.y - f.vy * t);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.24 * calm;
    ctx.beginPath();
    for (const s of this.stones) {
      const v = Math.hypot(s.vx, s.vy);
      if (v < 260 || this.front(s)) continue;
      const w = (s.r * 0.86) / v, long = 0.012 + s.r * 0.0016;
      ctx.moveTo(s.x - s.vy * w, s.y + s.vx * w);
      ctx.lineTo(s.x - s.vx * long, s.y - s.vy * long);
      ctx.lineTo(s.x + s.vy * w, s.y - s.vx * w);
    }
    ctx.fill();
    this.pebbles(ctx, paint, false, this.lift * (this.stage.empty ? 1 : 0.8));
    ctx.fillStyle = paint.ink('--ft-hail');
    ctx.strokeStyle = paint.ink('--ft-hail-shade');
    ctx.lineWidth = 0.5;
    ctx.globalAlpha = 0.9 * calm;
    ctx.beginPath();
    for (const p of this.chips) {
      const r = p.r * Math.min(1, p.life * 6);
      for (let i = 0; i < 3; i++) {
        const a = p.turn + i * 2.2, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.8;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    this.pebbles(ctx, paint, true, Math.min(1, this.lift * 2));
    ctx.globalAlpha = 1;
  }

  private front(s: Stone): boolean {
    return (s.on || s.was) > 0 && (this.stage.empty || s.y - s.r > this.stage.roof.top - 13);
  }

  private pebbles(ctx: Ctx, paint: Paint, front: boolean, alpha: number): void {
    const ratio = ctx.getTransform().a, art = this.art?.paint === paint && this.art.ratio === ratio ? this.art : (this.art = this.quarry(paint, ratio));
    ctx.globalAlpha = alpha;
    for (const s of this.stones) {
      if (this.front(s) !== front || s.y < -30) continue;
      const size = s.r <= 3.6 ? 0 : s.r <= 6.6 ? 1 : 2, cell = art.sheets[size].height / KINDS, turn = ((Math.round((s.turn / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
      const key = (size * KINDS + s.kind) * TURNS + turn;
      if (!art.made.has(key)) { this.grind(art.sheets[size], cell, s.kind, turn, SIZES[size] * ratio, art.hail, art.shade); art.made.add(key); }
      const w = (cell * s.r) / (SIZES[size] * ratio);
      ctx.drawImage(art.sheets[size], turn * cell, s.kind * cell, cell, cell, s.x - w / 2, s.y - w / 2, w, w);
    }
  }

  private quarry(paint: Paint, ratio: number): NonNullable<Hail['art']> {
    const sheets = SIZES.map((r) => {
      const c = document.createElement('canvas'), cell = Math.ceil(r * ratio * 2.4) + 2;
      c.width = cell * TURNS;
      c.height = cell * KINDS;
      return c;
    });
    return { paint, ratio, hail: rgb(paint.ink('--ft-hail')), shade: rgb(paint.ink('--ft-hail-shade')), sheets, made: new Set() };
  }

  private grind(sheet: HTMLCanvasElement, cell: number, kind: number, turn: number, r: number, hail: Rgb, shade: Rgb): void {
    const ctx = sheet.getContext('2d') as CanvasRenderingContext2D, image = ctx.createImageData(cell, cell), spin = (turn / TURNS) * TAU, cos = Math.cos(spin), sin = Math.sin(spin);
    const k = kind * 1.7 + 0.6, lump = 0.045 + 0.02 * (kind % 3), ringed = kind % 3 === 0 ? 1 : kind % 3 === 1 ? 0.35 : 0, ox = 0.2 * Math.sin(k * 3), oy = 0.2 * Math.cos(k * 5), mid = (cell - 1) / 2;
    for (let y = 0, i = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++, i += 4) {
        const u = (x - mid) / r, v = (y - mid) / r, p = u * cos + v * sin, q = v * cos - u * sin, a = Math.atan2(q, p);
        const rim = 1 + lump * Math.cos(2 * a + k) + lump * 0.9 * Math.cos(3 * a + k * 2) + 0.022 * Math.cos(5 * a + k * 3), d = Math.hypot(u, v) / rim, cover = clamp((1 - d) * r + 0.5, 0, 1);
        if (!cover) continue;
        const z = Math.sqrt(Math.max(0, 1 - d * d)), bx = 0.16 * Math.sin(p * 4.1 + k) * z, by = 0.16 * Math.sin(q * 4.7 + k * 2) * z;
        const nx = u + bx * cos - by * sin, ny = v + bx * sin + by * cos, light = clamp((-0.52 * nx - 0.62 * ny + 0.59 * z) * 0.92 + 0.16, 0, 1);
        const e = Math.hypot(p - ox, q - oy), core = Math.exp(-e * e * 6), ring = ringed * 0.15 * Math.cos(e * 13) * Math.min(1, z * 1.6);
        const tone = clamp(0.1 + 0.86 * light + 0.2 * core * (0.4 + light) + ring - 0.16 * (1 - z) ** 2, 0, 1);
        const hx = nx + 0.3, hy = ny + 0.36, shine = Math.exp(-(hx * hx + hy * hy) * 26) * 0.85;
        for (let c = 0; c < 3; c++) { const base = shade[c] * (0.62 + 0.38 * Math.min(1, tone * 2.4)), body = base + (hail[c] - base) * tone; image.data[i + c] = body + (255 - body) * shine; }
        image.data[i + 3] = 255 * cover * (0.86 + 0.14 * z);
      }
    }
    ctx.putImageData(image, turn * cell, kind * cell);
  }
}
