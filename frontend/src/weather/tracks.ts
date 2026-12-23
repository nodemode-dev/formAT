import type { Drift } from './drift';
import { clamp, TAU, type Ctx, type Paint, type Pointer, type Stage } from './scene';
import { dots, sharp, Sprite } from './snowman';

type Beast = 'bird' | 'rabbit' | 'fox' | 'cat';
type Shape = 'claw' | 'fore' | 'hind' | 'paw' | 'wing';
interface Print { field: Drift; shape: Shape; x: number; low: number; dir: number; size: number; tall: number; age: number; wiped: number; turn: number }
interface Walk { beast: Beast; field: Drift; x: number; dir: number; end: number; size: number; next: number; beat: number; drift: number; hurry: number; over: boolean }
interface Peek { beast: Beast; field: Drift; x: number; dir: number; time: number; stay: number; size: number; up: number; look: number }
type Spray = (x: number, y: number, count: number, speed: number) => void;

const LAST = 80;
const MAX_PRINTS = 150;
const PEEKS = 0.26;
const SHY = 120;

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export class Tracks {
  private prints: Print[] = [];
  private walk: Walk | null = null;
  private peek: Peek | null = null;
  private wait = rand(20, 40);
  private hold = 0;
  private stage!: Stage;
  private readonly stamps: Record<Shape, Sprite> = { claw: new Sprite(), fore: new Sprite(), hind: new Sprite(), paw: new Sprite(), wing: new Sprite() };

  get busy(): boolean { return !!this.walk; }

  place(stage: Stage): void {
    const moved = this.stage && (this.stage.empty !== stage.empty || this.stage.width !== stage.width);
    this.stage = stage;
    if (!moved) return;
    this.clear();
    this.wait = rand(20, 40);
  }

  clear(): void { this.prints = []; this.walk = null; this.peek = null; }

  step(dt: number, pointer: Pointer, roof: Drift, ground: Drift, build: number, men: readonly number[], spray: Spray): void {
    const fade = dt * (0.35 + 0.65 * Math.sqrt(build));
    this.prints = this.prints.filter((p) => {
      p.age += fade;
      const now = p.field.at(p.x);
      if (p.wiped || now < p.tall - 4.5 || now > p.tall + 15) p.wiped += dt * 5;
      else p.tall += (now - p.tall) * Math.min(1, dt * 0.4);
      return p.age < LAST && p.wiped < 1;
    });
    if (this.peek) this.watch(this.peek, dt, pointer);
    if (this.walk) { this.pace(this.walk, dt, pointer, men, spray); return; }
    if (this.peek || this.prints.length > MAX_PRINTS * 0.6) return;
    const deep = this.deep(ground) > 0.5;
    if (!deep) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = rand(60, 120);
    this.begin(roof, ground);
  }

  private deep(field: Drift): number {
    let h = 0, cap = 0;
    for (let i = 0; i < field.h.length; i += 6) { h += field.h[i]; cap += field.cap[i]; }
    return h / Math.max(1, cap);
  }

  private begin(roof: Drift, ground: Drift): void {
    const { empty, width, roof: box } = this.stage, dir = Math.random() < 0.5 ? 1 : -1, pick = Math.random();
    const beast: Beast = pick < 0.27 ? 'bird' : pick < 0.6 ? 'rabbit' : pick < 0.8 ? 'fox' : 'cat', onRoof = Math.random() < (empty ? 0.3 : 0.5), size = empty ? 1 : 0.8;
    const side = Math.random() < 0.5 && box.left > 90 ? [0, box.left - 16] : [box.right + 16, width];
    let [a, b] = onRoof ? [roof.x + 26, roof.x + roof.width - 26] : empty ? [0, width] : side;
    if (b - a < 90) return;
    const over = !onRoof && Math.random() < PEEKS && beast !== 'bird', part = beast === 'bird' ? rand(0.35, 0.7) : over ? this.level(ground, a, b, dir) : 1, long = (b - a) * part;
    if (dir > 0) b = a + long;
    else a = b - long;
    if (beast === 'bird' || onRoof) { const slip = (beast === 'bird' ? rand(0.05, 0.28) : 0) * (b - a) * dir; a += slip; b += slip; }
    this.walk = { beast, field: onRoof ? roof : ground, x: dir > 0 ? a : b, dir, end: dir > 0 ? b : a, size: size * (onRoof && !empty ? 0.8 : 1), next: 0, beat: 0, drift: Math.random() * 6, hurry: 1, over };
  }

  private level(field: Drift, a: number, b: number, dir: number): number {
    let best = 1e9, at = 0.5;
    for (let i = 0; i < 9; i++) {
      const part = 0.3 + i * 0.05, x = (dir > 0 ? a + (b - a) * part : b - (b - a) * part) + dir * 16, tilt = Math.abs(field.at(x - 15) - field.at(x + 15)) + Math.random() * 3;
      if (tilt < best) { best = tilt; at = part; }
    }
    return at;
  }

  private pace(w: Walk, dt: number, pointer: Pointer, men: readonly number[], spray: Spray): void {
    if (pointer.inside && Math.hypot(pointer.x - w.x, pointer.y - w.field.top(w.x)) < SHY) w.hurry = 1.9;
    w.next -= dt * w.hurry;
    if (w.next > 0) return;
    const left = (w.end - w.x) * w.dir;
    if (left <= 0) { this.finish(w, spray); return; }
    const near = w.over ? clamp(left / 90, 0, 1) : 1, shy = men.some((x) => Math.abs(x - w.x) < 60) ? 7 : 0;
    const line = Math.min(w.field.at(w.x) * 0.34, (7.5 + 3.5 * Math.sin(w.x * 0.012 + w.drift) + shy) * w.size) * near;
    const foot = (shape: Shape, ahead: number, side: number): void => this.press(w, shape, w.x + ahead * w.dir * w.size, line + side * w.size, spray);
    const stride = (w.hurry > 1 ? 1.45 : 1) * w.size, odd = w.beat++ % 2 ? 1 : -1;
    if (w.beast === 'fox') { foot('paw', 0, odd * 0.7); w.x += w.dir * 17 * stride; w.next = 0.16; }
    else if (w.beast === 'cat') { foot('paw', 0, odd * 2); w.x += w.dir * 11.5 * stride; w.next = Math.random() < 0.035 && w.hurry === 1 ? rand(0.8, 1.8) : 0.21; }
    else if (w.beast === 'bird') {
      foot('claw', 0, -3);
      foot('claw', rand(-1, 2), 3);
      w.x += w.dir * 17 * stride * rand(0.8, 1.2);
      w.next = Math.random() < 0.13 && w.hurry === 1 ? rand(0.5, 1.4) : 0.23;
    } else {
      const at = (w.beat - 1) % 3;
      if (at === 0) { foot('fore', 0, -0.6); w.next = 0.06; }
      else if (at === 1) { foot('fore', 7.5, 0.9); w.next = 0.13; }
      else { foot('hind', 21, -3.2); foot('hind', 22.5, 3.2); w.x += w.dir * 54 * stride; w.next = Math.random() < 0.08 && w.hurry === 1 ? rand(0.7, 1.6) : 0.3; }
    }
  }

  private press(w: Walk, shape: Shape, x: number, low: number, spray: Spray): void {
    if (!w.field.holds(x, -2) || w.field.at(x) < 5 || Math.abs(w.field.at(x - 8) - w.field.at(x + 8)) > 17) return;
    if (this.prints.length >= MAX_PRINTS) this.prints.shift();
    const { field, size, dir } = w;
    this.prints.push({ field, shape, x, low: Math.max(0.4, low), dir, size: size * rand(0.93, 1.07), tall: field.at(x), age: 0, wiped: 0, turn: rand(-0.09, 0.09) });
    if (shape !== 'claw' || Math.random() < 0.4) spray(x, field.top(x) + low, 1, 34);
    this.hold = 0.25;
  }

  private finish(w: Walk, spray: Spray): void {
    this.walk = null;
    if (w.beast === 'bird') {
      this.press(w, 'wing', w.x - w.dir * 8 * w.size, 6.5 * w.size, spray);
      this.press(w, 'wing', w.x - w.dir * 8 * w.size, 13 * w.size, spray);
      spray(w.x, w.field.top(w.x), 8, 80);
    }
    if (w.over) this.peek = { beast: w.beast, field: w.field, x: w.end + w.dir * 16, dir: w.dir, time: -1.3, stay: rand(2.2, 3.4), size: w.size, up: 0, look: 0 };
  }

  private watch(p: Peek, dt: number, pointer: Pointer): void {
    p.time += dt;
    const dx = pointer.x - p.x, shy = pointer.inside && Math.hypot(dx, pointer.y - p.field.top(p.x)) < SHY;
    if (shy && p.time > 0 && p.time < p.stay) p.time = p.stay;
    const want = p.time > 0 && p.time < p.stay ? 1 : 0;
    p.up += (want - p.up) * Math.min(1, dt * (want ? 6 : shy ? 16 : 9));
    p.look += ((pointer.inside ? clamp(dx / 200, -1, 1) : Math.sin(p.time * 1.7) * 0.8) - p.look) * Math.min(1, dt * 6);
    if (p.time > p.stay + 1) this.peek = null;
  }

  pose(ground: Drift): void {
    this.clear();
    const { width, empty, roof } = this.stage, from = empty ? width * 0.55 : roof.right + 20, to = empty ? width * 0.86 : width;
    if (to - from < 90) return;
    this.walk = { beast: 'rabbit', field: ground, x: from, dir: 1, end: to, size: empty ? 1 : 0.8, next: 0, beat: 0, drift: 1, hurry: 1, over: false };
    for (let i = 0; i < 90 && this.walk; i++) { this.walk.next = 0; this.pace(this.walk, 0.001, { inside: false, x: 0, y: 0, vx: 0, vy: 0, path: [] }, [], () => {}); }
    this.walk = null;
  }

  still(dt: number): boolean { this.hold = Math.max(0, this.hold - dt); return this.hold <= 0 && !this.prints.some((p) => p.wiped > 0); }

  paintFront(ctx: Ctx, paint: Paint): void {
    if (!this.prints.length) return;
    const base = ctx.globalAlpha, ratio = sharp(ctx) * 1.5;
    for (const p of this.prints) {
      const k = Math.min(1, (1 - p.age / LAST) * 1.6) * (1 - p.wiped);
      if (k <= 0) continue;
      const slope = (p.field.at(p.x - 8) - p.field.at(p.x + 8)) / 16, y = p.field.top(p.x) + p.low;
      if (p.low < 3.4 && p.shape !== 'wing') {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = k;
        ctx.beginPath();
        ctx.ellipse(p.x, p.field.top(p.x) - 0.6, 3.1 * p.size, 2.1 * p.size * k, Math.atan(slope), 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(p.x, y);
      ctx.transform(1, slope, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.scale(p.dir * p.size, p.size * (p.shape === 'wing' && p.low > 7 ? -0.62 : 0.62));
      ctx.rotate(p.turn);
      ctx.globalAlpha = base * k;
      this.stamps[p.shape].draw(ctx, paint, ratio, p.shape, p.shape === 'wing' ? 19 : 11, 1, (t) => this.mark(t, p.shape, paint.ink('--ft-print'), paint.snow));
      ctx.restore();
    }
    ctx.globalAlpha = base;
  }

  private mark(ctx: Ctx, shape: Shape, dent: string, light: string): void {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.fillStyle = ctx.strokeStyle = dent;
    if (shape === 'claw') {
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const a of [-0.55, 0, 0.55]) { ctx.moveTo(-1, 0); ctx.lineTo(-1 + Math.cos(a) * 6.4, Math.sin(a) * 7); }
      ctx.moveTo(-1, 0);
      ctx.lineTo(-4.6, 0);
      ctx.stroke();
      return;
    }
    if (shape === 'wing') {
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = -2.7 + i * 0.3, d = 8 + 9 * Math.sin(0.5 + i * 0.42); ctx.moveTo(Math.cos(a) * d * 0.45, Math.sin(a) * d * 0.45); ctx.quadraticCurveTo(Math.cos(a + 0.12) * d * 0.8, Math.sin(a + 0.12) * d * 0.8, Math.cos(a) * d, Math.sin(a) * d); }
      ctx.stroke();
      return;
    }
    const [long, wide] = shape === 'hind' ? [6.6, 2.9] : shape === 'fore' ? [3.1, 2.7] : [3, 3.1];
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(0.5, 1.5, long + 0.9, wide + 1, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = dent;
    ctx.beginPath();
    ctx.ellipse(0, 0, long, wide, 0, 0, TAU);
    if (shape === 'paw') for (const [x, y] of [[4.6, -3.1], [6, -1], [6, 1.4], [4.4, 3.4]]) { ctx.moveTo(x + 1.3, y); ctx.ellipse(x, y, 1.35, 1.15, 0, 0, TAU); }
    ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(long * 0.16, wide * 0.36, long * 0.62, wide * 0.42, 0, 0, TAU);
    ctx.fill();
  }

  paintBack(ctx: Ctx, paint: Paint, lift: number): void {
    const p = this.peek;
    if (!p || p.up < 0.01) return;
    const s = 15 * p.size, y = Math.min(p.field.top(p.x - s * 0.7), p.field.top(p.x), p.field.top(p.x + s * 0.7)), rise = p.up * 0.82;
    sharp(ctx);
    ctx.save();
    ctx.globalAlpha = lift;
    ctx.translate(p.x, y + s * (1.1 - rise * 1.5));
    this.head(ctx, paint, p, s);
    ctx.restore();
  }

  private head(ctx: Ctx, paint: Paint, p: Peek, s: number): void {
    const fox = p.beast === 'fox', cat = p.beast === 'cat', fur = paint.ink(`--ft-${fox ? 'fox' : cat ? 'cat' : 'hare'}`), deep = paint.ink(`--ft-${fox ? 'fox' : cat ? 'cat' : 'hare'}-deep`);
    const twitch = Math.max(0, Math.sin(p.time * 4.1)) ** 12 * 0.3, look = p.look, shut = Math.abs(p.time - 1.5) < 0.07;
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * s * (fox || cat ? 0.52 : 0.3) + look * s * 0.08, -s * (fox || cat ? 0.5 : 0.62));
      ctx.rotate(side * (fox || cat ? 0.2 : 0.13) + (side > 0 ? twitch : 0) + look * 0.05);
      if (fox || cat) {
        const h = s * (fox ? 1.02 : 0.78), w = s * 0.4;
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.moveTo(-w, h * 0.12);
        ctx.quadraticCurveTo(-w * 0.62, -h * 0.55, side * w * 0.1, -h);
        ctx.quadraticCurveTo(w * 0.72, -h * 0.5, w, h * 0.12);
        ctx.fill();
        ctx.fillStyle = deep;
        ctx.beginPath();
        if (fox) { ctx.moveTo(-w * 0.42, -h * 0.62); ctx.quadraticCurveTo(-w * 0.1, -h * 0.9, side * w * 0.1, -h); ctx.quadraticCurveTo(w * 0.36, -h * 0.82, w * 0.52, -h * 0.56); ctx.quadraticCurveTo(0, -h * 0.48, -w * 0.42, -h * 0.62); }
        else { ctx.moveTo(-w * 0.5, 0); ctx.quadraticCurveTo(-w * 0.2, -h * 0.5, side * w * 0.1, -h * 0.72); ctx.quadraticCurveTo(w * 0.36, -h * 0.4, w * 0.5, 0); }
        ctx.fill();
      } else {
        const h = s * 1.75, w = s * 0.27;
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.moveTo(-w * 0.7, h * 0.08);
        ctx.bezierCurveTo(-w * 1.5, -h * 0.42, -w * 0.9, -h * 0.92, side * w * 0.2, -h);
        ctx.bezierCurveTo(w * 1.1, -h * 0.9, w * 1.45, -h * 0.4, w * 0.7, h * 0.08);
        ctx.fill();
        ctx.fillStyle = paint.ink('--ft-blush');
        ctx.beginPath();
        ctx.moveTo(-w * 0.3, 0);
        ctx.bezierCurveTo(-w * 0.8, -h * 0.4, -w * 0.4, -h * 0.72, side * w * 0.15, -h * 0.8);
        ctx.bezierCurveTo(w * 0.6, -h * 0.7, w * 0.75, -h * 0.4, w * 0.3, 0);
        ctx.fill();
        ctx.fillStyle = deep;
        ctx.beginPath();
        ctx.ellipse(side * w * 0.15, -h * 0.93, w * 0.62, h * 0.075, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, s * 1.65, s * (fox || cat ? 1.12 : 0.98), s * 1.35, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, s * (fox || cat ? 1.02 : 0.82), s * 0.86, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = dots(ctx, paint, `--ft-${fox ? 'fox' : cat ? 'cat' : 'hare'}-deep`);
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.rect(-s * 1.2, -s, s * 2.4, s * 2);
    ctx.ellipse(-s * 0.4, -s * 0.1, s * 1.05, s, 0, 0, TAU, true);
    ctx.fill('evenodd');
    ctx.globalAlpha /= 0.55;
    if (fox) { ctx.fillStyle = paint.snow; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * s * 0.66 + look * s * 0.12, s * 0.5, s * 0.42, s * 0.48, side * 0.4, 0, TAU); ctx.fill(); } }
    ctx.restore();    if (cat) { ctx.strokeStyle = deep; ctx.lineWidth = s * 0.1; ctx.beginPath(); for (const i of [-1, 0, 1]) { ctx.moveTo(i * s * 0.2 + look * s * 0.1, -s * 0.76); ctx.lineTo(i * s * 0.17 + look * s * 0.12, -s * 0.5); } ctx.stroke(); }
    for (const side of [-1, 1]) {
      const x = side * s * (fox || cat ? 0.42 : 0.4) + look * s * 0.2, y = -s * 0.16;
      ctx.fillStyle = cat ? paint.ink('--ft-cat-eye') : paint.ink('--ft-coal');
      ctx.beginPath();
      ctx.ellipse(x, y, s * 0.15, s * (shut ? 0.025 : cat ? 0.16 : 0.18), 0, 0, TAU);
      ctx.fill();
      if (shut) continue;
      if (cat) { ctx.fillStyle = paint.ink('--ft-coal'); ctx.beginPath(); ctx.ellipse(x + look * s * 0.04, y, s * 0.045, s * 0.13, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = paint.snow;
      ctx.beginPath();
      ctx.arc(x - s * 0.045, y - s * 0.07, s * 0.045, 0, TAU);
      ctx.fill();
    }
  }
}
