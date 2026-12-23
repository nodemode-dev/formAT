import { Basic, clamp, TAU, type Air, type Ctx, type Paint, type Pointer } from './scene';
import { rgb } from './tint';

interface Soap { x: number; y: number; vx: number; vy: number; r: number; full: number; near: number; spin: number; kind: number; wob: number; dwob: number; axis: number; phase: number; age: number; span: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; life: number; tone: number }
interface Ring { x: number; y: number; r: number; life: number; kind: number }

const ART = 176;
const KINDS = 4;
const POKE = 300;
const TONES = ['--ft-soap-1', '--ft-soap-2', '--ft-soap-3', '--ft-soap-4', '--ft-soap-5'];

export class Bubbles extends Basic {
  private soaps: Soap[] = [];
  private drops: Drop[] = [];
  private rings: Ring[] = [];
  private art: HTMLCanvasElement[] = [];
  private paint: Paint | null = null;
  private due = 0;
  private puff = 0;
  private from = 0.3;
  private wind = 0;

  private get want(): number {
    const { width, height, empty } = this.stage;
    return Math.round(clamp((width * height) / 34000, 7, 44) * (empty ? 1 : 0.5) * (0.4 + 0.6 * this.force.count) * this.share);
  }

  protected settle(first: boolean): void {
    if (first) while (this.soaps.length < this.want * 0.7) { const s = this.blow(Math.random() * this.stage.width); s.y = this.stage.height * (0.05 + 0.95 * Math.random()); s.r = s.full; s.age = Math.random() * s.span * 0.5; this.soaps.push(s); }
  }

  private blow(x: number): Soap {
    const near = Math.random(), full = (7 + Math.random() ** 1.9 * 33) * (0.72 + 0.28 * near) * (this.stage.empty ? 1 : 0.8);
    return { x, y: this.stage.height + full + 6, vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 40, r: full * 0.4, full, near, spin: Math.random() * TAU, kind: Math.floor(Math.random() * KINDS), wob: 0.1, dwob: 0, axis: Math.random() * TAU, phase: Math.random() * TAU, age: 0, span: 16 + Math.random() * 26 };
  }

  still(): void {
    this.lift = this.going ? 0 : 1;
    this.drops = [];
    this.rings = [];
    const { width, height, roof } = this.stage;
    while (this.soaps.length < this.want) this.soaps.push(this.blow(0));
    this.soaps.forEach((s, i) => { s.r = s.full; s.age = 1; s.wob = 0; s.x = ((i * 0.618 + 0.07) % 1) * width; s.y = ((i * 0.755 + 0.11) % 1) * height; if (s.x > roof.left - s.r && s.x < roof.right + s.r && s.y > roof.top - s.r && s.y < roof.bottom + s.r) s.y = roof.top - s.r - 6; });
  }

  step(dt: number, pointer: Pointer, air: Air): void {
    this.breathe(dt, 1.2, 1.5);
    this.wind += (air.wind - this.wind) * Math.min(1, dt);
    const { width, height, roof, empty } = this.stage, speed = Math.hypot(pointer.vx, pointer.vy), gust = (9 * Math.sin(this.clock * 0.17) + 6 * Math.sin(this.clock * 0.41)) * Math.sqrt(this.force.wind) + 70 * this.wind;
    this.due -= dt;
    if (!this.going && this.due < 0 && this.soaps.length < this.want) {
      if (this.puff <= 0) { this.puff = 2 + Math.floor(Math.random() * 5); this.from = 0.04 + Math.random() * 0.92; }
      this.puff--;
      this.soaps.push(this.blow(this.from * width + (Math.random() - 0.5) * 60));
      this.due = this.puff > 0 ? 0.1 + Math.random() * 0.16 : 0.7 + Math.random() * 1.6;
    }
    const gone = new Set<Soap>();
    for (const s of this.soaps) {
      s.age += dt;
      s.r += (s.full - s.r) * Math.min(1, dt * 3);
      s.spin += dt * 0.12;
      const lift = -(11 + 15 * s.near + 60 / (s.full + 6)) * (0.8 + 0.2 * this.force.speed);
      s.vx += (gust * (0.5 + s.near * 0.6) + 9 * Math.sin(this.clock * 0.5 + s.phase) - s.vx) * Math.min(1, dt * 0.9);
      s.vy += (lift + 5 * Math.sin(this.clock * 0.63 + s.phase * 2) - s.vy) * Math.min(1, dt * 0.9);
      if (pointer.inside && !this.going) {
        const dx = s.x - pointer.x, dy = s.y - pointer.y, d = Math.hypot(dx, dy) + 0.1;
        if (d < s.r + 3 && speed > POKE && s.age > 0.6) { gone.add(s); continue; }
        const reach = s.r + 34;
        if (d < reach) { const k = 1 - d / reach; s.vx += ((dx / d) * 210 + pointer.vx * 0.5) * k * dt * 3; s.vy += ((dy / d) * 210 + pointer.vy * 0.5) * k * dt * 3; s.dwob += k * dt * 4; }
      }
      if (empty && s.near > 0.35) this.bump(s, roof);
      s.dwob += (-s.wob * 90 - s.dwob * 3.1) * dt;
      s.wob = clamp(s.wob + s.dwob * dt, -0.2, 0.2);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < -s.r * 2) s.x = width + s.r; else if (s.x > width + s.r * 2) s.x = -s.r;
      if (s.y < -s.r * 2 || (this.going && Math.random() < dt * 1.8)) { if (this.going) gone.add(s); else s.age = Infinity; }
      else if (s.age > s.span && s.y < height * 0.9) gone.add(s);
    }
    this.jostle(dt);
    if (gone.size) for (const s of gone) this.pop(s);
    this.soaps = this.soaps.filter((s) => !gone.has(s) && s.age !== Infinity);
    for (const d of this.drops) { d.life -= dt / 0.85; d.vy += 330 * dt; d.vx *= Math.exp(-dt * 1.6); d.x += d.vx * dt; d.y += d.vy * dt; }
    this.drops = this.drops.filter((d) => d.life > 0);
    for (const r of this.rings) r.life -= dt / 0.34;
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  private bump(s: Soap, roof: { left: number; right: number; top: number; bottom: number }): void {
    const nx = clamp(s.x, roof.left, roof.right), ny = clamp(s.y, roof.top, roof.bottom), dx = s.x - nx, dy = s.y - ny, d = Math.hypot(dx, dy);
    if (d >= s.r || d < 0.01) return;
    const ux = dx / d, uy = dy / d, into = s.vx * ux + s.vy * uy;
    s.x = nx + ux * s.r;
    s.y = ny + uy * s.r;
    if (into >= 0) return;
    s.vx -= ux * into * 1.5;
    s.vy -= uy * into * 1.5;
    s.axis = Math.atan2(uy, ux);
    s.dwob -= Math.min(2.2, -into * 0.03);
    if (Math.abs(uy) > 0.7) s.vx += (s.x > (roof.left + roof.right) / 2 ? 1 : -1) * 13;
  }

  private jostle(dt: number): void {
    const list = this.soaps;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (Math.abs(a.near - b.near) > 0.34) continue;
      const dx = b.x - a.x, dy = b.y - a.y, room = (a.r + b.r) * 0.96, d2 = dx * dx + dy * dy;
      if (d2 >= room * room || d2 < 0.01) continue;
      const d = Math.sqrt(d2), k = (room - d) * 11 * dt, ux = dx / d, uy = dy / d, share = b.r / (a.r + b.r);
      a.vx -= ux * k * 12 * share; a.vy -= uy * k * 12 * share;
      b.vx += ux * k * 12 * (1 - share); b.vy += uy * k * 12 * (1 - share);
      a.dwob += k * 0.3; b.dwob += k * 0.3;
    }
  }

  private pop(s: Soap): void {
    this.rings.push({ x: s.x, y: s.y, r: s.r, life: 1, kind: s.kind });
    const n = Math.min(14, 5 + Math.round(s.r / 4));
    for (let i = 0; i < n && this.drops.length < 160; i++) {
      const a = (i / n) * TAU + Math.random() * 0.5, out = 40 + Math.random() * 70 + s.r;
      this.drops.push({ x: s.x + Math.cos(a) * s.r * 0.92, y: s.y + Math.sin(a) * s.r * 0.92, vx: Math.cos(a) * out, vy: Math.sin(a) * out - 40, r: 0.8 + Math.random() * 1.5, life: 0.7 + Math.random() * 0.3, tone: Math.floor(Math.random() * TONES.length) });
    }
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    const tones = TONES.map((t) => rgb(paint.ink(t))), shine = rgb(paint.ink('--ft-soap-shine')), power = Number(paint.ink('--ft-soap-power'));
    this.art = Array.from({ length: KINDS }, (_, n) => {
      const art = document.createElement('canvas'), c = art.getContext('2d') as Ctx, m = ART / 2, r = m - 4;
      art.width = art.height = ART;
      const sweep = c.createConicGradient(n * 1.7, m, m), order = [0, 1, 2, 3, 4, 2, 1, 3, 0].map((i) => tones[(i + n) % tones.length]);
      order.forEach((tone, i) => sweep.addColorStop(i / (order.length - 1), `rgb(${i === order.length - 1 ? order[0] : tone})`));
      c.fillStyle = sweep;
      c.beginPath();
      c.arc(m, m, r, 0, TAU);
      c.fill();
      c.globalCompositeOperation = 'destination-in';
      const rim = c.createRadialGradient(m + r * 0.08, m + r * 0.08, r * 0.2, m, m, r);
      rim.addColorStop(0, `rgba(0,0,0,${0.05 * power})`);
      rim.addColorStop(0.5, `rgba(0,0,0,${0.1 * power})`);
      rim.addColorStop(0.8, `rgba(0,0,0,${0.3 * power})`);
      rim.addColorStop(0.95, `rgba(0,0,0,${0.82 * power})`);
      rim.addColorStop(1, `rgba(0,0,0,${0.5 * power})`);
      c.fillStyle = rim;
      c.fillRect(0, 0, ART, ART);
      c.globalCompositeOperation = 'source-over';
      const swirl = tones[(n + 2) % tones.length];
      c.save();
      c.beginPath();
      c.arc(m, m, r * 0.96, 0, TAU);
      c.clip();
      c.filter = 'blur(5px)';
      c.lineWidth = r * 0.13;
      for (const [k, tone] of [[0.72, swirl], [0.5, tones[(n + 4) % tones.length]]] as const) { c.strokeStyle = `rgba(${tone},${0.24 * power})`; c.beginPath(); c.arc(m, m, r * k, n + k * 5, n + k * 5 + 2.1); c.stroke(); }
      c.restore();
      return art;
    });
    const glint = document.createElement('canvas'), g = glint.getContext('2d') as Ctx, m = ART / 2, r = m - 4;
    glint.width = glint.height = ART;
    g.filter = 'blur(1.4px)';
    g.fillStyle = `rgba(${shine},.86)`;
    g.beginPath();
    g.ellipse(m - r * 0.42, m - r * 0.5, r * 0.2, r * 0.11, -0.72, 0, TAU);
    g.fill();
    g.fillStyle = `rgba(${shine},.5)`;
    g.beginPath();
    g.ellipse(m + r * 0.48, m + r * 0.52, r * 0.13, r * 0.055, -0.76, 0, TAU);
    g.fill();
    this.art.push(glint);
  }

  paintBack(ctx: Ctx, paint: Paint): void {
    if (this.paint !== paint) this.mix(paint);
    const calm = Math.min(1, this.lift * 1.4) * (this.stage.empty ? 1 : 0.62);
    for (const s of this.soaps) {
      const k = (s.r * 2 * ART) / (ART - 8), breathe = s.wob + 0.022 * Math.sin(this.clock * 1.7 + s.phase);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.axis);
      ctx.scale(1 + breathe, 1 - breathe);
      ctx.rotate(s.spin);
      ctx.globalAlpha = calm * this.beside(s.x) * (0.5 + 0.5 * s.near) * Math.min(1, s.age * 3);
      ctx.drawImage(this.art[s.kind], -k / 2, -k / 2, k, k);
      ctx.rotate(-s.spin - s.axis);
      ctx.drawImage(this.art[KINDS], -k / 2, -k / 2, k, k);
      ctx.restore();
    }
    ctx.lineWidth = 1;
    for (const r of this.rings) {
      ctx.globalAlpha = calm * r.life * 0.5;
      ctx.strokeStyle = paint.ink(TONES[r.kind]);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * (1.24 - 0.24 * r.life), 0, TAU);
      ctx.stroke();
    }
    for (const d of this.drops) {
      ctx.globalAlpha = calm * d.life;
      ctx.fillStyle = paint.ink(TONES[d.tone]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  frontDue(): boolean { return this.onlyWhile(false); }

  paintFront(_ctx: Ctx, _paint: Paint): void { return; }
}
