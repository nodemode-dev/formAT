export type Rgb = [number, number, number];

const known = new Map<string, Rgb>();

export function rgb(css: string): Rgb {
  const had = known.get(css);
  if (had) return had;
  const dot = document.createElement('canvas');
  dot.width = dot.height = 1;
  const ctx = dot.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  known.set(css, [r, g, b]);
  return [r, g, b];
}
