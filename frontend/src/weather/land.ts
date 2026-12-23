import type { Ctx, Paint } from './scene';

const LAYERS = [
  { token: '--ft-pine-far', base: 0.3, rise: 16, tall: 15, every: 13, bare: 0.24 },
  { token: '--ft-pine', base: 0, rise: 12, tall: 27, every: 19, bare: 0.36 },
];

export class Land {
  private shapes: Path2D[] = [];
  private at = 0;
  private foot = 0;
  private readonly seed = Math.random() * 40;

  place(width: number, height: number): void {
    if (this.at === width && this.foot === height) return;
    this.at = width;
    this.foot = height;
    this.shapes = LAYERS.map((l, n) => {
      const shape = new Path2D(), seed = this.seed + n * 9;
      const ground = (x: number): number => height - 7 - l.base * 34 - l.rise * (0.5 + 0.34 * Math.sin(x / 210 + seed) + 0.16 * Math.sin(x / 83 + seed * 2)) - 15 * (Math.abs(x / width - 0.5) * 2) ** 2;
      shape.moveTo(-4, height + 4);
      for (let x = -4; x <= width + 12; x += 12) shape.lineTo(x, ground(x));
      shape.lineTo(width + 12, height + 4);
      shape.closePath();
      const wood = (x: number): number => 0.5 + 0.3 * Math.sin(x / 97 + seed * 3) + 0.2 * Math.sin(x / 41 + seed);
      for (let x = Math.random() * l.every; x < width; x += l.every * (0.45 + Math.random() * 0.9)) {
        const thick = wood(x);
        if (thick < l.bare) continue;
        const tall = l.tall * (0.55 + 0.65 * thick) * (0.75 + Math.random() * 0.5), y = ground(x) + 2, half = tall * 0.21;
        shape.moveTo(x, y - tall);
        for (const [w, h] of [[0.42, 0.66], [0.2, 0.62], [0.72, 0.34], [0.38, 0.3], [1, 0]]) shape.lineTo(x + half * w, y - tall * h);
        for (const [w, h] of [[1, 0], [0.38, 0.3], [0.72, 0.34], [0.2, 0.62], [0.42, 0.66]]) shape.lineTo(x - half * w, y - tall * h);
        shape.closePath();
      }
      return shape;
    });
  }

  draw(ctx: Ctx, paint: Paint, power: number): void {
    ctx.globalAlpha = power;
    this.shapes.forEach((shape, n) => {
      ctx.fillStyle = paint.ink(LAYERS[n].token);
      ctx.fill(shape);
    });
    ctx.globalAlpha = 1;
  }
}
