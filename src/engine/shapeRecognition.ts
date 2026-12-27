import type { Point, ShapeType } from '../types';

/** How long to hold still at the end of a stroke before it is read as a shape. */
export const HOLD_MS = 700;
/** How far, in screen pixels, a hand may tremble and still count as holding still. */
export const HOLD_SLOP = 7;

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

/**
 * The recognised shape as a path the same pen can draw, so a neat highlighter line
 * is still see-through and a neat crayon circle still looks like crayon. Closed
 * shapes start halfway along a side, where the ends meet without a notch.
 */
export function neatOutline({ shapeType, start, end }: RecognisedShape, step: number): Point[] {
  const along = (a: Point, b: Point): Point[] => {
    const count = Math.max(2, Math.min(200, Math.round(distance(a, b) / step)));
    return Array.from({ length: count + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / count, y: a.y + ((b.y - a.y) * i) / count }));
  };
  if (shapeType === 'line') return along(start, end);

  const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  if (shapeType === 'circle' || shapeType === 'ellipse') {
    let rx = (right - left) / 2, ry = (bottom - top) / 2;
    if (shapeType === 'circle') rx = ry = Math.min(rx, ry);
    const count = Math.max(48, Math.min(240, Math.round((Math.PI * (rx + ry)) / step)));
    return Array.from({ length: count + 1 }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });
  }

  const corners: Point[] = shapeType === 'triangle'
    ? [{ x: cx, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]
    : shapeType === 'diamond'
      ? [{ x: cx, y: top }, { x: right, y: cy }, { x: cx, y: bottom }, { x: left, y: cy }]
      : [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  const middle = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  const stops = [middle, ...corners.slice(1), corners[0], middle];
  // Each corner appears twice, which keeps it sharp when the path is smoothed.
  return stops.slice(1).flatMap((stop, i) => along(stops[i], stop));
}
