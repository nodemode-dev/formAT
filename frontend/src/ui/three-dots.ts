import { el } from './dom';

export type Figure = 'think' | 'write' | 'work' | 'wait';
type Spot = [x: number, y: number, size: number, ink: number];

const TAU = Math.PI * 2;
const FRAMES = 60;
const BRIDGE = 340;
const PERIOD: Record<Figure, number> = { think: 5200, write: 1300, work: 2700, wait: 2600 };

const swing = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

const FIGURES: Record<Figure, (dot: number, t: number) => Spot> = {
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

const run = (dot: HTMLElement, frames: Keyframe[], timing: KeyframeEffectOptions): Animation => {
  const a = new Animation(new KeyframeEffect(dot, frames, timing), document.timeline);
  a.play();
  return a;
};
const pose = ([x, y, size]: Spot): string => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${size.toFixed(3)})`;

export class ThreeDots {
  readonly root = el('<span class="ft-dots" aria-hidden="true"><i></i><i></i><i></i></span>');
  private readonly dots = Array.from(this.root.children) as HTMLElement[];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private figure: Figure | null = null;
  private live: Animation[] = [];

  play(figure: Figure): void {
    if (figure === this.figure) return;
    const from = this.figure && !this.calm.matches ? this.dots.map((d) => { const s = getComputedStyle(d); return { transform: s.transform, opacity: s.opacity }; }) : null;
    this.stop();
    this.figure = figure;
    this.root.dataset.figure = figure;
    this.dots.forEach((d, i) => {
      const at = (t: number): Keyframe => { const s = FIGURES[figure](i, t % 1); return { transform: pose(s), opacity: s[3].toFixed(3) }; };
      if (this.calm.matches) { Object.assign(d.style, { transform: pose([(i - 1) * 7.6, 0, 0.9, 1]), opacity: '1' }); return; }
      const frames = Array.from({ length: FRAMES + 1 }, (_, k) => at(k / FRAMES));
      const loop = { duration: PERIOD[figure], iterations: Infinity, delay: from ? BRIDGE : 0 };
      if (from) this.live.push(run(d, [from[i], at(0)], { duration: BRIDGE, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)', fill: 'forwards' }));
      this.live.push(run(d, frames, loop));
    });
  }

  stop(): void {
    this.figure = null;
    for (const a of this.live) a.cancel();
    this.live = [];
  }
}
