import { describe, expect, it } from 'vitest';
import { AddStrokeCommand } from '../engine/commands/AddStrokeCommand';
import { HitTest } from '../engine/HitTest';
import { floodRegion } from '../engine/workers/floodRegion';
import { createShapeObject, createStrokeObject, ImageObjectSchema } from '../models/DocumentModel';
import { readArtPreferences } from '../store/slices/artSlice';
import type { ArtLayer, ImageObject, WhiteboardObject } from '../types';
import { hexToHsv, hsvToHex, mixPaint } from './colour';
import { canErase, insertInLayer, isLayerHidden, layerOf } from './layers';

const stroke = (artLayer?: ArtLayer, at = 0) => ({
  ...createStrokeObject({ tool: 'pencil', points: [{ x: at, y: 0 }, { x: at + 10, y: 10 }], color: '#000000', width: 2, opacity: 1 }), artLayer,
});
const picture = (extra: Partial<ImageObject> = {}): ImageObject => ({
  id: `p${Math.random()}`, type: 'image', x: 0, y: 0, width: 100, height: 100, rotation: 0, zIndex: 0, visible: true, locked: false,
  mimeType: 'image/png', originalWidth: 100, originalHeight: 100, createdAt: 0, updatedAt: 0, ...extra,
});
const build = (...objects: WhiteboardObject[]) => objects.reduce(insertInLayer, [] as WhiteboardObject[]);
const layers = (list: WhiteboardObject[]) => list.map((object) => object.artLayer);

describe('layers', () => {
  it('keeps colour under the outlines and corrections on top, whatever order they were drawn in', () => {
    const list = build(stroke('teacher'), stroke('outline'), stroke('colour'), picture({ artLayer: 'reference' }), stroke('outline'), stroke('colour'));
    expect(layers(list)).toEqual(['reference', 'colour', 'colour', 'outline', 'outline', 'teacher']);
  });

  it('exports in the same order as the screen, since exports sort by zIndex', () => {
    const list = build(stroke('outline'), stroke('colour'), stroke('teacher'), stroke('colour'), picture({ artLayer: 'reference' }));
    expect([...list].sort((a, b) => a.zIndex - b.zIndex).map((o) => o.id)).toEqual(list.map((o) => o.id));
  });

  it('colours over a picture that was already on the page', () => {
    const page = picture();
    const list = insertInLayer([stroke(), page], stroke('colour'));
    expect(list.indexOf(page)).toBeLessThan(list.length - 1);
    expect(list[list.length - 1].artLayer).toBe('colour');
  });

  it('colours on top of a white frame on a lesson page', () => {
    const frame = { ...createShapeObject({ shapeType: 'rectangle', x: 0, y: 0, width: 100, height: 100, strokeColor: '#0000ff', fillColor: '#ffffff', strokeWidth: 2 }) };
    const list = insertInLayer([stroke(), frame], stroke('colour'));
    expect(list[2].artLayer).toBe('colour');
    expect(canErase(frame, { layer: 'outline', erase: 'all' })).toBe(false);
  });

  it('treats old lines as outlines, and an example beside the drawing as no layer', () => {
    expect(layerOf(stroke())).toBe('outline');
    expect(layerOf(picture({ artLayer: 'reference', metadata: { artPanel: true } }))).toBeNull();
  });

  it('is hidden only when everything on it is', () => {
    expect(isLayerHidden([], 'colour')).toBe(false);
    expect(isLayerHidden([{ ...stroke('colour'), visible: false }, stroke('colour')], 'colour')).toBe(false);
    expect(isLayerHidden([{ ...stroke('colour'), visible: false }], 'colour')).toBe(true);
  });

  it('puts a stroke back on its layer after undo and redo', () => {
    let list: WhiteboardObject[] = [stroke('outline')];
    const command = new AddStrokeCommand(stroke('colour'), () => list, (next) => { list = next; });
    command.execute(); command.undo(); command.redo();
    expect(layers(list)).toEqual(['colour', 'outline']);
  });
});

describe('eraser', () => {
  it('leaves the tracing picture, locked work and other layers alone', () => {
    const all = { layer: 'outline', erase: 'all' } as const;
    expect(canErase(picture({ artLayer: 'reference' }), all)).toBe(false);
    expect(canErase({ ...stroke('outline'), locked: true }, all)).toBe(false);
    expect(canErase(stroke('outline'), all)).toBe(true);
    expect(canErase(stroke('outline'), { layer: 'colour', erase: 'colour' })).toBe(false);
    expect(canErase(picture(), undefined)).toBe(true);
  });

  it('keeps the look and layer of what is left of a line', () => {
    const line = { ...createStrokeObject({ tool: 'crayon', points: Array.from({ length: 21 }, (_, i) => ({ x: i * 10, y: 0 })), color: '#ff0000', width: 8, opacity: 1 }),
      penId: 'crayon', penSettings: { renderMode: 'crayon' }, artLayer: 'colour' as const };
    const left = HitTest.areaEraseStroke(line as never, { x: 100, y: 0 }, 12);
    expect(left).toHaveLength(2);
    expect(left.every((part) => part.penId === 'crayon' && part.penSettings?.renderMode === 'crayon' && part.artLayer === 'colour')).toBe(true);
  });
});

/** A white sheet with a black box drawn on it, 2 pixels thick. */
function sheet(size = 60, opening = 0) {
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  const ink = (x: number, y: number) => data.set([0, 0, 0, 255], (y * size + x) * 4);
  for (let i = 15; i <= 45; i++) for (const d of [0, 1]) {
    if (!(i >= 30 && i < 30 + opening)) ink(i, 15 + d);
    ink(i, 44 + d); ink(15 + d, i); ink(44 + d, i);
  }
  return { data, size, painted: (mask: Uint8Array, x: number, y: number) => mask[y * size + x] === 1 };
}

describe('paint bucket', () => {
  it('fills a closed shape to its corners and nothing outside', () => {
    const { data, size, painted } = sheet();
    const { mask, open, bounds } = floodRegion(data, size, size, 30, 30, { gap: 14, under: 2 });
    expect(open).toBe(false);
    expect(painted(mask, 17, 17)).toBe(true);
    expect(painted(mask, 5, 5)).toBe(false);
    expect(bounds).toEqual({ minX: 17, minY: 17, maxX: 43, maxY: 43 });
  });

  it('closes a small opening a child left in the line', () => {
    const { data, size, painted } = sheet(60, 4);
    const { mask, open } = floodRegion(data, size, size, 30, 32, { gap: 14 });
    expect(open).toBe(false);
    expect(painted(mask, 30, 40)).toBe(true);
    expect(painted(mask, 18, 18)).toBe(true);
    expect(painted(mask, 30, 5)).toBe(false);
  });

  it('says so when the opening is too wide, and when the tap is outside', () => {
    const wide = sheet(60, 13);
    expect(floodRegion(wide.data, 60, 60, 30, 32, { gap: 6 }).open).toBe(true);
    expect(floodRegion(sheet().data, 60, 60, 3, 3, { gap: 14 }).open).toBe(true);
  });

  it('goes under the soft edge of a line so no pale rim is left', () => {
    const { data, size, painted } = sheet();
    for (let y = 17; y <= 43; y++) data.set([128, 128, 128, 255], (y * size + 17) * 4);
    expect(painted(floodRegion(data, size, size, 30, 30, { under: 0 }).mask, 17, 30)).toBe(false);
    expect(painted(floodRegion(data, size, size, 30, 30, { under: 2 }).mask, 17, 30)).toBe(false);
    for (let y = 17; y <= 43; y++) data.set([170, 170, 170, 255], (y * size + 17) * 4);
    expect(painted(floodRegion(data, size, size, 30, 30, { under: 2 }).mask, 17, 30)).toBe(true);
    expect(painted(floodRegion(data, size, size, 30, 30, { under: 2 }).mask, 16, 30)).toBe(false);
  });
});

describe('colours', () => {
  it('turns the wheel there and back', () => {
    for (const hex of ['#dc2626', '#facc15', '#15803d', '#1d4ed8', '#ffffff', '#1e293b']) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
  });

  it('mixes like paint', () => {
    const hue = (a: string, b: string) => hexToHsv(mixPaint(a, b, 0.5)).h;
    expect(hue('#1d4ed8', '#facc15')).toBeGreaterThan(80);
    expect(hue('#1d4ed8', '#facc15')).toBeLessThan(160);
    expect(hue('#dc2626', '#facc15')).toBeGreaterThan(12);
    expect(hue('#dc2626', '#facc15')).toBeLessThan(45);
    expect(hue('#dc2626', '#1d4ed8')).toBeGreaterThan(255);
    expect(mixPaint('#dc2626', '#1d4ed8', 0)).toBe('#dc2626');
  });
});

describe('saving', () => {
  it('keeps the layer and the fading of a picture, and drops a layer it does not know', () => {
    const kept = ImageObjectSchema.parse(picture({ artLayer: 'reference', opacity: 0.35 }));
    expect(kept).toMatchObject({ artLayer: 'reference', opacity: 0.35 });
    expect(ImageObjectSchema.parse({ ...picture(), artLayer: 'glitter' }).artLayer).toBeUndefined();
  });

  it('repairs damaged preferences one value at a time', () => {
    expect(readArtPreferences('not json').sizes.pencil).toBe(4);
    const read = readArtPreferences(JSON.stringify({ line: '#ff0000', paint: 'red', sizes: { pencil: 9, crayon: 9000 }, recent: 'x' }));
    expect(read).toMatchObject({ line: '#ff0000', paint: '#f97316', recent: [] });
    expect(read.sizes).toMatchObject({ pencil: 9, crayon: 20 });
  });
});
