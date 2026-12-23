import { clamp, TAU, type Ctx, type Paint } from './scene';
import { rgb } from './tint';

export interface Star { x: number; y: number; size: number; warm: boolean; pace: number; phase: number; lit: number }

const COOL = '--ft-star', WARM = '--ft-star-warm';
const HALO = 32;

export class Stars {
  items: Star[] = [];
  private halos: HTMLCanvasElement[] = [];
  private paint: Paint | null = null;
  private wide = 0;
  private high = 0;

  place(width: number, height: number, want: number): void {
    const kx = this.wide ? width / this.wide : 1, ky = this.high ? height / this.high : 1;
    for (const s of this.items) { s.x *= kx; s.y *= ky; }
    this.wide = width;
    this.high = height;
    while (this.items.length > want) this.items.pop();
    while (this.items.length < want) this.items.push(this.make(this.items.length));
  }

  private make(n: number): Star {
    const die = Math.random();
    return {
      x: ((n * 0.754877 + Math.random() * 0.09) % 1) * this.wide, y: ((n * 0.56984 + Math.random() * 0.09) % 1) ** 1.12 * this.high,
      size: die < 0.72 ? 0.5 + Math.random() * 0.45 : die < 0.94 ? 1 + Math.random() * 0.5 : 1.6 + Math.random() * 0.6, warm: Math.random() < 0.22, pace: TAU / (4 + Math.random() * 6), phase: Math.random() * TAU, lit: 0,
    };
  }

  private mix(paint: Paint): void {
    this.paint = paint;
    this.halos = [COOL, WARM].map((token) => {
      const [r, g, b] = rgb(paint.ink(token)), art = document.createElement('canvas');
      art.width = art.height = HALO * 2;
      const c = art.getContext('2d') as Ctx, glow = c.createRadialGradient(HALO, HALO, 0, HALO, HALO, HALO);
      glow.addColorStop(0, `rgba(${r},${g},${b},.5)`);
      glow.addColorStop(0.22, `rgba(${r},${g},${b},.14)`);
      glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
      c.fillStyle = glow;
      c.fillRect(0, 0, HALO * 2, HALO * 2);
      return art;
    });
  }

  draw(ctx: Ctx, paint: Paint, clock: number, power: number): void {
    if (this.paint !== paint) this.mix(paint);
    for (const warm of [false, true]) {
      ctx.fillStyle = paint.ink(warm ? WARM : COOL);
      for (const s of this.items) {
        if (s.warm !== warm) continue;
        const lit = clamp((0.46 + 0.2 * s.size) * (0.8 + 0.2 * Math.sin(clock * s.pace + s.phase)) + s.lit * 0.5, 0, 1) * power, r = s.size * (1 + 0.5 * s.lit);
        if (s.size > 1.55 || s.lit > 0.05) {
          const w = 7 * s.size + 9 * s.lit;
          ctx.globalAlpha = lit * 0.8;
          ctx.drawImage(this.halos[warm ? 1 : 0], s.x - w, s.y - w, w * 2, w * 2);
        }
        ctx.globalAlpha = lit;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
