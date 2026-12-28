import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { FreehandStroke, HistoryState, WhiteboardObject } from '../types';
import { AddObjectCommand } from './commands';
import { CommandManager } from './CommandManager';

vi.mock('../store/useWhiteboardStore', () => ({ useWhiteboardStore: { getState: () => ({}) } }));
const { WhiteboardEngine } = await import('./WhiteboardEngine');

/** The real undo, clear and fading ink on a board without a canvas. */
function board() {
  let history: Partial<HistoryState> = {};
  const engine = Object.assign(Object.create(WhiteboardEngine.prototype), {
    objects: [] as WhiteboardObject[], transientStrokes: [] as FreehandStroke[], inkWrittenAfter: new WeakMap(), selectedIds: new Set(),
    callbacks: { onHistoryChange: (state: HistoryState) => { history = state; } },
    renderer: { setTransientStrokes: () => {}, currentSmudge: () => null },
    render: () => {}, clearSelection: () => {},
    setObjects(objects: WhiteboardObject[]) { this.objects = objects; },
  });
  engine.commandManager = new CommandManager(3, (state) => engine.reportHistory(state));
  const ink = (id: string, maxAge = 3000, penId = 'magic') =>
    engine.addTransientStroke({ id, penId, maxAge, createdAt: Date.now() } as FreehandStroke);
  const keep = (id: string) => engine.commandManager.execute(new AddObjectCommand(
    { id } as WhiteboardObject, () => engine.objects, (objects: WhiteboardObject[]) => engine.setObjects(objects)));
  const ids = (list: { id: string }[]) => list.map((item) => item.id).join();
  return { engine, ink, keep, kept: () => ids(engine.objects), fading: () => ids(engine.transientStrokes), history: () => history };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('undoes the newest thing first, whether it fades or stays', () => {
  const { engine, ink, keep, kept, fading } = board();
  // More steps than the history holds, as in a long lesson.
  for (const id of ['a', 'b', 'c', 'd']) keep(id);
  ink('one');
  ink('two');
  keep('e');
  engine.undo();
  expect([kept(), fading()]).toEqual(['a,b,c,d', 'one,two']);
  engine.undo();
  expect([kept(), fading()]).toEqual(['a,b,c,d', 'one']);
  engine.undo();
  expect([kept(), fading()]).toEqual(['a,b,c,d', '']);
  engine.undo();
  expect(kept()).toBe('a,b,c');
  engine.redo();
  expect(kept()).toBe('a,b,c,d');
});

it('keeps Undo available until the last ink has faded', () => {
  const { engine, ink, keep, kept, history } = board();
  ink('long', 5000);
  ink('short', 1000);
  expect(history().canUndo).toBe(true);
  vi.advanceTimersByTime(2000);
  expect(history().canUndo).toBe(true);
  vi.advanceTimersByTime(3100);
  expect(history().canUndo).toBe(false);
  keep('a');
  ink('gone', 1000);
  vi.advanceTimersByTime(1100);
  engine.undo();
  expect(kept()).toBe('');
});

it('clears fading ink with the page, and on a page that has nothing else', () => {
  const { engine, ink, keep, kept, fading, history } = board();
  ink('one');
  engine.clearPage();
  expect([fading(), history().canUndo]).toEqual(['', false]);
  keep('a');
  ink('two');
  engine.clearPage();
  expect([kept(), fading()]).toEqual(['', '']);
  engine.undo();
  expect(kept()).toBe('a');
});

it('leaves the laser pointer out of undo', () => {
  const { engine, ink, keep, kept, fading } = board();
  keep('a');
  ink('laser', 1500, 'laser');
  engine.undo();
  expect([kept(), fading()]).toEqual(['', 'laser']);
});
