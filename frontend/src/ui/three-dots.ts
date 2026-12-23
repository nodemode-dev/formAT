import { el, q } from './dom';

export type Figure = 'think' | 'write' | 'work' | 'wait' | 'search' | 'read' | 'agents';
type Spot = [x: number, y: number, size: number, ink: number, turn?: number];
type Motion = (dot: number, now: number) => Spot;

const TAU = Math.PI * 2;
const FRAMES = 72;
const BRIDGE = 440, REGROUP = 760, TAIL = 1200;
const CREW = 6, GLOW = CREW + 1, BEAM = CREW + 2;
const GONE: Spot = [0, 0, 0, 0];
const HUB: Spot = [0, 0, 0.92, 1];
const PERIOD: Record<Figure, number> = { think: 5200, write: 1300, work: 2700, wait: 2600, search: 2600, read: 2900, agents: 4200 };
const LAST: Record<Figure, number> = { think: 2, write: 2, work: 2, wait: 2, search: BEAM, read: GLOW, agents: CREW };

const CHECK: Array<[x: number, y: number]> = [[-5.4, 0.4], [-1.6, 4.2], [6, -4.4]];
const REACHED = [0, 0.32, 0.94];
const LAND = 560, DRAWN = 890, HOLD = 1780, GONE_BY = 2150, SETTLE = 460;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const swing = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const glide = (p: number): number => p * p * p * (p * (p * 6 - 15) + 10);
const part = (t: number): number => t - Math.floor(t);
const mix = (a: Spot, b: Spot, k: number): Spot => {
  const to = (i: 0 | 1 | 2 | 3): number => a[i] + (b[i] - a[i]) * k, from = a[4] ?? b[4] ?? 0;
  return [to(0), to(1), to(2), to(3), from + ((b[4] ?? from) - from) * k];
};

const BLIPS = [[3.3, -1.9], [-3, 2.5]];
const SWEEP_FROM = -2.2;
const afterglow = (d: number): number => (d > 0.94 ? glide((d - 0.94) / 0.06) : Math.exp(-d / 0.2) * (1 - glide(clamp((d - 0.6) / 0.34))));

function radar(dot: number, t: number): Spot {
  const a = SWEEP_FROM + TAU * t;
  if (dot === 0) return [Math.cos(a) * 8.3, Math.sin(a) * 8.3, 0.76, 1];
  if (dot === BEAM) return [0, 0, 1, 0.42, a];
  if (dot > 2) return GONE;
  const [x, y] = BLIPS[dot - 1], lit = afterglow(part(t - (Math.atan2(y, x) - SWEEP_FROM) / TAU));
  return [x, y, 0.4 + 0.42 * lit, 0.36 + 0.64 * lit];
}

const ROW = 4.3, ACROSS = 0.78;

function page(dot: number, t: number): Spot {
  const line = Math.floor(t * 2) % 2, u = part(t * 2), back = swing(clamp((u - ACROSS) / (1 - ACROSS)));
  const now = ROW - 2 * ROW * glide(clamp((u - 0.06) / 0.42)), eye = u < ACROSS ? -12 + (24 * u) / ACROSS : 12 - 24 * back;
  if (dot === GLOW) return [eye, now + 2 * ROW * back, 0.8, 0.5 * (1 - 0.9 * Math.sin(Math.PI * clamp((u - ACROSS) / (1 - ACROSS))))];
  if (dot > 5) return GONE;
  const x = ((dot % 3) - 1) * 8, lit = u < ACROSS ? Math.exp(-(((eye - x) / 4.4) ** 2)) : 0;
  if (Math.floor(dot / 3) === line) return [x, now, 0.56 + 0.34 * lit, 0.4 + 0.6 * lit];
  const come = glide(clamp((u - 0.48) / 0.28)), y = u < 0.48 ? now - 2 * ROW : ROW + 4 * (1 - come);
  return [x, y, 0.56, 0.4 * (u < 0.48 ? clamp((12 + y) / 6) : come)];
}

function orbit(turn: number): Spot {
  const near = Math.sin(turn), x = Math.cos(turn) * 10.8, y = near * 6.4;
  return [x * 0.978 + y * 0.208, y * 0.978 - x * 0.208, 0.6 + 0.12 * near, 0.86 + 0.14 * near];
}

const FIGURES: Record<Exclude<Figure, 'agents'>, (dot: number, t: number) => Spot> = {
  search: radar,
  read: page,
  think: (dot, t) => {
    const a = TAU * (t * 2 + dot / 3), tilt = 5.4 * Math.sin(Math.PI * t) ** 2, roll = 0.35 * Math.sin(TAU * t), near = Math.sin(a);
    const x = Math.cos(a) * 8.6, y = near * tilt;
    return [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) * 0.4 + y, 0.84 + 0.32 * near, 0.86 + 0.14 * near];
  },
  write: (dot, t) => {
    const lift = Math.max(0, Math.sin(TAU * (t - dot * 0.15)));
    return [(dot - 1) * 7.6, 2 - 6 * lift ** 1.4, 0.82 + 0.2 * lift, 0.72 + 0.28 * lift];
  },
  work: (dot, t) => {
    const step = Math.floor(t * 3), p = t * 3 - step, squeeze = Math.sin(Math.PI * p), a = -TAU / 4 + (TAU / 3) * (dot + step + swing(p)), reach = 6.6 - 2.8 * squeeze;
    return [Math.cos(a) * reach, 1 + Math.sin(a) * reach, 0.95 - 0.16 * squeeze, 1];
  },
  wait: (dot, t) => {
    const swell = 0.5 + 0.5 * Math.sin(TAU * (t - dot * 0.12));
    return [(dot - 1) * 7.6, 0, 0.66 + 0.34 * swell, 0.5 + 0.5 * swell];
  },
};

const clock = (): number => Number(document.timeline.currentTime ?? 0);
const run = (node: Element, frames: Keyframe[], at: number, timing: KeyframeEffectOptions): Animation => {
  const a = new Animation(new KeyframeEffect(node, frames, timing), document.timeline);
  a.startTime = at;
  return a;
};
const pose = ([x, y, size, , turn]: Spot): string => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${size.toFixed(3)})${turn ? ` rotate(${turn.toFixed(3)}rad)` : ''}`;
const frame = (s: Spot): Keyframe => ({ transform: pose(s), opacity: s[3].toFixed(3) });

export class ThreeDots {
  readonly root = el(`<span class="ft-dots" aria-hidden="true"><b class="ft-dots-glow"></b><b class="ft-dots-beam"></b>${'<i></i>'.repeat(CREW + 1)}<svg viewBox="-14 -10 28 20"><path d="M${CHECK.map((c) => c.join(' ')).join('L')}" pathLength="1"/></svg></span>`);
  private readonly dots = [...this.root.querySelectorAll('i'), q(this.root, '.ft-dots-glow'), q(this.root, '.ft-dots-beam')];
  private readonly check = q<HTMLElement>(this.root, 'svg');
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly crew = new Map<string, { dot: number; at: number }>();
  private figure: Figure | null = null;
  private live: Animation[] = [];
  private epoch = 0;
  private until = 0;
  private steady: Motion = () => GONE;
  private passing: Motion = this.steady;
  private timer = 0;

  play(figure: Figure, crew: string[] = []): void {
    const same = figure === this.figure, at = clock(), before = this.motion(at);
    if (same && (figure !== 'agents' || !this.moved(crew))) return;
    const back = figure === 'agents' && this.seat(crew, before, at);
    if (figure !== 'agents') this.crew.clear();
    if (!same) this.epoch = at;
    this.figure = figure;
    this.root.dataset.figure = figure;
    this.halt();
    const { epoch } = this, period = PERIOD[figure], ms = same ? REGROUP : BRIDGE, seats = new Map([...this.crew.values()].map((s) => [s.dot, s.at]));
    const seated = (dot: number, turn: number): Spot => { const seat = seats.get(dot); return seat !== undefined ? orbit(seat + turn) : dot ? GONE : HUB; };
    if (this.calm.matches) {
      this.dots.forEach((n, dot) => { const s: Spot = figure === 'agents' ? seated(dot, 0) : dot < 3 ? [(dot - 1) * 7.6, 0, 0.9, 1] : GONE; Object.assign(n.style, { transform: pose(s), opacity: String(s[3]) }); });
      return;
    }
    const next: Motion = figure === 'agents' ? (dot, now) => seated(dot, (TAU * (now - epoch)) / period) : (dot, now) => (dot > LAST[figure] ? GONE : FIGURES[figure](dot, (now - epoch) / period));
    this.steady = next;
    this.pass(at, ms, (dot, now) => {
      const k = (now - at) / ms, s = mix(before(dot, now), next(dot, now), glide(clamp(k)));
      if (back && !dot) s[2] += 0.34 * Math.sin(Math.PI * clamp((k - 0.45) / 0.55)) ** 2;
      return s;
    }, TAIL);
    this.timer = window.setTimeout(() => {
      this.halt();
      this.dots.forEach((n, dot) => {
        if (dot > LAST[figure] || (figure === 'agents' && dot && !seats.has(dot))) return;
        this.live.push(run(n, Array.from({ length: FRAMES + 1 }, (_, k) => frame(next(dot, epoch + (period * k) / FRAMES))), epoch, { duration: period, iterations: Infinity }));
      });
    }, ms + 40);
  }

  finish(well: boolean, [x, y]: [x: number, y: number], slip: number, over: () => void): void {
    const at = clock(), was = this.motion(at), seen = this.figure && !document.hidden && this.root.offsetParent, end = (): void => { this.stop(); over(); };
    if (!seen || (this.calm.matches && !well)) { end(); return; }
    this.halt();
    this.figure = null;
    const spot = `translate(${x}px, ${y}px)`;
    if (this.calm.matches) {
      Object.assign(this.check.style, { transform: spot, opacity: '1' });
      this.timer = window.setTimeout(end, HOLD);
      return;
    }
    const before: Motion = (dot, now) => { const s = was(dot, now); return [s[0] - slip, s[1], s[2], s[3], s[4]]; };
    this.steady = () => GONE;
    if (!well) {
      this.pass(at, SETTLE, (dot, now) => mix(before(dot, now), dot < 3 ? [(dot - 1) * 5 - slip, 3.4, 0.5, 0] : GONE, glide(clamp((now - at) / SETTLE))));
      if (this.live.length) this.live[0].onfinish = end;
      else end();
      return;
    }
    this.pass(at, GONE_BY, (dot, now) => {
      const t = now - at;
      if (dot > 2) return mix(before(dot, now), GONE, clamp(t / 200));
      const k = glide(clamp((t - (2 - dot) * 55) / (LAND - 110))), inked = clamp((swing(clamp((t - LAND) / (DRAWN - LAND))) - REACHED[dot]) / 0.06);
      const s = mix(before(dot, now), [CHECK[dot][0] + x, CHECK[dot][1] + y, 0.84, 1], k);
      return [s[0], s[1] - 3.2 * Math.sin(Math.PI * k), s[2] - 0.56 * inked, t > DRAWN + 40 ? 0 : s[3]];
    });
    const stop = (t: number, opacity: number, size: number, easing = 'linear'): Keyframe => ({ offset: t / GONE_BY, opacity, transform: `${spot} scale(${size})`, easing });
    const shown = run(this.check, [stop(0, 0, 1), stop(LAND, 0, 1), stop(LAND + 1, 1, 1), stop(DRAWN - 40, 1, 1, 'ease-out'), stop(DRAWN + 90, 1, 1.16, 'ease-in-out'), stop(DRAWN + 330, 1, 1), stop(HOLD, 1, 1, 'ease-in'), stop(GONE_BY, 0, 1)], at, { duration: GONE_BY });
    const line = [0, LAND, DRAWN, GONE_BY].map((t, i) => ({ offset: t / GONE_BY, strokeDashoffset: i < 2 ? 1 : 0, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }));
    this.live.push(shown, run(q(this.check, 'path'), line, at, { duration: GONE_BY }));
    shown.onfinish = end;
  }

  stop(): void {
    this.halt();
    this.crew.clear();
    this.figure = null;
    this.until = 0;
    this.steady = () => GONE;
  }

  private halt(): void {
    window.clearTimeout(this.timer);
    for (const a of this.live) { a.onfinish = null; a.cancel(); }
    this.live = [];
    for (const n of [...this.dots, this.check]) if (n.hasAttribute('style')) n.removeAttribute('style');
  }

  private motion(at: number): Motion { return at < this.until ? this.passing : this.steady; }

  private pass(at: number, ms: number, motion: Motion, tail = 0): void {
    const duration = ms + tail, steps = Math.ceil(duration / 20), next = this.steady;
    this.until = at + ms;
    this.passing = (dot, now) => (now < at + ms ? motion(dot, now) : next(dot, now));
    this.dots.forEach((n, dot) => {
      const spots = Array.from({ length: steps + 1 }, (_, k) => this.passing(dot, at + (duration * k) / steps));
      if (spots.some((s) => s[3] > 0)) this.live.push(run(n, spots.map(frame), at, { duration, fill: tail ? 'forwards' : 'none' }));
    });
  }

  private chosen(ids: string[]): string[] { return [...ids].sort((a, b) => Number(this.crew.has(b)) - Number(this.crew.has(a))).slice(0, CREW); }

  private moved(ids: string[]): boolean {
    const want = this.chosen(ids);
    return want.length !== this.crew.size || want.some((id) => !this.crew.has(id));
  }

  private seat(ids: string[], before: Motion, at: number): boolean {
    const want = this.chosen(ids), gone = [...this.crew.keys()].filter((id) => !want.includes(id));
    for (const id of gone) this.crew.delete(id);
    const ring = [...this.crew.values()].sort((a, b) => a.at - b.at);
    for (const id of want) {
      if (this.crew.has(id)) continue;
      const free = Array.from({ length: CREW }, (_, k) => k + 1).filter((dot) => !ring.some((s) => s.dot === dot));
      const gaps = ring.map((s, k) => (k + 1 < ring.length ? ring[k + 1].at : ring[0].at + TAU) - s.at), wide = gaps.indexOf(Math.max(...gaps));
      const seat = { dot: free.find((dot) => before(dot, at)[3] === 0) ?? free[0], at: ring.length ? ring[wide].at + gaps[wide] / 2 : -0.6 };
      ring.splice(wide + 1, 0, seat);
      this.crew.set(id, seat);
    }
    const first = ring.reduce((sum, s, k) => sum + s.at - (TAU * k) / ring.length, 0) / (ring.length || 1);
    ring.forEach((s, k) => { s.at = first + (TAU * k) / ring.length; });
    return gone.length > 0;
  }
}
