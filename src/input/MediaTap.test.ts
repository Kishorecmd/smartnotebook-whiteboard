import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const presenter = vi.hoisted(() => ({ on: false }));
const teaching = vi.hoisted(() => ({ on: false }));
vi.mock('../store', () => ({ useWhiteboardStore: { getState: () => ({ isPresenterMode: presenter.on }) } }));
vi.mock('../lms/bridge', () => ({ isTeachingBoard: () => teaching.on }));
import { CoordinateTransformer } from '../canvas/CoordinateTransformer';
import type { ITool } from '../engine/tools/ITool';
import type { WhiteboardEngine } from '../engine/WhiteboardEngine';
import type { ToolType, WhiteboardObject } from '../types';
import { GestureEngine } from './GestureEngine';
import { DEFAULT_INPUT_SETTINGS } from './InputSettings';
import { InputRouter } from './InputRouter';
import type { InputClassification, PointerState } from './PointerState';

const base = { rotation: 0, zIndex: 0, visible: true, locked: false, createdAt: 0, updatedAt: 0, opacity: 1 };
const picture = { ...base, id: 'snake', type: 'image-audio', x: 0, y: 0, width: 200, height: 200, playerHeight: 0 } as unknown as WhiteboardObject;
const ink = { ...base, id: 'ink', type: 'stroke', tool: 'pen', x: 40, y: 50, width: 6, height: 1, points: [{ x: 40, y: 50 }, { x: 60, y: 50 }] } as unknown as WhiteboardObject;

const press = (x: number, y: number, kind: InputClassification = 'FINGER', pointerId = 1): PointerState => ({
  pointerId, pointerType: kind === 'STYLUS' ? 'pen' : kind === 'MOUSE' ? 'mouse' : 'touch',
  isPrimary: true, x, y, previousX: x, previousY: y, startX: x, startY: y,
  pressure: 0.5, width: 10, height: 10, tiltX: 0, tiltY: 0, twist: 0,
  buttons: 1, timestamp: 1, target: null, classification: kind, action: 'IGNORE',
  hasMovedSignificantly: false, isActive: true,
});
const makeTool = (name: string): ITool => ({
  name, onPointerDown: vi.fn(), onPointerMove: vi.fn(), onPointerUp: vi.fn(), onPointerCancel: vi.fn(),
});
const event = (type: string, extra: object = {}) => ({ type, button: 0, buttons: 1, pointerId: 1, ...extra }) as unknown as PointerEvent;

const board = (active: ToolType, objects: WhiteboardObject[] = [picture], selected: WhiteboardObject[] = []) => {
  const tools: Record<string, ITool> = Object.fromEntries(['pen', 'select', 'eraser', 'text'].map((name) => [name, makeTool(name)]));
  const transformer = new CoordinateTransformer();
  const toggle = vi.fn();
  const clearSelection = vi.fn();
  const engine = {
    getActiveToolType: () => active, getActiveTool: () => tools[active], getTool: (name: string) => tools[name],
    getPalmEraserTool: () => tools.eraser, getTransformer: () => transformer, getObjects: () => objects,
    isSpacePressed: () => false, isAdditiveSelection: () => false, getSelectedObjects: () => selected,
    getSelectedIds: () => selected.map((o) => o.id), isSelected: (id: string) => selected.some((o) => o.id === id),
    clearSelection, toggleMediaObject: toggle, getToolSettings: () => ({}),
  } as unknown as WhiteboardEngine;
  const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
  const router = new InputRouter(engine, gesture, () => ({ ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'on', stylusSeen: true, lastStylusTool: 'pen' }));
  const tap = (x: number, y: number, kind: InputClassification = 'FINGER', extra: object = {}) => {
    const pointer = press(x, y, kind);
    router.onPointerAdd(pointer, event('pointerdown', extra), [pointer]);
    router.onPointerRemove(pointer, event('pointerup', extra), []);
  };
  return { router, tools, toggle, clearSelection, tap };
};

describe('tapping playable media', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', { setTimeout, clearTimeout }); presenter.on = false; teaching.on = false; });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it.each(['FINGER', 'STYLUS', 'MOUSE'] as const)('plays from a %s tap with the pen in hand and leaves no ink', (kind) => {
    const { tap, tools, toggle } = board('pen');
    tap(100, 100, kind);
    expect(toggle).toHaveBeenCalledExactlyOnceWith('snake');
    expect(tools.pen.onPointerDown).not.toHaveBeenCalled();
    expect(tools.select.onPointerDown).not.toHaveBeenCalled();
  });

  it('writes from where the press began when it becomes a drag', () => {
    const { router, tools, toggle } = board('pen');
    const pointer = press(100, 100, 'STYLUS');
    router.onPointerAdd(pointer, event('pointerdown'), [pointer]);
    pointer.x = 130;
    router.onPointerUpdate(pointer, event('pointermove'), [pointer]);
    router.onPointerRemove(pointer, event('pointerup'), []);
    expect(tools.pen.onPointerDown).toHaveBeenCalledWith(expect.objectContaining({ x: 100, y: 100 }), expect.anything(), expect.anything(), expect.anything());
    expect(tools.pen.onPointerMove).toHaveBeenCalledOnce();
    expect(tools.pen.onPointerUp).toHaveBeenCalledOnce();
    expect(toggle).not.toHaveBeenCalled();
  });

  it('also selects while editing, but only plays while teaching or presenting', () => {
    const editing = board('select');
    editing.tap(100, 100);
    expect(editing.toggle).toHaveBeenCalledOnce();
    expect(editing.tools.select.onPointerDown).toHaveBeenCalledOnce();
    expect(editing.tools.select.onPointerUp).toHaveBeenCalledOnce();

    teaching.on = true;
    const lesson = board('select', [picture], [picture]);
    lesson.tap(100, 100);
    expect(lesson.toggle).toHaveBeenCalledOnce();
    expect(lesson.tools.select.onPointerDown).not.toHaveBeenCalled();
    expect(lesson.clearSelection).toHaveBeenCalledOnce();
  });

  it('plays through notes written on the picture, unless Select is picking them', () => {
    const pen = board('pen', [picture, ink]);
    pen.tap(50, 50);
    expect(pen.toggle).toHaveBeenCalledOnce();
    const select = board('select', [picture, ink]);
    select.tap(50, 50);
    expect(select.toggle).not.toHaveBeenCalled();
  });

  it('stays out of the way of erasing, typing, resizing, right click and long presses', () => {
    for (const tool of ['eraser', 'text'] as const) {
      const other = board(tool);
      other.tap(100, 100);
      expect(other.toggle).not.toHaveBeenCalled();
      expect(other.tools[tool].onPointerDown).toHaveBeenCalledOnce();
    }
    const resize = board('select', [picture], [picture]);
    resize.tap(200, 200);
    expect(resize.toggle).not.toHaveBeenCalled();
    const right = board('select');
    right.tap(100, 100, 'MOUSE', { button: 2 });
    expect(right.toggle).not.toHaveBeenCalled();

    const held = board('pen');
    const pointer = press(100, 100, 'STYLUS');
    held.router.onPointerAdd(pointer, event('pointerdown'), [pointer]);
    vi.advanceTimersByTime(900);
    held.router.onPointerRemove(pointer, event('pointerup'), []);
    expect(held.toggle).not.toHaveBeenCalled();
  });

  it('ignores cancelled touches and pinches, but not a palm beside the pen', () => {
    const cancelled = board('pen');
    const finger = press(100, 100);
    cancelled.router.onPointerAdd(finger, event('pointerdown'), [finger]);
    cancelled.router.onPointerRemove(finger, event('pointercancel'), []);
    expect(cancelled.toggle).not.toHaveBeenCalled();

    const pinch = board('pen');
    const second = press(150, 150, 'FINGER', 2);
    pinch.router.onPointerAdd(finger, event('pointerdown'), [finger]);
    pinch.router.onPointerAdd(second, event('pointerdown'), [finger, second]);
    pinch.router.onPointerRemove(second, event('pointerup'), [finger]);
    pinch.router.onPointerRemove(finger, event('pointerup'), []);
    expect(pinch.toggle).not.toHaveBeenCalled();

    const writing = board('pen');
    const pen = press(100, 100, 'STYLUS');
    const palm = press(180, 180, 'ACCIDENTAL_PALM', 2);
    writing.router.onPointerAdd(pen, event('pointerdown'), [pen]);
    writing.router.onPointerAdd(palm, event('pointerdown'), [pen, palm]);
    pen.x = 130;
    writing.router.onPointerUpdate(pen, event('pointermove'), [pen, palm]);
    expect(writing.tools.pen.onPointerDown).toHaveBeenCalledOnce();
  });
});
