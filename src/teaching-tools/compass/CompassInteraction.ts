import type { CompassObject, CircleObject, ArcObject, Point, HandleType } from '../../types';
import { distance, distanceToSegment } from '../../utils/math.utils';

export type RoundObject = CompassObject | CircleObject | ArcObject;
export const tau = Math.PI * 2;
export const degrees = (angle: number) => ((angle * 180 / Math.PI) % 360 + 360) % 360;

export function withRadius<T extends RoundObject>(obj: T, radius: number, cx = obj.centerX, cy = obj.centerY): T {
  return { ...obj, centerX: cx, centerY: cy, radius, x: cx - radius, y: cy - radius,
    width: radius * 2, height: radius * 2 };
}

// Keep the hinge on the same side throughout a full rotation.
export function handles(obj: CompassObject) {
  const needle = { x: obj.centerX, y: obj.centerY };
  const dx = Math.cos(obj.angle) * obj.radius, dy = Math.sin(obj.angle) * obj.radius;
  const pencil = { x: needle.x + dx, y: needle.y + dy };
  const hinge = { x: needle.x + dx / 2 + dy * Math.sqrt(3) / 2,
    y: needle.y + dy / 2 - dx * Math.sqrt(3) / 2 };
  return { needle, pencil, hinge };
}

export function hitsRound(point: Point, obj: RoundObject, tolerance: number) {
  if (!obj.visible) return false;
  if (obj.type === 'compass') {
    const { needle, pencil, hinge } = handles(obj);
    return Math.min(distanceToSegment(point, needle, hinge), distanceToSegment(point, pencil, hinge)) <= tolerance + 5
      || distance(point, hinge) <= tolerance + 16;
  }
  const dx = point.x - obj.centerX, dy = point.y - obj.centerY;
  const margin = tolerance + obj.strokeWidth / 2;
  if (Math.abs(Math.hypot(dx, dy) - obj.radius) > margin) return false;
  if (obj.type === 'circle' || obj.endAngle - obj.startAngle >= tau) return true;
  const swept = ((Math.atan2(dy, dx) - obj.startAngle) % tau + tau) % tau;
  return swept <= obj.endAngle - obj.startAngle ||
    [obj.startAngle, obj.endAngle].some(a => Math.hypot(dx - obj.radius * Math.cos(a), dy - obj.radius * Math.sin(a)) <= margin);
}

export class CompassInteraction {
  static hitTestCompass(point: Point, obj: CompassObject, zoom = 1, handleRadiusPx = 24): HandleType | null {
    const { needle, pencil, hinge } = handles(obj);
    const targets: [HandleType, number][] = [
      ['compass-needle', distance(point, needle)], ['compass-pencil', distance(point, pencil)],
      ['compass-body', distance(point, hinge)],
    ];
    const [name, nearest] = targets.sort((a, b) => a[1] - b[1])[0];
    return nearest * Math.max(zoom, 0.1) <= handleRadiusPx ? name : null;
  }
}

export function measurements(c: CompassObject) {
  const radius = c.radius / (c.pixelsPerCm ?? 40);
  return 'R ' + Number(radius.toFixed(2)) + ' cm  ·  Ø ' + Number((2 * radius).toFixed(2)) +
    ' cm  ·  ' + (Math.round(degrees(c.angle)) % 360) + '°';
}

export function construction(c: CompassObject, sweep: number, colour: string, width: number, id: string): CircleObject | ArcObject {
  const common = {
    id, centerX: c.centerX, centerY: c.centerY, radius: c.radius, strokeColor: colour,
    x: c.centerX - c.radius, y: c.centerY - c.radius, width: c.radius * 2, height: c.radius * 2,
    opacity: 1, strokeWidth: width, rotation: 0, visible: true, locked: false,
    createdAt: Date.now(), updatedAt: Date.now(), zIndex: c.zIndex + 1,
  };
  return sweep === 360 ? { ...common, type: 'circle' } :
    { ...common, type: 'arc', startAngle: c.angle, endAngle: c.angle + sweep * Math.PI / 180 };
}
