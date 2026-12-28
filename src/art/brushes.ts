import type { Point } from '../types';
import type { PenPreset } from '../drawing/pens/PenPreset';
import { buildVertices, fillRibbon, sampleAlongPath } from '../drawing/pens/PenEngine';

type Stamp = NonNullable<PenPreset['stamp']>;

const base = {
  icon: '', group: 'art', color: null, size: 24, opacity: 1, smoothing: 'medium', pressureSensitivity: 'low', compositeMode: 'source-over',
  lineCap: 'round', supportsSnapping: false, availableInChildMode: false, legacyTool: 'brush',
} as const;

const stamp = (id: string, name: string, kind: Stamp): PenPreset =>
  ({ ...base, id, name, type: 'brush', renderMode: 'stamp', stamp: kind, smoothing: 'off' });

/** Brushes only Art Studio offers. They are registered with the other pens, so a drawing made with them looks the same everywhere. */
export const ART_PENS: PenPreset[] = [
  { ...base, id: 'charcoal', name: 'Charcoal', type: 'pencil', renderMode: 'crayon', smoothing: 'low', pressureSensitivity: 'high', textureDensity: 0.5, roughness: 1, opacity: 0.75, legacyTool: 'pencil' },
  { ...base, id: 'watercolour', name: 'Watercolour', type: 'brush', renderMode: 'watercolour', smoothing: 'high', compositeMode: 'multiply' },
  { ...base, id: 'spray', name: 'Spray paint', type: 'brush', renderMode: 'spray' },
  stamp('grass', 'Grass', 'grass'), stamp('flowers', 'Flowers', 'flower'), stamp('stars', 'Stars', 'star'), stamp('leaves', 'Leaves', 'leaf'),
];

/** The same number every time for the same mark, so finished work never shimmers when the page is redrawn. */
export function markRandom(seed: number, index: number): number {
  let n = Math.imul(seed ^ Math.imul(index + 1, 374761393), 668265263);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

/** Several see-through washes, each a little different at the edge, so paint pools in the middle and fades outwards. */
export function drawWatercolour(ctx: CanvasRenderingContext2D, preset: PenPreset, points: Point[], size: number, opacity: number): void {
  const seed = preset.textureSeed ?? 1;
  const vertices = buildVertices(points, preset, size);
  [1, 0.9, 0.76, 0.56].forEach((width, wash) => {
    ctx.globalAlpha = opacity * (wash === 0 ? 0.14 : 0.13);
    fillRibbon(ctx, vertices.map((v) => {
      // Tied to the place on the page, not the point number, so a slow line is as smooth as a quick one.
      const wave = Math.sin(v.x / size * 1.7 + seed % 7 + wash * 2) + Math.cos(v.y / size * 1.9 + seed % 5 + wash);
      return { ...v, width: v.width * (width + wave * 0.045) };
    }));
  });
}

export function drawSpray(ctx: CanvasRenderingContext2D, preset: PenPreset, points: Point[], size: number): void {
  const seed = preset.textureSeed ?? 1;
  const marks = sampleAlongPath(points, Math.max(2, size * 0.16));
  const each = points.length === 1 ? 40 : 12;
  ctx.beginPath();
  marks.forEach((mark, i) => {
    for (let j = 0; j < each; j++) {
      const n = i * each + j;
      const angle = markRandom(seed, n * 3) * Math.PI * 2;
      const away = Math.pow(markRandom(seed, n * 3 + 1), 0.75) * size / 2;
      const dot = 0.5 + markRandom(seed, n * 3 + 2) * Math.max(0.9, size * 0.028);
      ctx.rect(mark.x + Math.cos(angle) * away - dot / 2, mark.y + Math.sin(angle) * away - dot / 2, dot, dot);
    }
  });
  ctx.fill();
}

const STAMP_GAP: Record<Stamp, number> = { grass: 0.42, flower: 1.05, star: 1.05, leaf: 0.62 };

export function drawStamps(ctx: CanvasRenderingContext2D, preset: PenPreset, points: Point[], color: string, size: number): void {
  const kind = preset.stamp ?? 'star', seed = preset.textureSeed ?? 1;
  sampleAlongPath(points, Math.max(3, size * STAMP_GAP[kind])).forEach((mark, i) => {
    const pick = (n: number) => markRandom(seed, i * 8 + n);
    const r = size / 2 * (0.72 + pick(0) * 0.28);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    if (kind === 'grass') {
      // Grass grows upwards whichever way the brush goes.
      for (let blade = 0; blade < 3; blade++) {
        const lean = (blade - 1) * 0.35 + (pick(1 + blade) - 0.5) * 0.5, foot = (blade - 1) * r * 0.34;
        ctx.beginPath();
        ctx.moveTo(foot - r * 0.13, r);
        ctx.quadraticCurveTo(foot + lean * r * 0.2, 0, foot + lean * r, -r * (0.6 + pick(4 + blade) * 0.4));
        ctx.quadraticCurveTo(foot + lean * r * 0.5, 0, foot + r * 0.13, r);
        ctx.fill();
      }
    } else if (kind === 'flower') {
      ctx.rotate(pick(1) * Math.PI);
      for (let petal = 0; petal < 5; petal++) {
        const a = petal / 5 * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = /^#(f|e)[a-f0-9][b-e]/i.test(color) ? '#f97316' : '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'star') {
      ctx.rotate((pick(1) - 0.5) * 0.9);
      ctx.beginPath();
      for (let point = 0; point < 10; point++) {
        const a = point / 10 * Math.PI * 2 - Math.PI / 2, reach = point % 2 ? r * 0.45 : r;
        ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.rotate(mark.angle + (i % 2 ? 0.75 : -0.75));
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, 0);
      ctx.quadraticCurveTo(r * 0.35, -r * 0.6, r, 0);
      ctx.quadraticCurveTo(r * 0.35, r * 0.6, -r * 0.2, 0);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha *= 0.55;
      ctx.lineWidth = Math.max(0.6, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.8, 0);
      ctx.stroke();
    }
    ctx.restore();
  });
}
