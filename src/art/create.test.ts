import { describe, expect, it } from 'vitest';
import { HitTest } from '../engine/HitTest';
import { createShapeObject, createStrokeObject, validateDocument } from '../models/DocumentModel';
import { artToolOf, readArtPreferences } from '../store/slices/artSlice';
import { PenRegistry } from '../drawing/pens';
import type { FreehandStroke, ToolSettings, WhiteboardObject } from '../types';
import { ACTIVITIES, activityOf, buildActivity, MURALS, picturesFor } from './activities';
import { canErase, objectsInLayer } from './layers';
import { dotsAlong, PICTURES, splitAtMiddle } from './pictures';
import { buildReplay, replayAt, splitIntoSteps } from './replay';
import { smudgeStep, pickUp } from './smudge';
import { soften } from './soften';
import { symmetryCopies } from './symmetry';

const stroke = (extra: Partial<FreehandStroke> = {}, points = Array.from({ length: 11 }, (_, i) => ({ x: i * 10, y: 0 }))): FreehandStroke => ({
  ...createStrokeObject({ tool: 'brush', points, color: '#ff0000', width: 10, opacity: 1 }), artLayer: 'colour', ...extra,
});

describe('soft eraser', () => {
  it('remembers the place along the line, so it stays put when the line is moved', () => {
    const { soft } = soften(stroke(), { x: 42, y: 3 }, 8, 0.3);
    expect(soft).toHaveLength(1);
    expect(soft![0].u).toBeCloseTo(4.2);
    expect(soft![0].r).toBeCloseTo(0.8);
  });
  it('deepens the same place instead of piling up marks', () => {
    const twice = soften(soften(stroke(), { x: 42, y: 0 }, 8, 0.3), { x: 42.5, y: 0 }, 8, 0.3);
    expect(twice.soft).toHaveLength(1);
    expect(twice.soft![0].s).toBeCloseTo(0.51);
  });
  it('keeps the lighter place when another part of the line is rubbed out', () => {
    const pieces = HitTest.areaEraseStroke(soften(stroke({ artStep: 2 }), { x: 80, y: 0 }, 8, 0.3), { x: 30, y: 0 }, 6);
    expect(pieces).toHaveLength(2);
    expect(pieces[0].soft).toBeUndefined();
    const at = pieces[1].points[0].x + pieces[1].soft![0].u * 10;
    expect(at).toBeCloseTo(80);
    expect(pieces.map((piece) => piece.artStep)).toEqual([2, 2]);
  });
});

describe('symmetry', () => {
  it('mirrors a line across the middle', () => {
    const [copy] = symmetryCopies(stroke(), { kind: 'mirror', count: 2, x: 200, y: 0 });
    expect(copy.points[0].x).toBe(400);
    expect(copy.points[10].x).toBe(300);
  });
  it('turns the copies evenly round the centre', () => {
    const copies = symmetryCopies(stroke({}, [{ x: 10, y: 0 }]), { kind: 'radial', count: 4, x: 0, y: 0 });
    expect(copies.map(({ points: [p] }) => [Math.round(p.x), Math.round(p.y)].map((n) => n || 0))).toEqual([[0, 10], [-10, 0], [0, -10]]);
  });
  it('moves and turns a shape', () => {
    const shape = createShapeObject({ shapeType: 'triangle', x: 0, y: 0, width: 20, height: 10, strokeColor: '#000000', strokeWidth: 2, rotation: 0.5 });
    const [copy] = symmetryCopies(shape, { kind: 'mirror', count: 2, x: 50, y: 0 });
    expect(copy).toMatchObject({ x: 80, y: 0, rotation: -0.5 });
  });
});

describe('smudge', () => {
  it('drags colour into clear paper without darkening it', () => {
    const size = 8, red = new Uint8ClampedArray(size * size * 4), clear = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < red.length; i += 4) { red[i] = 255; red[i + 3] = 255; }
    smudgeStep(clear, pickUp(red), size);
    const middle = (4 * size + 4) * 4;
    expect(clear[middle]).toBeGreaterThan(250);
    expect(clear[middle + 3]).toBeGreaterThan(100);
    expect(clear[3]).toBe(0);
  });
});

describe('replay and steps', () => {
  const drawing = (): WhiteboardObject[] => [stroke({ id: 'c', createdAt: 30 }), stroke({ id: 'a', createdAt: 10 }), stroke({ id: 'b1', createdAt: 20 }), stroke({ id: 'b2', createdAt: 20 }),
    stroke({ id: 'printed', createdAt: 1, locked: true }), stroke({ id: 'trace', createdAt: 2, artLayer: 'reference' })];
  it('plays in the order things were drawn, with mirror copies together', () => {
    const replay = buildReplay(drawing());
    expect(replay.parts.map((part) => part.ids)).toEqual([['a'], ['b1', 'b2'], ['c']]);
    const start = replayAt(replay, 0);
    expect([...start.hidden].sort()).toEqual(['a', 'b1', 'b2', 'c']);
    const middle = replayAt(replay, replay.parts[1].start + replay.parts[1].length / 2);
    expect(middle.partial.get('b2')).toBeCloseTo(0.5);
    expect(replayAt(replay, replay.length)).toEqual({ hidden: new Set(), partial: new Map() });
  });
  it('shares a drawing out into steps and leaves printed parts showing', () => {
    const steps = Object.fromEntries(splitIntoSteps(drawing(), 2).map((object) => [object.id, object.artStep]));
    expect(steps).toEqual({ a: 1, b1: 1, b2: 1, c: 2, printed: undefined, trace: undefined });
  });
  it('never rubs out a step that is not showing yet', () => {
    expect(canErase(stroke({ artStep: 3 }), { layer: 'colour', erase: 'all', step: 2 })).toBe(false);
    expect(canErase(stroke({ artStep: 2 }), { layer: 'colour', erase: 'all', step: 2 })).toBe(true);
  });
});

describe('activities', () => {
  const choices = (id: typeof ACTIVITIES[number]['id']) => id === 'mural' ? MURALS.map((one) => one.id) : picturesFor(id).map((one) => one.id);
  it('builds a page for every activity and picture that can be saved and opened again', () => {
    for (const { id, name } of ACTIVITIES.filter((one) => one.id !== 'gallery')) {
      const all = id === 'timed' ? ['a cat'] : choices(id);
      expect(all.length, name).toBeGreaterThan(0);
      for (const choice of all) for (const level of ['easy', 'hard'] as const) {
        const page = buildActivity(id, choice, { level });
        const saved = validateDocument({ version: 1, id: 'd', title: 't', pages: [page], activePageIndex: 0, createdAt: 0, updatedAt: 0 }).pages[0];
        expect(activityOf(saved.objects), `${name} ${choice}`).toBe(id);
        expect(saved.objects).toEqual(page.objects);
        expect(page.objects.every((object) => object.locked && object.artLayer), 'printed parts cannot be rubbed out').toBe(true);
      }
    }
  });
  it('keeps every drawing inside its square', () => {
    for (const { id, lines, edge } of PICTURES) for (const { x, y } of [...lines, edge ?? []].flat()) {
      expect(x >= -1 && x <= 101 && y >= -1 && y <= 101, `${id} ${x},${y}`).toBe(true);
    }
  });
  it('hides the answer, even when the outlines are shown again', () => {
    const { objects } = buildActivity('half', 'butterfly');
    const answer = objects.filter((object) => object.artNote === 'answer');
    expect(answer.length).toBeGreaterThan(3);
    expect(answer.every((object) => !object.visible)).toBe(true);
    expect(objectsInLayer(objects, 'outline').some((object) => object.artNote === 'answer')).toBe(false);
  });
  it('cuts a picture cleanly down the middle', () => {
    for (const { id, lines } of PICTURES.filter((one) => one.same)) for (const line of lines) {
      const { left, right } = splitAtMiddle(line);
      expect(left.flat().every((p) => p.x <= 50.01), id).toBe(true);
      expect(right.flat().every((p) => p.x >= 49.99), id).toBe(true);
    }
  });
  it('puts a dot on every corner and more dots on the harder page', () => {
    const house = PICTURES.find((one) => one.id === 'house')!;
    const easy = dotsAlong(house.edge!, 12), hard = dotsAlong(house.edge!, 26);
    expect(easy).toContainEqual({ x: 50, y: 14 });
    expect(hard.length).toBeGreaterThan(easy.length);
    for (const { id, edge } of PICTURES) if (edge) expect(dotsAlong(edge, 12).length, id).toBeLessThanOrEqual(16);
  });
  it('has a colour for every number', () => {
    for (const { id, colours = [], numbers = [] } of PICTURES) for (const [n] of numbers) expect(colours[n - 1], `${id} ${n}`).toBeDefined();
  });
});

describe('brushes', () => {
  it('leaves the usual pen picker as it was', () => {
    expect(PenRegistry.getAll().some((pen) => pen.group === 'art')).toBe(false);
    for (const id of ['charcoal', 'watercolour', 'spray', 'grass', 'flowers', 'stars', 'leaves']) expect(PenRegistry.get(id)?.group).toBe('art');
  });
  it('remembers the kind of brush, and lights the right button', () => {
    expect(readArtPreferences('{"brushKind":"leaves","pencilKind":"charcoal","eraserMode":"soft"}')).toMatchObject({ brushKind: 'leaves', pencilKind: 'charcoal', eraserMode: 'soft' });
    expect(readArtPreferences('{"brushKind":"glitter"}').brushKind).toBe('brush');
    const settings = (tool: string, activePenId = '') => ({ tool, activePenId }) as unknown as ToolSettings;
    expect([artToolOf(settings('pen', 'charcoal')), artToolOf(settings('pen', 'stars')), artToolOf(settings('smudge'))]).toEqual(['pencil', 'brush', 'brush']);
  });
});
