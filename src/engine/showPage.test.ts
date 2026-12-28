import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CoordinateTransformer } from '../canvas/CoordinateTransformer';

vi.mock('../store/useWhiteboardStore', () => ({ useWhiteboardStore: { getState: () => ({}) } }));
const { WhiteboardEngine } = await import('./WhiteboardEngine');

const LESSON = { width: 1280, height: 720 };
const DOCK = 110;
let screen = { width: 1920, height: 1000 };

/** The real view code on a board without a canvas. */
function board(objects: object[] = [{ id: 'a', type: 'shape', x: 32, y: 14, width: 1216, height: 672, rotation: 0, visible: true }]) {
  const transformer = new CoordinateTransformer();
  const engine = Object.assign(Object.create(WhiteboardEngine.prototype), {
    transformer, objects, callbacks: {}, updateSelectionVisuals: () => {},
    renderer: { requestRender: () => {}, resize: () => {}, dropSmudge() {}, cancelFills: () => {} },
    canvasElement: { getBoundingClientRect: () => ({ ...screen, top: 0 }) },
  }) as InstanceType<typeof WhiteboardEngine>;
  const edges = () => { const { zoom, panX, panY } = transformer.getTransform(); return { zoom, left: panX, top: panY, right: panX + 1280 * zoom, bottom: panY + 720 * zoom }; };
  return { engine, edges };
}

beforeEach(() => vi.stubGlobal('document', { querySelector: () => ({ getBoundingClientRect: () => ({ top: screen.height - DOCK, height: DOCK }) }) }));
afterEach(() => vi.unstubAllGlobals());

it('fills every screen with a designed page, above the toolbar', () => {
  for (const [width, height] of [[390, 760], [1024, 700], [1280, 650], [1920, 1000], [3840, 2060]]) {
    screen = { width, height };
    const { engine, edges } = board();
    engine.showPage(LESSON);
    const page = edges();
    expect(page.left).toBeGreaterThanOrEqual(0);
    expect(page.top).toBeGreaterThanOrEqual(0);
    expect(page.right).toBeLessThanOrEqual(width);
    expect(page.bottom).toBeLessThanOrEqual(height - DOCK);
    // One direction is full, apart from the thin margin.
    expect(Math.min(width - (page.right - page.left), height - DOCK - (page.bottom - page.top)), `${width}`).toBeCloseTo(16);
  }
});

it('leaves an ordinary board at full size', () => {
  screen = { width: 1920, height: 1000 };
  const { engine, edges } = board();
  engine.showPage(LESSON);
  engine.showPage({});
  expect(edges()).toMatchObject({ zoom: 1, left: 0, top: 0 });
});

it('fills the screen again after a resize, but not once the teacher has moved the page', () => {
  screen = { width: 1024, height: 700 };
  const { engine, edges } = board();
  engine.showPage(LESSON);
  const small = edges().zoom;
  screen = { width: 1920, height: 1000 };
  engine.resize(1920, 1000);
  expect(edges().zoom).toBeGreaterThan(small);
  engine.panBy(30, 0);
  const moved = edges();
  screen = { width: 1024, height: 700 };
  engine.resize(1024, 700);
  expect(edges()).toEqual(moved);
});

it('keeps writing outside the page in view', () => {
  screen = { width: 1920, height: 1000 };
  const { engine, edges } = board([{ id: 'far', type: 'shape', x: 1700, y: 100, width: 100, height: 100, rotation: 0, visible: true }]);
  engine.showPage(LESSON);
  const { left, zoom } = edges();
  expect(left + 1800 * zoom).toBeLessThanOrEqual(1920);
});
