import type { Point } from '../../types';
import type { PenPreset } from './PenPreset';

// Canvas y increases downwards. A rising edge makes the upstroke fine and
// the descending stroke broad. Small sizes need a less acute contrast.
export function automaticNib(size: number) {
  const weight = Math.min(1, Math.max(0, (size - 2) / 10));
  return {
    autoNib: true,
    nibAngle: -(32 + weight * 8) * Math.PI / 180,
    minWidthRatio: Math.max(0.14, Math.min(0.65, 0.95 / size)),
    maxWidthRatio: 1,
  };
}

type Corner = { x: number; y: number };

function turn(a: Corner, b: Corner, c: Corner) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

// The swept footprint of a broad nib between two samples is the convex hull
// of their corners. Uniform winding means even a reversal fills without holes.
function sweep(ctx: CanvasRenderingContext2D, corners: Corner[]) {
  corners.sort((a, b) => a.x - b.x || a.y - b.y);
  const edge: Corner[] = [];
  const add = (p: Corner, start: number) => {
    while (edge.length >= start + 2 && turn(edge[edge.length - 2], edge[edge.length - 1], p) <= 0) edge.pop();
    edge.push(p);
  };
  for (const p of corners) add(p, 0);
  const start = edge.length - 1;
  for (let i = corners.length - 2; i >= 0; i--) add(corners[i], start);
  ctx.moveTo(edge[0].x, edge[0].y);
  for (let i = 1; i < edge.length - 1; i++) ctx.lineTo(edge[i].x, edge[i].y);
  ctx.closePath();
}

export function drawNib(ctx: CanvasRenderingContext2D, points: Point[],
  nib: Pick<PenPreset, 'nibAngle' | 'minWidthRatio' | 'maxWidthRatio' | 'smoothing'>, size: number) {
  if (!points.length) return;
  const angle = nib.nibAngle ?? -Math.PI / 5;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const thin = Math.max(0.35, size * (nib.minWidthRatio ?? 0.18) / 2);
  let previous: Corner[] | undefined;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    let { x, y } = p;
    if (i && i < points.length - 1 && nib.smoothing !== 'off') {
      const a = points[i - 1], b = points[i + 1];
      const u = Math.hypot(p.x - a.x, p.y - a.y), v = Math.hypot(b.x - p.x, b.y - p.y);
      // Filter tiny hand tremors but keep deliberate corners and narrow loops.
      if (u && v) {
        const alignment = ((p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y)) / (u * v);
        const amount = Math.max(0, alignment) * Math.min(0.65, 4 / (u + v));
        x += ((a.x - x) * v + (b.x - x) * u) * amount / (u + v);
        y += ((a.y - y) * v + (b.y - y) * u) * amount / (u + v);
      }
    }
    const pressure = Math.max(0, Math.min(1, p.pressure ?? 0.5));
    const broad = size * (nib.maxWidthRatio ?? 1) * (0.65 + 0.7 * pressure) / 2;
    const dx = cos * broad, dy = sin * broad, tx = -sin * thin, ty = cos * thin;
    const stamp = [
      { x: x - dx - tx, y: y - dy - ty }, { x: x + dx - tx, y: y + dy - ty },
      { x: x + dx + tx, y: y + dy + ty }, { x: x - dx + tx, y: y - dy + ty },
    ];
    if (previous) sweep(ctx, previous.concat(stamp));
    else if (points.length === 1) sweep(ctx, stamp);
    previous = stamp;
  }
  ctx.fill();
}
