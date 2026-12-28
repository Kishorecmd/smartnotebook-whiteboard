import type { ArtSymmetry, BoundingBox, FreehandStroke, Point, ShapeObject } from '../types';
import { calculateBoundingBox, generateId } from '../utils';

type Move = (point: Point) => Point;

/** How each extra copy of a line is placed. The line itself is not included. */
export function symmetryMoves({ kind, count, x, y }: ArtSymmetry): Move[] {
  if (kind === 'mirror') return [(p) => ({ ...p, x: 2 * x - p.x })];
  return Array.from({ length: Math.max(2, count) - 1 }, (_, i) => {
    const turn = (i + 1) / count * Math.PI * 2, cos = Math.cos(turn), sin = Math.sin(turn);
    return (p: Point) => ({ ...p, x: x + (p.x - x) * cos - (p.y - y) * sin, y: y + (p.x - x) * sin + (p.y - y) * cos });
  });
}

/** The other copies of a finished line or shape. */
export function symmetryCopies<T extends FreehandStroke | ShapeObject>(object: T, symmetry: ArtSymmetry): T[] {
  return symmetryMoves(symmetry).map((move, i) => {
    const id = generateId(object.type);
    if (object.points?.length) {
      const points = object.points.map(move), box = calculateBoundingBox(points);
      return { ...object, id, points, x: box.minX, y: box.minY, width: object.type === 'stroke' ? object.width : Math.max(1, box.width), height: Math.max(1, box.height) };
    }
    const centre = move({ x: object.x + object.width / 2, y: object.y + object.height / 2 });
    const rotation = symmetry.kind === 'mirror' ? -object.rotation : object.rotation + (i + 1) / symmetry.count * Math.PI * 2;
    return { ...object, id, x: centre.x - object.width / 2, y: centre.y - object.height / 2, rotation };
  });
}

/** Sets the canvas up to draw each copy of a shape while it is still being dragged out. */
export function eachSymmetryView(ctx: CanvasRenderingContext2D, { kind, count, x, y }: ArtSymmetry, draw: () => void): void {
  for (let i = 1; i < (kind === 'mirror' ? 2 : count); i++) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'mirror') ctx.scale(-1, 1);
    else ctx.rotate(i / count * Math.PI * 2);
    ctx.translate(-x, -y);
    draw();
    ctx.restore();
  }
}

/** Dashed guides, on the screen only: never part of the drawing, a save or a print. */
export function drawSymmetryGuides(ctx: CanvasRenderingContext2D, symmetry: ArtSymmetry, view: BoundingBox, zoom: number): void {
  const { x, y, kind, count } = symmetry;
  const reach = Math.hypot(view.width, view.height) + Math.hypot(x - view.minX, y - view.minY);
  ctx.save();
  ctx.strokeStyle = 'rgba(109, 74, 214, 0.55)';
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([8 / zoom, 7 / zoom]);
  ctx.beginPath();
  if (kind === 'mirror') { ctx.moveTo(x, y - reach); ctx.lineTo(x, y + reach); }
  else for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 - Math.PI / 2;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
  }
  ctx.stroke();
  ctx.restore();
}
