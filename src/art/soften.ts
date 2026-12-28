import type { FreehandStroke, Point, SoftDab, WhiteboardObject } from '../types';
import { getObjectBoundingBox, rotatePoint } from '../utils';

const MAX_DABS = 500;

/** Where along a line a point is nearest, as a place between its points: 12.4 is a little past the thirteenth. */
function nearestAlong(points: Point[], at: Point): number {
  let best = 0, least = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[Math.min(i + 1, points.length - 1)];
    const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, ((at.x - a.x) * dx + (at.y - a.y) * dy) / length)) : 0;
    const away = Math.hypot(a.x + dx * t - at.x, a.y + dy * t - at.y);
    if (away < least) { least = away; best = i + t; }
  }
  return best;
}

const sizeOf = (object: WhiteboardObject) => Math.max(1, object.width);

/**
 * Lightens part of an object. Lines remember how far along they were rubbed and pictures remember the place within
 * their frame, so the lighter part stays put when the drawing is moved, turned or resized.
 */
export function soften<T extends WhiteboardObject>(object: T, at: Point, radius: number, strength: number): T {
  let u: number, v: number | undefined;
  if (object.type === 'stroke') u = nearestAlong(object.points, at);
  else {
    const centre = { x: object.x + object.width / 2, y: object.y + object.height / 2 };
    const local = object.rotation ? rotatePoint(at, centre, -object.rotation) : at;
    u = (local.x - object.x) / sizeOf(object);
    v = (local.y - object.y) / Math.max(1, object.height);
  }
  const dab: SoftDab = { u, v, r: radius / sizeOf(object), s: strength };
  const place = placeOf(object, dab);
  const soft = object.soft ?? [];
  // Rubbing the same spot again deepens it instead of adding a new mark each time.
  const again = soft.findIndex((other) => {
    const there = placeOf(object, other);
    return Math.abs(other.r - dab.r) < dab.r * 0.2 && Math.hypot(there.x - place.x, there.y - place.y) < radius * 0.25;
  });
  const next = again === -1 ? [...soft, dab] : soft.map((other, i) => i === again ? { ...other, s: 1 - (1 - other.s) * (1 - strength) } : other);
  return { ...object, soft: next.slice(-MAX_DABS) };
}

/** Keeps the lighter places when part of a line is rubbed out and the line is no longer the same length. */
export function carrySoft(stroke: FreehandStroke, points: Point[]): SoftDab[] | undefined {
  const kept = (stroke.soft ?? []).flatMap((dab) => {
    const at = placeOf(stroke, dab), u = nearestAlong(points, at), near = pointAt(points, u);
    return Math.hypot(near.x - at.x, near.y - at.y) <= dab.r * stroke.width ? [{ ...dab, u }] : [];
  });
  return kept.length ? kept : undefined;
}

function pointAt(points: Point[], u: number): Point {
  const i = Math.min(points.length - 1, Math.max(0, Math.floor(u)));
  const a = points[i], b = points[Math.min(i + 1, points.length - 1)], t = Math.min(1, Math.max(0, u - i));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function placeOf(object: WhiteboardObject, { u, v = 0 }: SoftDab): Point {
  if (object.type === 'stroke') return pointAt(object.points, u);
  const point = { x: object.x + u * object.width, y: object.y + v * object.height };
  return object.rotation ? rotatePoint(point, { x: object.x + object.width / 2, y: object.y + object.height / 2 }, object.rotation) : point;
}

let scratch: HTMLCanvasElement | null = null;

/** Draws an object that has been softened: once on a clear sheet, rubbed lighter there, then laid on the page. */
export function drawSoftened(ctx: CanvasRenderingContext2D, object: WhiteboardObject, darkens: boolean, draw: (ctx: CanvasRenderingContext2D) => void): void {
  const view = ctx.getTransform();
  const box = getObjectBoundingBox(object, 12);
  const spare = object.rotation ? Math.hypot(object.width, object.height) / 2 : 0;
  const corners = [[box.minX - spare, box.minY - spare], [box.maxX + spare, box.minY - spare], [box.maxX + spare, box.maxY + spare], [box.minX - spare, box.maxY + spare]]
    .map(([x, y]) => ({ x: view.a * x + view.c * y + view.e, y: view.b * x + view.d * y + view.f }));
  const left = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x)))), top = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))));
  const width = Math.min(ctx.canvas.width, Math.ceil(Math.max(...corners.map((p) => p.x)))) - left;
  const height = Math.min(ctx.canvas.height, Math.ceil(Math.max(...corners.map((p) => p.y)))) - top;
  if (width <= 0 || height <= 0) return;

  scratch ??= document.createElement('canvas');
  if (scratch.width < width) scratch.width = width;
  if (scratch.height < height) scratch.height = height;
  const sheet = scratch.getContext('2d');
  if (!sheet) { draw(ctx); return; }
  sheet.setTransform(1, 0, 0, 1, 0, 0);
  sheet.globalCompositeOperation = 'source-over';
  sheet.globalAlpha = 1;
  sheet.clearRect(0, 0, width, height);
  sheet.setTransform(view.a, view.b, view.c, view.d, view.e - left, view.f - top);
  draw(sheet);
  sheet.globalCompositeOperation = 'destination-out';
  for (const dab of object.soft ?? []) {
    const { x, y } = placeOf(object, dab), r = Math.max(0.5, dab.r * sizeOf(object));
    const fade = sheet.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, `rgba(0,0,0,${dab.s})`);
    // Rubbed right out has a clean edge; lightening fades away to nothing.
    fade.addColorStop(0.55, `rgba(0,0,0,${dab.s === 1 ? 1 : dab.s * 0.75})`);
    if (dab.s === 1) fade.addColorStop(0.92, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    sheet.fillStyle = fade;
    sheet.fillRect(x - r, y - r, r * 2, r * 2);
  }
  sheet.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (darkens) ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(scratch, 0, 0, width, height, left, top, width, height);
  ctx.restore();
}
