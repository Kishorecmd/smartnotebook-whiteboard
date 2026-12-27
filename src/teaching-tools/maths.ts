import type { Point, TeachingToolObject } from '../types';
import { rotatePoint } from '../utils/math.utils';

export function protractorFrame(p: TeachingToolObject) {
  const scale = Math.min(p.width / 400, p.height / 230);
  const pivot = { x: p.x + p.width / 2, y: p.y + p.height / 2 };
  const center = rotatePoint({ x: pivot.x, y: pivot.y + 85 * scale }, pivot, p.rotation || 0);
  return { scale, pivot, center, radius: 200 * scale };
}

export function relativePoint(point: Point, p: TeachingToolObject) {
  const { center } = protractorFrame(p);
  const local = rotatePoint(point, center, -(p.rotation || 0));
  return { x: local.x - center.x, y: local.y - center.y };
}

// Use a bounded count instead of repeatedly adding fractional steps.
export function intervals(min: number, max: number, step: number) {
  const count = (max - min) / step;
  if (![min, max, step].every(Number.isFinite) || Math.max(Math.abs(min), Math.abs(max)) > 100000 ||
      step < 0.001 || count < 0.99999999 || count > 100.00000001 || Math.abs(count - Math.round(count)) > 1e-8) return 0;
  return Math.round(count);
}

export function compareParts(a: number, b: number, c: number, d: number) {
  const difference = a * d - b * c;
  return difference === 0 ? '=' : difference < 0 ? '<' : '>';
}
