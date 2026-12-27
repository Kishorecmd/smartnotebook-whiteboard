import type { Point, ShapeType } from '../types';

export interface RecognisedShape {
  shapeType: Extract<ShapeType, 'line' | 'circle' | 'ellipse' | 'rectangle' | 'triangle' | 'diamond'>;
  start: Point;
  end: Point;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Evenly spaced points, so a slow start does not count more than a fast side. */
function resample(points: Point[], count: number): Point[] {
  const total = points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);
  const step = total / (count - 1);
  const out = [points[0]];
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    const segment = distance(points[i - 1], points[i]);
    while (segment > 0 && out.length < count && travelled + segment >= step * out.length) {
      const t = (step * out.length - travelled) / segment;
      out.push({ x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t });
    }
    travelled += segment;
  }
  return out;
}

/**
 * Turns a hand-drawn line or closed outline into a neat shape, or returns null when it does not clearly look like
 * one. Anything doubtful stays as the teacher drew it. `minSize` is in the same units as the points.
 */
export function recogniseShape(points: Point[], minSize: number): RecognisedShape | null {
  if (points.length < 2) return null;
  const length = points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);
  const first = points[0], last = points[points.length - 1];
  const gap = distance(first, last);
  if (length < minSize) return null;

  if (gap / length > 0.94) {
    const bend = Math.max(...points.map((point) => distanceToSegment(point, first, last)));
    if (bend > gap * 0.08) return null;
    const end = { x: last.x, y: last.y };
    // A nearly level or upright line becomes exactly level or upright.
    const angle = Math.abs(Math.atan2(last.y - first.y, last.x - first.x));
    const level = Math.PI / 36;
    if (angle < level || Math.PI - angle < level) end.y = first.y;
    else if (Math.abs(angle - Math.PI / 2) < level) end.x = first.x;
    return { shapeType: 'line', start: { x: first.x, y: first.y }, end };
  }

  const minX = Math.min(...points.map((p) => p.x)), maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y)), maxY = Math.max(...points.map((p) => p.y));
  const width = maxX - minX, height = maxY - minY;
  if (Math.min(width, height) < minSize / 2 || gap > Math.hypot(width, height) * 0.25) return null;

  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const samples = resample(points, 64);
  const corners = (list: [number, number][]) => {
    const polygon = list.map(([x, y]) => ({ x, y }));
    const perimeter = polygon.reduce((sum, corner, i) => sum + distance(corner, polygon[(i + 1) % polygon.length]), 0);
    return { perimeter, away: (p: Point) => Math.min(...polygon.map((corner, i) => distanceToSegment(p, corner, polygon[(i + 1) % polygon.length]))) };
  };
  const outlines: { shapeType: RecognisedShape['shapeType']; perimeter: number; away: (p: Point) => number }[] = [
    {
      shapeType: 'ellipse',
      perimeter: Math.PI * Math.sqrt((width * width + height * height) / 2),
      away: (p) => {
        const nx = (p.x - cx) / (width / 2), ny = (p.y - cy) / (height / 2);
        const radius = Math.hypot(nx, ny);
        return radius === 0 ? Math.min(width, height) / 2 : (Math.abs(radius - 1) / radius) * Math.hypot(p.x - cx, p.y - cy);
      },
    },
    { shapeType: 'rectangle', ...corners([[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]) },
    { shapeType: 'triangle', ...corners([[cx, minY], [maxX, maxY], [minX, maxY]]) },
    { shapeType: 'diamond', ...corners([[cx, minY], [maxX, cy], [cx, maxY], [minX, cy]]) },
  ];
  const size = Math.sqrt(width * height);
  let best: { shapeType: RecognisedShape['shapeType']; error: number } | null = null;
  for (const outline of outlines) {
    // Drawn once round: a scribble or a spiral travels much further than the outline it fills.
    if (length > outline.perimeter * 1.35 || length < outline.perimeter * 0.7) continue;
    const error = samples.reduce((sum, p) => sum + outline.away(p), 0) / samples.length / size;
    if (!best || error < best.error) best = { shapeType: outline.shapeType, error };
  }
  if (!best || best.error > 0.055) return null;

  const start = { x: minX, y: minY };
  if (best.shapeType === 'ellipse' && Math.max(width, height) / Math.min(width, height) < 1.2) {
    const side = (width + height) / 2;
    return { shapeType: 'circle', start: { x: cx - side / 2, y: cy - side / 2 }, end: { x: cx + side / 2, y: cy + side / 2 } };
  }
  return { shapeType: best.shapeType, start, end: { x: maxX, y: maxY } };
}
