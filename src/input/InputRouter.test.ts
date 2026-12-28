import { describe, expect, it, vi } from 'vitest';
vi.mock('../store', () => ({ useWhiteboardStore: { getState: () => ({}) } }));
vi.mock('../media/MediaObject', () => ({ isPlayableMedia: () => false, isGrabbableMedia: () => false }));
import { CoordinateTransformer } from '../canvas/CoordinateTransformer';
import type { ITool } from '../engine/tools/ITool';
import type { WhiteboardEngine } from '../engine/WhiteboardEngine';
import { GestureEngine } from './GestureEngine';
import { DEFAULT_INPUT_SETTINGS } from './InputSettings';
import { InputRouter } from './InputRouter';
import type { InputClassification, PointerState } from './PointerState';

const sample = (classification: InputClassification): PointerState => ({
  pointerId: 1,
  pointerType: classification === 'STYLUS' ? 'pen' : 'touch',
  isPrimary: true, x: 0, y: 0, previousX: 0, previousY: 0, startX: 0, startY: 0,
  pressure: 0.5, width: 10, height: 10, tiltX: 0, tiltY: 0, twist: 0,
  buttons: 1, timestamp: 1, target: null, classification, action: 'IGNORE',
  hasMovedSignificantly: false, isActive: true,
});

const tool = (name: string): ITool => ({
  name,
  onPointerDown: vi.fn(), onPointerMove: vi.fn(), onPointerUp: vi.fn(), onPointerCancel: vi.fn(),
});

describe('InputRouter physical-device routing', () => {
  it('routes stylus, finger, and palm independently of the selected toolbar tool', () => {
    const pen = tool('pen');
    const select = tool('select');
    const palm = tool('palm');
    const transformer = new CoordinateTransformer();
    const tools: Record<string, ITool> = { pen, select };
    const engine = {
      getActiveToolType: () => 'select',
      getActiveTool: () => select,
      getTool: (name: string) => tools[name],
      getPalmEraserTool: () => palm,
      getTransformer: () => transformer,
      getObjects: () => [],
      isSpacePressed: () => false,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const router = new InputRouter(engine, gesture, () => ({ ...DEFAULT_INPUT_SETTINGS, lastStylusTool: 'pen' }));
    const event = { button: 0, buttons: 1 } as PointerEvent;

    expect(router.route(sample('STYLUS'), event)).toMatchObject({ action: 'DRAW', tool: pen });
    expect(router.route(sample('FINGER'), event)).toMatchObject({ action: 'SELECT', tool: select });
    expect(router.route(sample('PALM_ERASER'), event)).toMatchObject({ action: 'ERASE', tool: palm });
  });

  it('routes a finger through the selected eraser in touch mode', () => {
    const eraser = tool('eraser');
    const select = tool('select');
    const transformer = new CoordinateTransformer();
    const tools: Record<string, ITool> = { eraser, select };
    const engine = {
      getActiveToolType: () => 'eraser',
      getActiveTool: () => eraser,
      getTool: (name: string) => tools[name],
      getTransformer: () => transformer,
      getObjects: () => [],
      isSpacePressed: () => false,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const router = new InputRouter(engine, gesture, () => DEFAULT_INPUT_SETTINGS);

    expect(router.route(sample('FINGER'), { button: 0, buttons: 1 } as PointerEvent))
      .toMatchObject({ action: 'ERASE', tool: eraser });
  });

  it('routes a finger to the selected drawing tool on stylus-less hardware', () => {
    const pen = tool('pen');
    const select = tool('select');
    const shape = tool('shape');
    const transformer = new CoordinateTransformer();
    const tools: Record<string, ITool> = { pen, select, shape };
    const engine = {
      getActiveToolType: () => 'shape',
      getActiveTool: () => shape,
      getTool: (name: string) => tools[name],
      getTransformer: () => transformer,
      getObjects: () => [],
      isSpacePressed: () => false,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const settings = { ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'on' as const };
    const router = new InputRouter(engine, gesture, () => settings);

    expect(router.route(sample('FINGER'), { button: 0, buttons: 1 } as PointerEvent))
      .toMatchObject({ action: 'DRAW', tool: shape });
  });

  it('keeps a finger on select when the toolbar tool is select', () => {
    const select = tool('select');
    const transformer = new CoordinateTransformer();
    const tools: Record<string, ITool> = { select };
    const engine = {
      getActiveToolType: () => 'select',
      getActiveTool: () => select,
      getTool: (name: string) => tools[name],
      getTransformer: () => transformer,
      getObjects: () => [],
      isSpacePressed: () => false,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const settings = { ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'on' as const };
    const router = new InputRouter(engine, gesture, () => settings);

    expect(router.route(sample('FINGER'), { button: 0, buttons: 1 } as PointerEvent))
      .toMatchObject({ action: 'SELECT', tool: select });
  });

  it('leaves a stylus board selecting with a finger when finger drawing is off', () => {
    const select = tool('select');
    const pen = tool('pen');
    const transformer = new CoordinateTransformer();
    const tools: Record<string, ITool> = { select, pen };
    const engine = {
      getActiveToolType: () => 'pen',
      getActiveTool: () => pen,
      getTool: (name: string) => tools[name],
      getTransformer: () => transformer,
      getObjects: () => [],
      isSpacePressed: () => false,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const settings = { ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'off' as const };
    const router = new InputRouter(engine, gesture, () => settings);

    expect(router.route(sample('FINGER'), { button: 0, buttons: 1 } as PointerEvent))
      .toMatchObject({ action: 'SELECT', tool: select });
  });

  const engineWith = (active: string, tools: Record<string, ITool>) => {
    const transformer = new CoordinateTransformer();
    return {
      engine: {
        getActiveToolType: () => active,
        getActiveTool: () => tools[active],
        getTool: (name: string) => tools[name],
        getTransformer: () => transformer,
        getObjects: () => [],
        isSpacePressed: () => false,
      } as unknown as WhiteboardEngine,
      transformer,
    };
  };
  const routerFor = (engine: WhiteboardEngine, transformer: CoordinateTransformer, settings = DEFAULT_INPUT_SETTINGS) =>
    new InputRouter(engine, new GestureEngine({ transformer, getSettings: () => settings, onPanZoom: vi.fn() }), () => settings);
  const press = { button: 0, buttons: 1 } as PointerEvent;

  it('lets a pen use the Shapes tool and the other placing tools, as the mouse does', () => {
    for (const name of ['shape', 'text', 'laser', 'spotlight', 'fill', 'eyedropper']) {
      const chosen = tool(name);
      const { engine, transformer } = engineWith(name, { pen: tool('pen'), select: tool('select'), [name]: chosen });
      expect(routerFor(engine, transformer, { ...DEFAULT_INPUT_SETTINGS, lastStylusTool: 'pen' }).route(sample('STYLUS'), press))
        .toMatchObject({ action: 'DRAW', tool: chosen });
    }
  });

  it('lets a pen erase when the eraser is the chosen tool', () => {
    for (const name of ['eraser', 'magic_eraser']) {
      const eraser = tool(name);
      const { engine, transformer } = engineWith(name, { pen: tool('pen'), [name]: eraser });
      expect(routerFor(engine, transformer).route(sample('STYLUS'), press)).toMatchObject({ action: 'ERASE', tool: eraser });
    }
  });

  it('keeps a pen writing with its last ink tool when select or pan is chosen', () => {
    for (const name of ['select', 'pan']) {
      const pen = tool('pen');
      const { engine, transformer } = engineWith(name, { pen, [name]: tool(name) });
      expect(routerFor(engine, transformer, { ...DEFAULT_INPUT_SETTINGS, lastStylusTool: 'pen' }).route(sample('STYLUS'), press))
        .toMatchObject({ action: 'DRAW', tool: pen });
    }
  });

  it('lets a finger use Shapes even when finger drawing is off, since a shape leaves no stray ink', () => {
    const shape = tool('shape');
    const { engine, transformer } = engineWith('shape', { select: tool('select'), shape });
    const settings = { ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'off' as const, stylusSeen: true };
    expect(routerFor(engine, transformer, settings).route(sample('FINGER'), press)).toMatchObject({ action: 'DRAW', tool: shape });
  });

  it('lets a finger draw in Art Studio on a board that has seen a pen, unless finger drawing is off', () => {
    const pencil = tool('pencil');
    const { engine, transformer } = engineWith('pencil', { select: tool('select'), pencil });
    const route = (art: boolean, fingerDraw: 'auto' | 'off') => {
      Object.assign(engine, { getToolSettings: () => (art ? { art: { layer: 'outline', erase: 'all' } } : {}) });
      return routerFor(engine, transformer, { ...DEFAULT_INPUT_SETTINGS, fingerDraw, stylusSeen: true }).route(sample('FINGER'), press).action;
    };
    expect(route(true, 'auto')).toBe('DRAW');
    expect(route(true, 'off')).toBe('SELECT');
    expect(route(false, 'auto')).toBe('SELECT');
  });

  it('lets every finger draw on a class mural, and pinches as usual otherwise', () => {
    for (const together of [true, false]) {
      const pen = tool('pen');
      const { engine, transformer } = engineWith('pen', { select: tool('select'), pen });
      Object.assign(engine, { getToolSettings: () => ({ art: { layer: 'colour', erase: 'all', together } }), getSelectedObjects: () => [], getSelectedIds: () => [], getObjects: () => [] });
      const router = routerFor(engine, transformer, { ...DEFAULT_INPUT_SETTINGS, fingerDraw: 'on' });
      const fingers = [1, 2, 3].map((pointerId) => ({ ...sample('FINGER'), pointerId, x: pointerId * 200 }));
      fingers.forEach((finger, i) => router.onPointerAdd(finger, { ...press, pointerId: finger.pointerId }, fingers.slice(0, i + 1)));
      expect(fingers.map((finger) => router.getPointerAction(finger.pointerId)))
        .toEqual(together ? ['DRAW', 'DRAW', 'DRAW'] : ['IGNORE', 'IGNORE', 'IGNORE']);
      expect(pen.onPointerDown).toHaveBeenCalledTimes(together ? 3 : 1);
    }
  });

  it('promotes a moving palm candidate and starts its pointer-local eraser', () => {
    const palm = tool('palm');
    const transformer = new CoordinateTransformer();
    const engine = {
      getPalmEraserTool: () => palm,
      getTransformer: () => transformer,
    } as unknown as WhiteboardEngine;
    const gesture = new GestureEngine({ transformer, getSettings: () => DEFAULT_INPUT_SETTINGS, onPanZoom: vi.fn() });
    const router = new InputRouter(engine, gesture, () => DEFAULT_INPUT_SETTINGS);
    const contact = sample('PALM_CANDIDATE');
    const event = { pointerId: contact.pointerId, button: 0, buttons: 1 } as PointerEvent;

    router.onPointerAdd(contact, event, [contact]);
    contact.classification = 'PALM_ERASER';
    contact.x = 24;
    contact.hasMovedSignificantly = true;
    router.onPointerUpdate(contact, event, [contact]);

    expect(router.getPointerAction(contact.pointerId)).toBe('ERASE');
    expect(palm.onPointerDown).toHaveBeenCalledOnce();
  });
});
