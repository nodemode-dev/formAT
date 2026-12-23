import { Drift } from './drift';
import { Icicles } from './icicles';
import { clamp, FORCE, TAU, type Air, type Box, type Ctx, type Force, type Paint, type Pointer, type Scene, type Stage } from './scene';
import { Bits, paintBall, Snowman } from './snowman';
import { Tracks } from './tracks';

interface Flake { x: number; y: number; vx: number; vy: number; r: number; near: number; phase: number }
interface Puff { x: number; y: number; vx: number; vy: number; r: number; life: number }
interface Ball { x: number; y: number; vx: number; vy: number; r: number; turn: number; idle: number; pushed: boolean; held: boolean; bumps: number; tough: number; free: number; press: number; doomed: number }
interface Lump { x: number; y: number; vx: number; vy: number; r: number; turn: number; spin: number }

const GRAVITY = 1500;
const FINGER = 9;
const TRACK = 3.2;
const PACK = 0.24;
const SEED_R = 3.5;
const REACH = 140;
const MAX_BALLS = 5;
const MAX_PUFFS = 220;
const MAX_LUMPS = 70;
const SMASH = 820;
const LANDS = 0.45;
const RISES = 70;
const STANDS = 17;
const MARGIN = 74;

const round = (d: number, r: number): number => (d >= r ? 1 : d <= 0 ? 0 : Math.sqrt(1 - (1 - d / r) ** 2));

export class Snow implements Scene {
  private stage!: Stage;
  private roof = new Drift();
  private ground = new Drift();
  private flakes: Flake[] = [];
  private puffs: Puff[] = [];
  private balls: Ball[] = [];
  private lumps: Lump[] = [];
  private force: Force = FORCE.steady;
  private clock = Math.random() * 100;
  private gust = 0;
  private lift = 0;
  private going = false;
  private share = 1;
  private stir = 0;
  private wait = 0;
  private limit = 40;
  private last: { x: number; y: number } | null = null;
  private men: Snowman[] = [];
  private posed = false;
  private hand: Ball | null = null;
  private lifted = 0;
  private grip = 0;
  private hover = 0;
  private rising = 0;
  private breeze = 0;
  private clear = 0;
  private odd = false;
  private readonly bits = new Bits();
  private readonly ice = new Icicles();
  private readonly tracks = new Tracks();
  private readonly puff = (x: number, y: number, count: number, speed: number): void => this.spray(x, y, count, speed);

  get gone(): boolean { return this.going && this.lift <= 0; }

  place(stage: Stage): void {
    const was = this.stage, first = !was;
    this.stage = stage;
    const { width, height, roof, empty, chip } = stage, wide = roof.right - roof.left + 6;
    const roofCap = Math.min(empty ? (chip ? 52 : 88 * this.force.deep) : 13, chip ? 52 : 100, Math.max(0, roof.top - 48)), curve = Math.min(52, roofCap * 0.75);
    this.limit = empty ? 38 : 13;
    this.roof.place(roof.left - 3, wide, roof.top, (at) => roofCap * (0.42 + 0.58 * this.roof.lump(at)) * round(Math.min(at, wide - at) + 0.8, curve));
    const under = Math.max(0, height - roof.bottom - 9), tall = Math.min(150, height * 0.17) * this.force.deep;
    const gutter = Math.max(0, Math.min(roof.left, width - roof.right)), side = Math.min(tall * 0.75, gutter * 0.5), bank = Math.max(6, gutter * 0.5);
    this.ground.place(0, width, height, (at) => {
      const past = at < roof.left ? roof.left - at : at > roof.right ? at - roof.right : 0;
      const shape = 0.34 + 0.66 * this.ground.lump(at * 0.62);
      if (empty) return Math.min(tall * shape, Math.max(under, past ? tall : 0));
      return past ? side * shape * round(past - 2, bank) + 2 : Math.min(3, under);
    });
    for (const b of this.balls) { b.x = clamp(b.x, b.r, width - b.r); if (b.y > height) b.y = height - b.r; if (b.r > this.limit * b.tough) this.shatter(b); }
    this.balls = this.balls.filter((b) => b.r > 0);
    if (was && was.empty !== empty) this.hand = null;
    this.men.forEach((m, i) => this.stand(m, i, was));
    this.ice.place(stage);
    this.tracks.place(stage);
    this.people(first);
    this.stir = 0.6;
  }

  private stand(m: Snowman, at: number, was?: Stage): void {
    const { width, roof, empty } = this.stage, turned = !!was && was.empty !== empty;
    let x = m.x;
    if (was && m.high && empty) x = roof.left + ((x - was.roof.left) / Math.max(1, was.roof.right - was.roof.left)) * (roof.right - roof.left);
    else if (was) x *= width / was.width;
    if (!empty) m.high = false;
    const spot = this.spot(x, m.high, m.base.want), hid = m.away;
    m.away = !spot || (!empty && at > 0);
    if (!spot || m.away) return;
    m.place(spot.x, spot.want, spot.room, turned || hid ? 'rise' : 'set');
    if (turned || hid || was) m.settleOn(m.high ? this.roof : this.ground);
  }

  private spot(x: number, high: boolean, r: number): { x: number; want: number; room: number } | null {
    const { width, height, roof, empty, chip } = this.stage;
    if (empty && high) {
      const room = chip ? 84 : clamp(roof.top - 24, 0, 196), edge = r * 0.9;
      return room < 60 ? null : { x: clamp(x, roof.left + edge, roof.right - edge), want: clamp(r, 20, 38), room };
    }
    if (empty) {
      const at = clamp(x, r * 1.7, width - r * 1.7), under = at > roof.left - 62 && at < roof.right + 62;
      const room = under ? height - roof.bottom - 10 - this.ground.limit(at) : height * 0.6;
      return room < 60 ? null : { x: at, want: clamp(r, 26, 38), room };
    }
    const left = roof.left, right = width - roof.right;
    if (Math.max(left, right) < MARGIN) return null;
    const onLeft = left < MARGIN ? false : right < MARGIN ? true : x < width / 2, half = Math.min(MARGIN * 0.8, (onLeft ? left : right) / 2);
    return { x: onLeft ? clamp(x, half, roof.left - half) : clamp(x, roof.right + half, width - half), want: STANDS, room: height * 0.3 };
  }

  private people(scatter: boolean): void {
    const { width, height, empty } = this.stage;
    const want = Math.round(clamp((width * height) / 4600, 40, 280) * (empty ? 1 : 0.7) * this.force.count * this.share);
    while (this.flakes.length > want) this.flakes.pop();
    while (this.flakes.length < want) this.flakes.push(this.flake({} as Flake, scatter || this.flakes.length > 0 ? Math.random() * height : -Math.random() * height));
  }

  private flake(f: Flake, y: number): Flake {
    f.near = Math.random() ** 1.4;
    f.r = 0.7 + f.near * 1.45;
    f.x = Math.random() * (this.stage.width + 80) - 40;
    f.y = y;
    f.vx = 0;
    f.vy = 24 + f.near * 46;
    f.phase = Math.random() * TAU;
    return f;
  }

  tune(force: Force): void {
    if (force === this.force) return;
    this.force = force;
    if (this.stage) this.place(this.stage);
  }

  thin(): void { this.share = 0.55; this.people(true); }

  leave(): void { this.going = true; this.hand = null; this.ice.close(); }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.roof.fill(0.8);
    this.ground.fill(0.8);
    this.balls = [];
    this.lumps = [];
    this.puffs = [];
    this.hand = null;
    this.bits.clear();
    if (!this.men.length) {
      this.posed = true;
      const m = new Snowman({ x: this.stage.width * 0.17, y: 0, r: 34, turn: 0.4, bumps: 1 }, false);
      for (const r of [25, 18.5]) m.add({ x: 0, y: 0, r, turn: r, bumps: r });
      this.men.push(m);
      this.stand(m, 0);
    }
    for (const m of this.men) { m.settleOn(m.high ? this.roof : this.ground); m.finish(); }
    this.ice.place(this.stage);
    this.ice.finish();
    this.tracks.pose(this.ground);
  }

  private unpose(): void {
    this.posed = false;
    this.men = [];
    this.tracks.clear();
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    const { roof } = this.stage;
    if (this.posed) this.unpose();
    this.clear = this.going ? 0 : clamp(air.clear, 0, 1);
    this.clock += dt;
    this.lift = clamp(this.lift + (this.going ? -dt / 1.3 : dt / 0.9), 0, 1);
    if (this.going) {
      this.roof.melt(Math.exp(-dt * 3.2));
      this.ground.melt(Math.exp(-dt * 3.2));
      for (const b of this.balls) b.r *= Math.exp(-dt * 2.6);
      this.stir = 0.2;
    } else {
      const falls = this.force.build * (1 - 0.9 * this.clear);
      this.roof.grow(dt, (this.stage.empty ? 1.25 : 0.7) * falls);
      this.ground.grow(dt, 1.5 * falls);
      this.ice.step(dt, falls, (x) => this.ground.top(x), this.puff);
      this.tracks.step(dt, pointer, this.roof, this.ground, falls, this.men.flatMap((m) => (m.away || m.high ? [] : [m.x])), this.puff);
    }
    this.sweep(dt, pointer);
    this.carry(dt, pointer);
    this.balls = this.balls.filter((b) => this.roll(b, dt));
    this.bump(dt);
    this.meet();
    this.guard(dt, pointer);
    this.tumble(dt);
    this.bits.step(dt, this.stage.width, (x, y) => (this.roof.holds(x) && y <= roof.top + 6 ? this.roof : this.ground).top(x));
    for (const field of [this.roof, this.ground]) {
      const shed = field.settle(dt);
      if (shed > 6) { this.stir = 0.4; if (field === this.roof) this.spray(this.roof.x + Math.random() * this.roof.width, this.roof.base - 14, 3, 60); }
    }
    this.fall(dt, pointer, clamp(air.wind, 0, 1));
    this.puffs =this.puffs.filter((p) => {
      p.vy += 420 * dt;
      p.vx *= Math.exp(-dt * 1.8);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0 && p.y < this.stage.height && !(p.vy > 0 && p.y > roof.top + 3 && p.y < roof.bottom && p.x > roof.left && p.x < roof.right);
    });
    this.stir = Math.max(0, this.stir - dt);
  }

  private guard(dt: number, pointer: Pointer): void {
    for (const m of this.men) {
      if (m.away) continue;
      m.step(dt, pointer, m.high ? this.roof : this.ground, this.breeze, this.puff);
      if (!m.tips() || !m.down) continue;
      this.topple(m, m.down.dir, m.down.from, m.down.hard);
    }
    if (this.men.some((m) => m.parts.length < 2)) this.men = this.men.filter((m) => m.parts.length > 1);
  }

  private topple(m: Snowman, dir: number, from: number, hard: boolean): void {
    this.bits.take(m.scatter(from));
    this.stir = 0.8;
    const loose = (i: number, doomed: number, vx: number, vy: number): void => {
      const p = m.parts[i];
      this.balls.push({ x: p.x, y: p.y, vx, vy, r: m.radius(i), turn: p.turn, idle: 0, pushed: false, held: false, bumps: p.bumps, tough: 1, free: 0.3, press: 0, doomed });
    };
    for (let i = m.parts.length - 1; i >= Math.max(1, from); i--) loose(i, 1.4, dir * (90 + 120 * i + Math.random() * 60), -70 - 50 * i);
    const keep = m.radius(0) <= this.limit && this.balls.filter((b) => !b.doomed).length < MAX_BALLS && !(from === 0 && hard);
    if (from > 1) { m.drop(from); return; }
    loose(0, keep ? 0 : 1.4, from ? 0 : dir * 60, 0);
    if (!keep) this.shatter(this.balls[this.balls.length - 1], dir);
    m.parts.length = 0;
  }

  private carry(dt: number, pointer: Pointer): void {
    const b = this.hand;
    if (!b) return;
    const { roof, empty } = this.stage, over = !empty && pointer.x > roof.left - b.r && pointer.x < roof.right + b.r;
    const slow = Math.hypot(pointer.vx, pointer.vy) < 170 && (this.balls.some((o) => o !== b && this.rested(o) && o.r * 1.12 >= b.r && Math.abs(o.x - b.x) < o.r * 0.75 && o.y > b.y) || this.men.some((m) => !m.away && m.reach(b.r) && Math.abs(m.x - b.x) < m.radius(0) * 0.75));
    this.grip += dt;
    this.hover = slow ? this.hover + dt : 0;
    this.stir = 0.4;
    if (this.hover > 0.22 || !pointer.inside || !this.balls.includes(b) || b.r <= 0 || over || this.lifted - pointer.y > (empty ? 250 : 90) || pointer.vy > 460 || this.grip > 6 || Math.hypot(pointer.x - b.x, pointer.y - b.y) > 110 + b.r) {
      this.hand = null;
      this.hover = 0;
      b.free = 0.45;
      b.vx = clamp(pointer.vx * 0.4, -380, 380);
      b.vy = clamp(b.vy * 0.6, -480, 160);
      return;
    }
    const k = Math.min(1, dt * (24 - 11 * Math.min(1, b.r / this.limit))), x = b.x + (pointer.x - b.x) * k, y = b.y + (pointer.y - b.r - 2 - b.y) * k;
    b.vx = (x - b.x) / dt;
    b.vy = (y - b.y) / dt;
    b.turn += ((x - b.x) / b.r) * 0.35;
    b.x = x;
    b.y = Math.min(y, this.under(b).top(x) - b.r * 0.7);
  }

  private fits(big: number, small: number): boolean { return small >= (this.stage.empty ? 5 : 3.9) && small > big * 0.15; }

  private rested(b: Ball): boolean { return b !== this.hand && !b.pushed && !b.doomed && Math.abs(b.vx) < 40 && Math.abs(b.vy) < 1; }

  private start(big: Ball, small: Ball): boolean {
    const { empty, roof } = this.stage, high = empty && this.under(big) === this.roof;
    if (this.men.length > 1 || (!empty && this.men.some((m) => !m.away)) || (!empty && big.x > roof.left && big.x < roof.right)) return false;
    const spot = this.spot(big.x, high, big.r);
    if (!spot || this.men.some((m) => !m.away && Math.abs(m.x - spot.x) < 110)) return false;
    const m = new Snowman(big, high, this.men.length ? 1 - this.men[0].wool : undefined);
    m.add(small);
    m.place(spot.x, spot.want, spot.room, 'glide');
    this.men.push(m);
    if (small === this.hand) this.hand = null;
    big.r = small.r = 0;
    this.stir = 0.6;
    return true;
  }

  private climb(a: Ball, b: Ball, dt: number): boolean {
    if (a.doomed || b.doomed) return false;
    const mover = a === this.hand || (b !== this.hand && (a.pushed && !b.pushed || a.pushed === b.pushed && Math.abs(a.vx) > Math.abs(b.vx))) ? a : b, other = mover === a ? b : a;
    const [big, small] = mover.r <= other.r * 1.12 ? [other, mover] : [mover, other];
    if (!this.fits(big.r, small.r)) return false;
    if (small === mover && this.rested(other) && (mover === this.hand || mover.pushed || Math.abs(mover.vx) > 80 ||mover.y < other.y - other.r * 0.5)) return this.start(big, small);
    if (!mover.pushed) return false;
    mover.press += dt;
    return mover.press > 0.25 && this.start(big, small);
  }

  private guide(b: Ball, dt: number): void {
    let best = 1e9, aim = 0;
    const look = (x: number, top: number, r: number): void => { const d = Math.abs(x - b.x); if (top > b.y && d < r * 2.2 + 10 && d < best) { best = d; aim = x; } };
    for (const o of this.balls) if (o !== b && this.rested(o) && o.r * 1.12 >= b.r && this.fits(o.r, b.r)) look(o.x, o.y - o.r, o.r);
    for (const m of this.men) if (!m.away && !m.hopping && m.reach(b.r)) look(m.top.x, m.top.y, m.radius(0));
    if (best < 1e9) b.vx += ((aim - b.x) * 8 - b.vx) * Math.min(1, dt * 9);
  }

  private meet(): void {
    for (const m of this.men) {
      if (m.away || m.down) continue;
      for (const b of this.balls) {
        if (b.r <= 0 || b.doomed) continue;
        for (let i = 0; i < m.parts.length && b.r > 0; i++) {
          const p = m.parts[i], dx = b.x - p.x, dy = b.y - p.y, r = m.radius(i), reach = (b.r + r) * (b === this.hand ? 1.3 : 0.97), side = Math.sign(dx) || 1;
          if (p.hop < 1 || dx * dx + dy * dy >= reach * reach) continue;
          const into = -b.vx * side, gentle = b === this.hand || dy < -r * 0.4 || into < 480;
          if (!m.hopping && gentle && m.reach(b.r) && this.fits(m.radius(0), b.r) && (b === this.hand || b.pushed || into > 20 || dy < -r * 0.4)) {
            if (b === this.hand) this.hand = null;
            m.add(b);
            const spot = this.spot(m.x, m.high, m.base.want);
            if (spot) m.place(spot.x, spot.want, spot.room, 'glide');
            b.r = 0;
            this.stir = 0.6;
            continue;
          }
          b.x = p.x + side * Math.sqrt(Math.max(0, reach * reach - dy * dy));
          if (into > 200 && !m.calm) m.shove(-side * clamp((into / 150) * (b.r / m.radius(0)), 0, 6));
          if (into > 0) b.vx = into * side * 0.25;
          if (b === this.hand) this.hand = null;
        }
      }
    }
    if (this.men.length) this.balls = this.balls.filter((b) => b.r > 0);
  }

  private fall(dt: number, pointer: Pointer, windy: number): void {
    const { width, height, roof } = this.stage;
    const speed = Math.hypot(pointer.vx, pointer.vy), live = pointer.inside && speed > 25;
    this.gust += ((live ? clamp(pointer.vx * 0.055, -60, 60) : 0) - this.gust) * Math.min(1, dt * (live ? 1.6 : 0.5));
    const { wind: blow, speed: rush } = this.force, puffy = windy * (-62 - 24 * Math.sin(this.clock * 0.9) - 14 * Math.sin(this.clock * 2.3 + 1)), pace = rush * (1 + 0.45 * windy);
    const wind = (blow > 4 ? -9 * blow : 0) + (9 * Math.sin(this.clock * 0.21) + 6 * Math.sin(this.clock * 0.53 + 2)) * blow * (1 - 0.5 * windy) + puffy + this.gust, drag = Math.min(1, dt * (1.7 + windy));
    this.breeze = wind;
    const pvx = clamp(pointer.vx, -1500, 1500) * 0.42, pvy = clamp(pointer.vy, -1500, 1500) * 0.42, bare = this.flakes.length * (1 - 0.93 * this.clear);
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i], dry = i >= bare;
      if (f.y > height + 500) { if (this.going || dry || Math.random() > dt * 0.5) continue; this.flake(f, -8 - Math.random() * 60); }
      if (dry && (f.r *= Math.exp(-dt * 0.55)) < 0.3) { f.y = height + 1000; continue; }
      const sway = Math.sin(this.clock * (0.7 + f.near * 0.6) + f.phase) * (6 + 9 * f.near);
      f.vx += ((wind * (0.45 + f.near * 0.75) + sway) - f.vx) * drag;
      f.vy += ((24 + f.near * 46) * pace - f.vy) * drag;
      if (live) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < REACH * REACH) {
          const d = Math.sqrt(d2) + 0.01, pull = (1 - d / REACH) ** 2, k = Math.min(1, pull * dt * 14), spin = pull * speed * 0.16;
          f.vx += (pvx - f.vx) * k + (-dy / d) * spin * dt * 6;
          f.vy += (pvy - f.vy) * k + (dx / d) * spin * dt * 6;
        }
      }
      const was = f.y;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < -40) f.x += width + 80;
      else if (f.x > width + 40) f.x -= width + 80;
      if (f.near > LANDS && f.x > roof.left - 2 && f.x < roof.right + 2) {
        const top = this.roof.top(f.x);
        if (was <= top + 6 && f.y >= top) { this.land(this.roof, f); continue; }
      }
      if (f.near > LANDS && f.y >= this.ground.top(f.x)) this.land(this.ground, f);
      else if (f.y > height + 6) this.flake(f, -8 - Math.random() * 24);
    }
  }

  private land(field: Drift, f: Flake): void {
    if (!this.going && field.at(f.x) < field.cap[clamp(Math.round((f.x - field.x) / field.pitch), 0, field.cap.length - 1)] * 1.15) field.add(f.x, (f.r * f.r * 4) / Math.max(1, this.force.count * 0.7), 12);
    if (this.going) f.y = this.stage.height + 1000;
    else this.flake(f, -8 - Math.random() * 24);
  }

  private spray(x: number, y: number, count: number, speed: number, lean = 0): void {
    for (let i = 0; i < count && this.puffs.length < MAX_PUFFS; i++) {
      const a = -Math.PI * Math.random(), v = speed * (0.35 + Math.random());
      this.puffs.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 6, vx: Math.cos(a) * v + lean, vy: Math.sin(a) * v * 0.9, r: 0.6 + Math.random() * 1.4, life: 0.35 + Math.random() * 0.5 });
    }
  }

  private sweep(dt: number, pointer: Pointer): void {
    for (const b of this.balls) { b.pushed = false; b.held = false; b.free = Math.max(0, b.free - dt); b.press = Math.max(0, b.press - dt * 0.4); }
    if (!pointer.inside) { this.last = null; return; }
    const path = pointer.path;
    this.rising = Math.max(-pointer.vy, this.last && path.length ? (this.last.y - path[path.length - 1].y) / dt : 0);
    if (!path.length || this.going) { this.last = path.length ? { ...path[path.length - 1] } : this.last; return; }
    for (const to of path) {
      const from = this.last ?? to, dx = to.x - from.x, dy = to.y - from.y, n = clamp(Math.ceil(Math.hypot(dx, dy) / 4), 1, 120);
      for (const m of this.men) m.brush(from, to, pointer.vx, pointer.vy);
      this.ice.flick(from, to, pointer.vx, pointer.vy);
      for (let i = 1; i <= n; i++) this.touch(from.x + (dx * i) / n, from.y + (dy * i) / n, dx / n, dy / n, pointer.vx, dt);
      this.last = { x: to.x, y: to.y };
    }
  }

  private touch(x: number, y: number, dx: number, dy: number, speed: number, dt: number): void {
    const dir = Math.sign(dx) || 1;
    let met = !!this.hand;
    for (const b of this.balls) {
      if (this.hand || b.doomed) continue;
      const ax = b.x - x, ay = b.y - y, reach = b.r + FINGER;
      if (Math.abs(ay) >= reach) continue;
      if (!this.hand && !b.free && dy < 0 && -dy > Math.abs(dx) * 0.7 && this.rising > RISES && (Math.abs(ax) < b.r * 0.75 || (dx * ax > 0 && Math.abs(dx) > -dy * 0.3)) && this.light(b)) { this.hand = b; this.lifted = b.y; this.grip = 0; met = true; continue; }
      if (Math.abs(dy) > Math.abs(dx) * 1.6 && Math.abs(ax) < b.r * 0.75) { met = true; continue; }
      const half = Math.sqrt(reach * reach - ay * ay);
      if (Math.abs(ax) < half + 10 && Math.sign(ax || dir) === dir) met = true;
      if (Math.abs(ax) >= half) continue;
      const side = Math.abs(ax) < 2 ? dir : Math.sign(ax), push = half - Math.abs(ax);
      this.shift(b, side * push);
      b.pushed = true;
      if (Math.abs(dx) > Math.abs(dy) * 0.5) b.vx = clamp(speed * 0.75, -900, 900);
      if (y > b.y) b.y += Math.min(y - b.y, 90 * dt);
      this.stir = 0.5;
    }
    const field = this.roof.holds(x, 2) && y < this.stage.roof.top + 10 ? this.roof : this.ground;
    if (y < field.top(x) - 1 || y > field.base + 10 || field.at(x) < TRACK) return;
    this.stir = 0.5;
    const taken = field.carve(x - FINGER, x + FINGER, (at) => Math.max(TRACK * 0.7, field.base - y - Math.sqrt(Math.max(0, FINGER * FINGER - (at - x) ** 2))));
    if (taken > 4) {
      if (Math.random() < 0.55) this.spray(x + dir * 5, Math.min(y, field.top(x + dir * 12)), 1 + Math.floor(Math.random() * 2), 70 + Math.abs(speed) * 0.06, clamp(speed * 0.12, -90, 90));
      field.add(x + dir * (FINGER + 9), taken * 0.3, 14);
      field.add(x - dir * (FINGER + 9), taken * 0.12, 12);
    }
    if (!met && Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(speed) > 30 && field.at(x + dir * 12) > TRACK + 2) {
      const loose = this.balls.filter((b) => b.r > 0 && !b.doomed);
      if (loose.length >= MAX_BALLS) { this.crumble(loose.reduce((a, b) => (b.r < a.r ? b : a))); this.balls = this.balls.filter((b) => b.r > 0); }
      this.balls.push({ x: x + dir * (FINGER + SEED_R), y: Math.max(y, field.top(x + dir * 12)), vx: clamp(speed * 0.5, -500, 500), vy: 0, r: SEED_R, turn: Math.random() * TAU, idle: 0, pushed: true, held: true, bumps: Math.random() * TAU, tough: 0.88 + Math.random() * 0.24, free: 0, press: 0, doomed: 0 });
    }
  }

  private light(b: Ball): boolean {
    const { empty, roof } = this.stage;
    return b.r > 4 && b.r < this.limit * 0.9 && (empty || b.x < roof.left - b.r || b.x > roof.right + b.r);
  }

  private shift(b: Ball, by: number): void {
    b.x += by;
    b.turn += by / b.r;
    this.scoop(b, Math.sign(by) || 1);
  }

  private under(b: Ball): Drift {
    return this.roof.holds(b.x, 1) && b.y <= this.stage.roof.top + 3 ? this.roof : this.ground;
  }

  private scoop(b: Ball, dir: number): void {
    const field = this.under(b), sink = b.held || b.pushed ? 0.6 : 0.25;
    if (b.y + b.r < field.top(b.x) - 3) return;
    const taken = field.carve(b.x - b.r * 0.92, b.x + b.r * 0.92, (at) => Math.max(TRACK, field.base - b.y - Math.sqrt(Math.max(0, b.r * b.r - (at - b.x) ** 2)) - sink));
    if (taken <= 0) return;
    const was = b.r;
    b.r = Math.sqrt(b.r * b.r + (taken * PACK) / Math.PI);
    b.y -= (b.r - was) * 0.9;
    if (b.r > this.limit * b.tough) { this.shatter(b, dir); return; }
    if (taken > 24 && Math.random() < 0.3) this.spray(b.x + dir * b.r * 0.8, b.y - b.r * 0.2, 2, 60, dir * 40);
  }

  private roll(b: Ball, dt: number): boolean {
    const { width, height, roof } = this.stage;
    if (b.r < 1.6) return false;
    if (b === this.hand) { b.idle = 0; return true; }
    if (b.doomed && (b.doomed -= dt) <= 0) { this.shatter(b); return false; }
    b.vx *=Math.exp(-dt * (b.pushed ? 0.6 : 1.5));
    const move = b.vx * dt;
    if (!b.pushed && Math.abs(b.vx) > 3) {
      const n = clamp(Math.ceil(Math.abs(move) / 3), 1, 30);
      for (let i = 0; i < n; i++) this.shift(b, move / n);
      this.stir = 0.3;
    }
    const field = this.under(b), floor = field.top(b.x) - b.r;
    if (field === this.ground) this.fence(b, roof, dt);
    if (b.y < floor - 0.6 || b.vy < 0) {
      b.vy += GRAVITY * dt;
      b.y += b.vy * dt;
      this.stir = 0.3;
      if (!b.doomed && b.y < floor - 12) this.guide(b, dt);
      if (b.y >= floor) {
        b.y = floor;
        if (b.doomed) { this.shatter(b); return false; }
        if (b.vy > SMASH && b.r > this.limit * 0.55) { this.shatter(b); return false; }
        if (b.vy > 260) {
          this.spray(b.x, floor + b.r, clamp(Math.round(b.vy / 60), 4, 18), 60 + b.vy * 0.12);
          field.carve(b.x - b.r, b.x + b.r, (at) => Math.max(TRACK, field.base - b.y - Math.sqrt(Math.max(0, b.r * b.r - (at - b.x) ** 2)) - b.r * 0.2));
          field.add(b.x - b.r - 6, b.r * 3, 10);
          field.add(b.x + b.r + 6, b.r * 3, 10);
          b.vy = -b.vy * 0.12;
        } else b.vy = 0;
      }
    } else {
      b.y += (floor - b.y) * Math.min(1, dt * 14);
      b.vy = 0;
      const lean = (field.at(b.x - b.r) - field.at(b.x + b.r)) / (2 * b.r);
      if (!b.pushed && Math.abs(lean) > 0.22 && field === this.ground) b.vx += lean * 260 * dt;
      if (Math.abs(b.vx) < 5 && !b.pushed) b.vx = 0;
    }
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.3; }
    if (b.x > width - b.r) { b.x = width - b.r; b.vx = -Math.abs(b.vx) * 0.3; }
    if (b.y > height) b.y = height - b.r;
    b.idle = b.pushed || Math.abs(b.vx) > 4 ? 0 : b.idle + dt;
    if (b.idle > 30) {
      const was = b.r;
      b.r *= Math.exp(-dt * 0.08);
      field.add(b.x, (was * was - b.r * b.r) * 2, b.r + 6);
      if (b.r < 4) { this.crumble(b); return false; }
    }
    return b.r >= 1.6;
  }

  private fence(b: Ball, roof: Box, dt: number): void {
    if (b.y + b.r < roof.top + 2 || b.y - b.r > roof.bottom) return;
    const left = b.x < (roof.left + roof.right) / 2, edge = left ? roof.left - b.r - 2 : roof.right + b.r + 2;
    if (left ? b.x <= edge : b.x >= edge) return;
    b.x += (edge - b.x) * Math.min(1, dt * 16);
    if (left ? b.vx > 0 : b.vx < 0) b.vx *= -0.2;
  }

  private bump(dt: number): void {
    for (let i = 0; i < this.balls.length; i++) {
      for (let k = i + 1; k < this.balls.length; k++) {
        const a = this.balls[i], b = this.balls[k], dx = b.x - a.x, dy = b.y - a.y, reach = (a.r + b.r) * (a === this.hand || b === this.hand ? 1.36 : 0.96);
        if (!a.r || !b.r || a.doomed || b.doomed || dx * dx + dy * dy >= reach * reach || this.climb(a, b, dt)) continue;
        const need = Math.sqrt(Math.max(0, reach * reach - dy * dy)) - Math.abs(dx), side = Math.sign(dx) || 1, heavy = (a.r * a.r) / (a.r * a.r + b.r * b.r);
        if (need <= 0) continue;
        a.x -= side * need * (1 - heavy);
        b.x += side * need * heavy;
        const share = (a.vx * heavy + b.vx * (1 - heavy));
        a.vx += (share - a.vx) * 0.6;
        b.vx += (share - b.vx) * 0.6;
      }
    }
  }

  private shatter(b: Ball, dir = 0): void {
    const n = clamp(Math.round(b.r * 0.42), 5, 18), out = b.vx * 0.35 + dir * 40;
    for (let i = 0; i < n && this.lumps.length < MAX_LUMPS; i++) {
      const a = (i / n) * TAU + Math.random() * 0.5, d = b.r * (0.25 + Math.random() * 0.5), v = 70 + Math.random() * 150;
      this.lumps.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: Math.cos(a) * v + out, vy: Math.sin(a) * v * 0.7 - 90 - Math.random() * 110, r: b.r * (0.1 + Math.random() * 0.17), turn: a, spin: (Math.random() - 0.5) * 14 });
    }
    this.spray(b.x, b.y, 26, 130, out * 0.5);
    this.stir = 0.6;
    b.r = 0;
  }

  private tumble(dt: number): void {
    const { width, height, roof } = this.stage;
    this.lumps = this.lumps.filter((p) => {
      p.vy += GRAVITY * 0.8 * dt;
      p.x += p.vx * dt;
      const was = p.y;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;
      if (p.x < -20 || p.x > width + 20) return false;
      const field = this.roof.holds(p.x) && was <= roof.top + 4 ? this.roof : this.ground;
      if (p.y < Math.min(field.top(p.x), height) || p.vy < 0) return true;
      if (!this.going) field.add(p.x, p.r * p.r * 1.7, p.r + 9);
      this.spray(p.x, field.top(p.x), 2, 46);
      return false;
    });
    if (this.lumps.length) this.stir = Math.max(this.stir, 0.3);
  }

  private crumble(b: Ball): void {
    this.under(b).add(b.x, b.r * b.r * 2, b.r + 8);
    this.spray(b.x, b.y, 8, 70);
    b.r = 0;
  }

  frontDue(dt: number): boolean {
    this.wait += dt;
    const still = this.tracks.still(dt);
    if (this.men.some((m) => m.high && !m.away) && (this.odd = !this.odd)) { this.wait = 0; return true; }
    if (still && !this.bits.busy && !this.ice.busy && this.stir <= 0 && !this.puffs.length && this.lift >= 1 && this.wait < 0.14) return false;
    this.wait = 0;
    return true;
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    const calm = this.stage.empty ? 1 : 0.62, drive = this.force.wind > 4 || Math.abs(this.breeze) > 58;
    this.ice.paintBack(ctx, paint, this.lift);
    this.tracks.paintBack(ctx, paint, this.lift);
    for (let band = 0; band < 3; band++) {
      ctx.globalAlpha = 1;
      if (band === 2) for (const m of this.men) if (!m.high) m.paint(ctx, paint, this.lift);
      ctx.fillStyle = paint.flake;
      ctx.globalAlpha = (0.34 + band * 0.26) * calm * this.lift;
      ctx.beginPath();
      for (const f of this.flakes) {
        if (Math.min(2, Math.floor(f.near * 3)) !== band || f.y < -6) continue;
        const turn = drive ? Math.atan2(f.vy, f.vx) : f.phase + this.clock * 0.5, long = f.r * (drive ? 1.9 : 1);
        ctx.moveTo(f.x + Math.cos(turn) * long, f.y + Math.sin(turn) * long);
        ctx.ellipse(f.x, f.y, long, f.r * 0.72, turn, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  paintFront(ctx: Ctx, paint: Paint): void {
    const wide = this.roof.width;
    ctx.globalAlpha = this.going ? Math.min(1, this.lift * 1.6) : 1;
    this.ground.paint(ctx, paint, () => 2);
    for (const m of this.men) if (m.high) m.paint(ctx, paint, this.lift);
    this.roof.paint(ctx, paint, (at, h) => {
      const end = Math.min(at, wide - at);
      return Math.min(1 + h * 0.4, 3.4 + 1.1 * Math.sin(at / 17) + 0.8 * Math.sin(at / 41 + 1)) * round(end + 0.6, 7);
    });
    this.tracks.paintFront(ctx, paint);
    for (const b of this.balls) if (b.r > 0) paintBall(ctx, paint, b);
    this.paintLumps(ctx, paint);
    this.bits.paint(ctx, paint);
    this.ice.paintFront(ctx, paint);
    ctx.fillStyle = paint.snow;
    ctx.beginPath();
    for (const p of this.puffs) { const r = p.r * Math.min(1, p.life * 4); ctx.moveTo(p.x + r, p.y); ctx.arc(p.x, p.y, r, 0, TAU); }
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private paintLumps(ctx: Ctx, paint: Paint): void {
    if (!this.lumps.length) return;
    ctx.beginPath();
    for (const p of this.lumps) {
      for (let i = 0; i <= 6; i++) {
        const a = p.turn + (i / 6) * TAU, r = p.r * (i % 2 ? 0.86 : 1.08), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.fillStyle = ctx.strokeStyle = paint.snow;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = paint.grain[2];
    ctx.fill();
  }
}
