import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waxGrain } from '../../drawing/pens/crayon/CrayonTexture';
import { StrokeRenderer } from '../../canvas/StrokeRenderer';
import { BUILT_IN_PENS, PenRegistry, patternForSize } from '../../drawing/pens';
import { drawingColour } from '../../store/slices/toolSlice';
import type { FreehandStroke, Point, ShapeObject, ToolSettings, WhiteboardObject } from '../../types';
import { isDarkColour } from '../../utils/color.utils';
import { neatOutline } from '../shapeRecognition';
import type { WhiteboardEngine } from '../WhiteboardEngine';
import { MagicPenTool } from './MagicPenTool';
import { PenFamilyTool } from './PenFamilyTool';

/** Records each drawing call with the settings in force at that moment. */
function recorder() {
  const calls: { op: string; blend: string; alpha: number; radius?: number }[] = [];
  let radius: number | undefined;
  const ctx: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
  const path: Point[] = [];
  const saved: { alpha: unknown; blend: unknown }[] = [];
  ctx.save = () => saved.push({ alpha: ctx.globalAlpha, blend: ctx.globalCompositeOperation });
  ctx.restore = () => { const last = saved.pop(); if (last) { ctx.globalAlpha = last.alpha; ctx.globalCompositeOperation = last.blend; } };
  ctx.beginPath = () => { radius = undefined; };
  ctx.arc = (_x: number, _y: number, r: number) => { radius = r; };
  for (const op of ['moveTo', 'lineTo', 'closePath', 'quadraticCurveTo', 'setLineDash']) ctx[op] = () => {};
  for (const op of ['fill', 'stroke']) {
    ctx[op] = () => calls.push({ op, blend: String(ctx.globalCompositeOperation), alpha: Number(ctx.globalAlpha), radius });
  }
  ctx.moveTo = ctx.lineTo = (x: number, y: number) => path.push({ x, y });
  ctx.createPattern = () => null;
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, path };
}

function setup(overrides: Partial<ToolSettings> = {}, pointerType = "mouse") {
  const objects: WhiteboardObject[] = [];
  const faded: FreehandStroke[] = [];
  const settings = { tool: 'pen', activePenId: 'fine', color: '#0f172a', holdForShape: true, magicPenMode: 'ink', magicPenDuration: 3000, magicPenMagnification: 2, ...overrides } as ToolSettings;
  const engine = {
    getToolSettings: () => settings,
    getTransformer: () => ({ getZoom: () => 1 }),
    getRenderer: () => ({ setActiveStroke: vi.fn(), clearActiveStrokes: vi.fn() }),
    getRulerSnapper: () => ({ handlePointerDown: () => false, handlePointerMove: () => false, handlePointerUp: () => false, clearSnap: vi.fn(), clearAll: vi.fn(), snapPoint: (p: Point) => ({ ...p }) }),
    addObject: (object: WhiteboardObject) => objects.push(object),
    commitHandwritingStroke: (stroke: FreehandStroke) => objects.push(stroke),
    addTransientStroke: (stroke: FreehandStroke) => faded.push(stroke),
    getMagicFocus: () => null,
    getSpotlightRadius: () => 150, getMagnifierRadius: () => 150,
    setSpotlight: vi.fn(), setMagnifier: vi.fn(),
  };
  const tool = new PenFamilyTool();
  const event = { pointerId: 1, pointerType, shiftKey: false } as PointerEvent;
  const board = engine as unknown as WhiteboardEngine;
  const draw = (points: Point[], hold = 0) => {
    tool.onPointerDown(points[0], points[0], event, board);
    for (const point of points.slice(1)) tool.onPointerMove(point, point, event, board);
    if (hold) vi.advanceTimersByTime(hold);
    tool.onPointerUp(points[points.length - 1], points[points.length - 1], event, board);
  };
  return { engine, objects, faded, draw, event, tool, board };
}

const line = Array.from({ length: 30 }, (_, i) => ({ x: i * 10, y: 100 + Math.sin(i) }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('a tap', () => {
  it.each(BUILT_IN_PENS.filter((pen) => pen.id !== 'magic').map((pen) => pen.id))('leaves a dot with the %s pen', (activePenId) => {
    const { objects, draw } = setup({ activePenId });
    draw([{ x: 50, y: 50 }]);
    const { ctx, calls, path } = recorder();
    StrokeRenderer.renderStroke(ctx, objects[0] as FreehandStroke);
    if (activePenId === 'calligraphy') {
      expect(calls).toMatchObject([{ op: 'fill' }]);
      expect(path).toHaveLength(4);
      expect(new Set(path.map(p => p.x)).size).toBe(4);
      return;
    }
    expect(calls[0].op).toBe('fill');
    expect(calls[0].radius).toBeGreaterThan(0.7);
  });

  it('leaves a dot with the toolbar marker', () => {
    const { ctx, calls } = recorder();
    const spot = { x: 5, y: 5 };
    StrokeRenderer.renderStroke(ctx, { tool: 'marker', points: [spot, spot], width: 24, opacity: 0.4, color: '#000000', visible: true } as FreehandStroke);
    expect(calls).toMatchObject([{ op: 'fill' }]);
  });
});

describe('see-through ink', () => {
  it.each(['ballpoint', 'fountain', 'brush', 'calligraphy'])('%s is laid down once, not piece by piece', (activePenId) => {
    const { objects, draw } = setup({ activePenId, penOpacityOverride: 0.5 });
    draw(line);
    const { ctx, calls } = recorder();
    StrokeRenderer.renderStroke(ctx, objects[0] as FreehandStroke);
    expect(calls).toMatchObject([{ op: 'fill', alpha: 0.5 }]);
  });
});

describe('marker and highlighter on a blackboard', () => {
  it.each(['marker', 'highlighter'])('%s lies on top of a dark page and blends on a light one', (activePenId) => {
    const { objects, draw } = setup({ activePenId });
    draw(line);
    const dark = recorder(), light = recorder();
    StrokeRenderer.renderStroke(dark.ctx, objects[0] as FreehandStroke, true);
    StrokeRenderer.renderStroke(light.ctx, objects[0] as FreehandStroke);
    expect(dark.calls[0].blend).toBe('source-over');
    expect(light.calls[0].blend).toBe('multiply');
  });

  it('knows a dark page from a light one', () => {
    expect(['#064e3b', '#0f172a', '#000'].every(isDarkColour)).toBe(true);
    expect(['#ffffff', '#f6f5ff', '#fff', 'transparent'].some(isDarkColour)).toBe(false);
  });
});

describe('neat shapes', () => {
  it.each(['highlighter', 'brush', 'crayon', 'glow', 'dotted'])('keeps the look of the %s pen', (activePenId) => {
    const { objects, draw } = setup({ activePenId });
    draw(line, 800);
    const pen = PenRegistry.get(activePenId)!;
    const neat = objects[0] as FreehandStroke;
    expect(neat).toMatchObject({ type: 'stroke', penId: activePenId, opacity: pen.opacity, width: pen.size });
    expect(new Set(neat.points.map((p) => p.y)).size).toBe(1);
  });

  it('still makes an editable shape with the Fine Pen, as see-through as the pen', () => {
    const { objects, draw } = setup({ penOpacityOverride: 0.6 });
    draw(line, 800);
    expect(objects[0] as ShapeObject).toMatchObject({ type: 'shape', shapeType: 'line', opacity: 0.6 });
  });

  it('closes an outline and reaches every corner', () => {
    const path = neatOutline({ shapeType: 'rectangle', start: { x: 0, y: 0 }, end: { x: 100, y: 60 } }, 6);
    expect(path[0]).toEqual(path[path.length - 1]);
    for (const corner of [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }]) expect(path).toContainEqual(corner);
  });
});

describe('large sizes', () => {
  it('spreads dots and dashes out, and leaves the usual sizes alone', () => {
    const dotted = PenRegistry.get('dotted')!, dashed = PenRegistry.get('dashed')!;
    expect(patternForSize(dotted, 5).spacing).toBe(14);
    expect(patternForSize(dotted, 50).spacing).toBeGreaterThan(50);
    expect(patternForSize(dashed, 4)).toEqual({ spacing: 12, dashLength: 16 });
    expect(patternForSize(dashed, 50).dashLength).toBeGreaterThan(50);
  });

  it('does not change the shared pen when crayon texture is changed', () => {
    const before = { ...PenRegistry.get('crayon')! };
    const { draw } = setup({ activePenId: 'crayon', penTextureDensityOverride: 0.9, penRoughnessOverride: 0.1 });
    draw(line);
    expect(PenRegistry.get('crayon')).toEqual(before);
  });
});

describe('Magic Pen', () => {
  const circle = Array.from({ length: 41 }, (_, i) => ({
    x: 120 + 80 * Math.cos(i * Math.PI / 20), y: 100 + 80 * Math.sin(i * Math.PI / 20),
  }));
  it('turns a circle into a spotlight without leaving ink, when held still', () => {
    const { engine, draw, objects, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    draw(circle, 800);
    expect(engine.setSpotlight).toHaveBeenCalledWith({ x: 120, y: 100 }, 80);
    expect([...objects, ...faded]).toHaveLength(0);
  });
  it('magnifies a box at the selected zoom', () => {
    const { engine, draw, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto', magicPenMagnification: 4 });
    draw([{x:0,y:0},{x:180,y:0},{x:180,y:100},{x:0,y:100},{x:0,y:0}], 800);
    expect(engine.setMagnifier).toHaveBeenCalledWith({ x: 90, y: 50 }, 90, 4);
    expect(faded).toHaveLength(0);
  });
  it('keeps small loops and ordinary writing as fading ink', () => {
    const { draw, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    draw(circle.map(({x,y}) => ({x:x/5,y:y/5})), 800);
    draw(line, 800);
    expect(faded).toHaveLength(2);
  });
  it('keeps large letters and boxes as ink when the pen lifts without holding', () => {
    const { engine, draw, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    draw(circle);
    draw([{x:0,y:0},{x:180,y:0},{x:180,y:100},{x:0,y:100},{x:0,y:0}], 400);
    vi.advanceTimersByTime(2000);
    expect(faded).toHaveLength(2);
    expect(engine.setSpotlight).not.toHaveBeenCalled();
    expect(engine.setMagnifier).not.toHaveBeenCalled();
  });
  it('waits for a moving pen but allows a trembling hand', () => {
    const { engine, tool, event, board, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    const move = (point: Point) => tool.onPointerMove(point, point, event, board);
    tool.onPointerDown(circle[0], circle[0], event, board);
    for (const point of circle.slice(1)) { vi.advanceTimersByTime(100); move(point); }
    expect(engine.setSpotlight).not.toHaveBeenCalled();
    for (const shake of [2, -2, 3]) { vi.advanceTimersByTime(200); move({ x: 200 + shake, y: 100 }); }
    vi.advanceTimersByTime(150);
    expect(engine.setSpotlight).toHaveBeenCalledTimes(1);
    move({ x: 260, y: 160 });
    tool.onPointerUp({ x: 260, y: 160 }, { x: 260, y: 160 }, event, board);
    expect(faded).toHaveLength(0);
  });
  it('forgets a held stroke that was cancelled', () => {
    const { engine, tool, event, board } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    tool.onPointerDown(circle[0], circle[0], event, board);
    for (const point of circle.slice(1)) tool.onPointerMove(point, point, event, board);
    tool.onPointerCancel(circle[0], circle[0], event, board);
    vi.advanceTimersByTime(2000);
    expect(engine.setSpotlight).not.toHaveBeenCalled();
  });
  it('moves, resizes and closes focus without marking the page', () => {
    const { engine, draw, faded } = setup({ activePenId: 'magic', magicPenMode: 'auto' });
    Object.assign(engine, { getMagicFocus: () => ({ mode: 'spotlight', center: {x:100,y:100}, radius:80 }) });
    draw([{x:110,y:100},{x:150,y:120}]);
    expect(engine.setSpotlight).toHaveBeenLastCalledWith({x:140,y:120},80);
    draw([{x:180,y:100},{x:220,y:100}]);
    expect(engine.setSpotlight).toHaveBeenLastCalledWith({x:100,y:100},120);
    draw([{x:100,y:100}]);
    expect(engine.setSpotlight).toHaveBeenLastCalledWith(null);
    expect(faded).toHaveLength(0);
  });

  it('draws ink in the chosen colour and size that fades after the chosen time', () => {
    const { objects, faded, draw } = setup({ activePenId: 'magic', magicPenDuration: 1000, penColorOverride: '#dc2626', penSizeOverride: 12 });
    draw(line);
    expect(objects).toHaveLength(0);
    expect(faded[0]).toMatchObject({ maxAge: 1000, color: '#dc2626', width: 12, penId: 'magic' });
  });

  it('keeps the ink on the page when it is set never to fade', () => {
    const { objects, faded, draw } = setup({ activePenId: 'magic', magicPenDuration: 0 });
    draw(line);
    expect(faded).toHaveLength(0);
    expect(objects[0]).toMatchObject({ penId: 'magic' });
  });

  it('highlights see-through', () => {
    const { faded, draw } = setup({ activePenId: 'magic', magicPenMode: 'highlight' });
    draw(line);
    expect(faded[0].opacity).toBeLessThan(0.6);
    expect(faded[0].penSettings?.magicEffect).toBe('highlight');
  });

  it('writes after the Magnifying Glass, which magnifies whatever mode the pen is in', () => {
    const { engine, board, event, faded, draw } = setup({ activePenId: 'magic', magicPenMode: 'ink' });
    const glass = new MagicPenTool('magnifier');
    glass.onPointerDown({ x: 10, y: 10 }, { x: 10, y: 10 }, event, board);
    glass.onPointerUp({ x: 10, y: 10 }, { x: 10, y: 10 }, event, board);
    expect(engine.setMagnifier).toHaveBeenCalledWith({ x: 10, y: 10 }, 150, 2);
    expect(faded).toHaveLength(0);
    draw(line);
    expect(faded).toHaveLength(1);
  });

  it.each([['spotlight', 'setSpotlight'], ['magnifier', 'setMagnifier']] as const)('moves the %s instead of drawing', (magicPenMode, call) => {
    const { engine, objects, faded, draw } = setup({ activePenId: 'magic', magicPenMode });
    draw(line);
    expect(engine[call]).toHaveBeenCalled();
    expect(engine[call].mock.lastCall?.[0]).toEqual(line[line.length - 1]);
    expect([...objects, ...faded]).toHaveLength(0);
  });
});

it('shows the colour the pen will really use', () => {
  const settings = { tool: 'pen', activePenId: 'fine', color: '#111111', penColorOverride: '#dc2626' } as ToolSettings;
  expect(drawingColour(settings)).toBe('#dc2626');
  expect(drawingColour({ ...settings, tool: 'shape' })).toBe('#111111');
});


describe('wax crayon', () => {
  it('keeps a single texture through live preview and commit', () => {
    const { engine, draw, objects } = setup({ activePenId: 'crayon', penTextureDensityOverride: 0.3, penRoughnessOverride: 0.8 });
    const renderer = engine.getRenderer();
    engine.getRenderer = () => renderer;
    draw(line);
    const saved = objects[0] as FreehandStroke;
    const seed = saved.penSettings?.textureSeed;
    expect(seed).toEqual(expect.any(Number));
    expect(saved.penSettings).toMatchObject({ textureDensity: 0.3, roughness: 0.8 });
    expect(renderer.setActiveStroke.mock.calls.length).toBeGreaterThan(1);
    for (const [, preview] of renderer.setActiveStroke.mock.calls) {
      if (preview) expect(preview.penSettings.textureSeed).toBe(seed);
    }
  });

  it('applies opacity once, even when a stroke crosses itself', () => {
    const { draw, objects } = setup({ activePenId: 'crayon', penOpacityOverride: 0.4 });
    draw([...line, ...line.slice().reverse()]);
    const { ctx, calls } = recorder();
    StrokeRenderer.renderStroke(ctx, objects[0] as FreehandStroke);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ op: 'fill', alpha: 0.4 });
  });

  it('makes visible, repeatable grain with increasing coverage', () => {
    const soft = waxGrain(2, 0.3, 0.8);
    const classic = waxGrain(2, 0.65, 0.5);
    const heavy = waxGrain(2, 0.9, 0.2);
    expect(classic).toEqual(waxGrain(2, 0.65, 0.5));
    const mean = (a: Uint8ClampedArray) => a.reduce((n, v) => n + v, 0) / a.length;
    expect(mean(soft)).toBeGreaterThan(45);
    expect(mean(classic)).toBeGreaterThan(mean(soft) + 25);
    expect(mean(heavy)).toBeGreaterThan(mean(classic) + 25);
    expect(new Set(heavy).size).toBeGreaterThan(20);
  });
});

describe('Fountain input', () => {
  it.each(['mouse', 'touch'])('gives %s a thinner upstroke and a fuller downstroke', pointer => {
    const { objects, draw } = setup({ activePenId: 'fountain' }, pointer);
    draw([{ x: 0, y: 80 }, { x: 12, y: 0 }, { x: 24, y: 80 }]);
    const stroke = objects[0] as FreehandStroke;
    expect(stroke.points).toHaveLength(3);
    expect(stroke.points[1].pressure).toBeLessThan(0.2);
    expect(stroke.points[2].pressure).toBeGreaterThan(0.7);
    const { ctx, calls } = recorder();
    StrokeRenderer.renderStroke(ctx, stroke);
    expect(calls).toMatchObject([{ op: 'fill', alpha: 1 }]);
  });

  it('uses real stylus pressure and keeps a thin finish after release', () => {
    const { objects, event, tool, board } = setup({ activePenId: 'fountain' }, 'pen');
    const start = { x: 0, y: 0 }, end = { x: 20, y: 80 };
    tool.onPointerDown(start, start, { ...event, pressure: 0.9 }, board);
    tool.onPointerMove(end, end, { ...event, pressure: 0.08 }, board);
    tool.onPointerUp(end, end, { ...event, pressure: 0 }, board);
    expect((objects[0] as FreehandStroke).points.map(p => p.pressure)).toEqual([0.9, 0.08]);
  });
});

describe('pen family drawing and replay', () => {
  it.each(BUILT_IN_PENS.map(p => p.id))('draws and replays %s with the selected ink and width', activePenId => {
    const { draw, objects, faded } = setup({ activePenId, penSizeOverride: 7, penColorOverride: '#2158ce' });
    draw(line);
    const strokes = [...objects, ...faded] as FreehandStroke[];
    expect(strokes).toHaveLength(1);
    const stroke = strokes[0];
    expect(stroke).toMatchObject({ penId: activePenId, color: '#2158ce', width: 7 });
    const { ctx, calls } = recorder();
    StrokeRenderer.renderStroke(ctx, stroke);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(c => c.alpha > 0 && c.alpha <= 1)).toBe(true);
    expect(ctx.globalAlpha).toBe(1);
  });
});

describe('automatic calligraphy', () => {
  function sample(points: Point[], size = 10) {
    const { draw, objects } = setup({ activePenId: 'calligraphy', penSizeOverride: size, penOpacityOverride: 0.6 });
    draw(points);
    const stroke = objects[0] as FreehandStroke;
    const { ctx, path, calls } = recorder();
    StrokeRenderer.renderStroke(ctx, stroke);
    return { stroke, path, calls };
  }

  it('makes upstrokes finer than downstrokes and automatically sets the nib for each size', () => {
    const start = { x: 0, y: 0 };
    const up = sample([start, { x: 100, y: -80 }]);
    const down = sample([start, { x: 100, y: 80 }]);
    const width = (path: Point[], slope: number) => {
      const projections = path.map(p => p.y - p.x * slope);
      return Math.max(...projections) - Math.min(...projections);
    };
    expect(width(down.path, 0.8)).toBeGreaterThan(3 * width(up.path, -0.8));
    expect(up.stroke.penSettings?.autoNib).toBe(true);
    expect(sample(line, 2).stroke.penSettings?.nibAngle).not.toBe(up.stroke.penSettings?.nibAngle);
  });

  it('keeps a sharp turn and the same opacity when retracing a line', () => {
    const { path, calls, stroke } = sample([{x:0,y:0},{x:60,y:75},{x:0,y:0}]);
    expect(Math.max(...path.map(p => p.y))).toBeGreaterThan(75);
    expect(calls).toMatchObject([{op:'fill',alpha:0.6}]);
    const again = recorder();
    StrokeRenderer.renderStroke(again.ctx, stroke);
    expect(again.path).toEqual(path);
  });

  it.each(['touch', 'mouse', 'pen'])('adapts to %s input and keeps the last pressure at lift', pointer => {
    const { tool, board, objects, event } = setup({ activePenId: 'calligraphy' }, pointer);
    const a = { x: 0, y: 0 }, b = { x: 30, y: 30 }, c = { x: 60, y: 60 };
    tool.onPointerDown(a, a, { ...event, timeStamp: 10, pressure: 0.4 }, board);
    tool.onPointerMove(b, b, { ...event, timeStamp: 210, pressure: 0.9 }, board);
    tool.onPointerMove(c, c, { ...event, timeStamp: 220, pressure: 0.1 }, board);
    tool.onPointerUp(c, c, { ...event, timeStamp: 230, pressure: 0 }, board);
    const points = (objects[0] as FreehandStroke).points;
    expect(points).toHaveLength(3);
    expect(points[1].pressure).toBeGreaterThan(points[2].pressure!);
    if (pointer === 'pen') expect(points[2].pressure).toBeCloseTo(0.1);
  });
});
