import { describe, expect, it } from 'vitest';
import { diceRotation, fitScreen, initialWorkspace, makeGroups, makeScreen, makeWidget, parseWorkspace, readNames, remainingSeconds, restoreWidget, segmentAt, spinTo, widgetSchema } from './model';

describe('Classroom screens', () => {
  it('saves sound settings without a live microphone session or audio', () => {
    const workspace = initialWorkspace();
    const sound = makeWidget('sound');
    sound.data = { limit: 45, sensitivity: 1.4, alert: true };
    workspace.screens[0].widgets.push(sound);
    expect(parseWorkspace(JSON.stringify(workspace)).screens[0].widgets.at(-1)).toEqual(sound);
    expect(makeWidget('sound').data).toEqual({ limit: 60, sensitivity: 1, alert: false });
  });
  it('round trips widget content, positions, and the active screen', () => {
    const workspace = initialWorkspace();
    const second = makeScreen('teams');
    second.widgets[0].data.text = 'Read chapter 4';
    second.widgets[1].data.endAt = 100000;
    second.widgets[0].x = 0.25;
    workspace.screens.push(second);
    workspace.activeId = second.id;
    expect(parseWorkspace(JSON.stringify(workspace))).toEqual(workspace);
  });
  it('rejects malformed backups and duplicate screen identifiers', () => {
    expect(() => parseWorkspace('{broken')).toThrow();
    const workspace = initialWorkspace();
    workspace.screens[0].widgets[0].width = -1;
    expect(() => parseWorkspace(JSON.stringify(workspace))).toThrow();
    const duplicate = initialWorkspace();
    duplicate.screens.push(duplicate.screens[0]);
    expect(() => parseWorkspace(JSON.stringify(duplicate))).toThrow('Duplicate screens');
  });
  it('falls back to the first screen when the active screen is missing', () => {
    const workspace = initialWorkspace();
    workspace.activeId = 'missing';
    expect(parseWorkspace(JSON.stringify(workspace)).activeId).toBe(workspace.screens[0].id);
  });
  it('makes every ready-made screen valid, with its own copy of the widgets', () => {
    for (const name of ['welcome', 'focus', 'blank', 'circle', 'sounds', 'ten', 'teams', 'exit'] as const) {
      const first = makeScreen(name), second = makeScreen(name);
      const workspace = { version: 1, activeId: first.id, screens: [first, second] };
      expect(parseWorkspace(JSON.stringify(workspace)), name).toEqual(workspace);
      expect(first.widgets, name).toHaveLength(name === 'blank' ? 0 : 3);
      if (first.widgets[0]) { first.widgets[1].data.changed = true; expect(makeScreen(name).widgets[1].data.changed).toBeUndefined(); }
    }
    expect(makeScreen('sounds').widgets.map(w => w.kind)).toEqual(['text', 'spinner', 'timer']);
    expect(makeScreen('ten').widgets[2].data).toEqual({ nameA: 'Topaz Tiger', nameB: 'Sapphire Shark', scoreA: 0, scoreB: 0 });
  });
  it('lays ready-made screens out without overlaps on a tablet, a laptop and a TV', () => {
    for (const name of ['welcome', 'focus', 'circle', 'sounds', 'ten', 'teams', 'exit'] as const) for (const stage of [916, 1100, 1172, 1812]) {
      const edges = fitScreen(makeScreen(name), stage).widgets.map(w => [w.x * stage, w.x * stage + w.width]);
      expect(edges[0][1], `${name} ${stage}`).toBeLessThan(edges[1][0]);
      expect(edges[1][1], `${name} ${stage}`).toBeLessThan(edges[2][0]);
      expect(edges[2][1], `${name} ${stage}`).toBeLessThanOrEqual(stage);
    }
  });
  it('creates valid positions even on a screen with many widgets', () => {
    for (let i = 0; i < 60; i++) expect(widgetSchema.safeParse(makeWidget('text', i)).success).toBe(true);
  });
});
describe('Classroom timer', () => {
  it('uses a deadline so elapsed time survives reloads and inactive tabs', () => {
    const data = { duration: 60, remaining: 60, endAt: 160000 };
    expect(remainingSeconds(data, 100000)).toBe(60);
    expect(remainingSeconds(JSON.parse(JSON.stringify(data)), 130500)).toBe(30);
    expect(remainingSeconds(data, 200000)).toBe(0);
  });
  it('keeps a paused timer unchanged', () => {
    expect(remainingSeconds({ remaining: 23, endAt: null }, 9999999)).toBe(23);
  });
});
describe('Class lists', () => {
  it('trims names and ignores blank lines', () => {
    expect(readNames(' Asha \r\n\n Ravi\nMeera ')).toEqual(['Asha', 'Ravi', 'Meera']);
  });
  it('assigns every student once to balanced groups without modifying the list', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const original = [...names];
    const groups = makeGroups(names, 3, () => 0.5);
    expect(groups.map(g => g.length)).toEqual([3, 2, 2]);
    expect(groups.flat().sort()).toEqual(original);
    expect(names).toEqual(original);
    expect(makeGroups(names, 20).length).toBe(names.length);
  });
});

describe('Undo at the screen capacity limit', () => {
  it('keeps the backup valid when the deleted widget slot has been filled', () => {
    const workspace = initialWorkspace();
    const screen = workspace.screens[0];
    screen.widgets = Array.from({ length: 60 }, (_, i) => makeWidget('text', i));
    const removed = screen.widgets.pop()!;
    screen.widgets.push(makeWidget('clock', 59));
    const full = restoreWidget(workspace, screen.id, removed);
    expect(full).toBe(workspace);
    expect(parseWorkspace(JSON.stringify(full)).screens[0].widgets).toHaveLength(60);
    screen.widgets.pop();
    const restored = restoreWidget(workspace, screen.id, removed);
    expect(restored.screens[0].widgets).toHaveLength(60);
    expect(restored.screens[0].widgets.at(-1)).toEqual(removed);
    expect(restoreWidget(restored, screen.id, removed)).toBe(restored);
    expect(parseWorkspace(JSON.stringify(restored))).toEqual(restored);
  });
});

describe('spinner', () => {
  it('always lands in the middle of the chosen slice after at least five turns', () => {
    for (const count of [2, 3, 6, 12]) for (const index of [0, count - 1, Math.floor(count / 2)]) for (const turn of [0, 37, 1795, 3600]) {
      const next = spinTo(index, count, turn);
      expect(segmentAt(next, count)).toBe(index);
      expect(next - turn).toBeGreaterThanOrEqual(4 * 360);
    }
  });
  it('reads the slice under the top pointer', () => {
    expect(segmentAt(0, 4)).toBe(0);
    expect(segmentAt(-1, 4)).toBe(0);
    expect(segmentAt(1, 4)).toBe(3);
    expect(segmentAt(360 - 135, 4)).toBe(1);
  });
});

describe('Animated dice', () => {
  // Undo the cube's turn on each face's own placement and check which face ends up at the front.
  const placement: Record<number, string> = { 1: '', 2: 'Y90', 3: 'X90', 4: 'X-90', 5: 'Y-90', 6: 'Y180' };
  const frontAfter = (x: number, y: number) => {
    const norm = (a: number) => ((a % 360) + 360) % 360;
    for (const [face, place] of Object.entries(placement)) {
      const fx = place.startsWith('X') ? Number(place.slice(1)) : 0, fy = place.startsWith('Y') ? Number(place.slice(1)) : 0;
      if (norm(fx + x) === 0 && norm(fy + y) === 0) return Number(face);
    }
    return null;
  };
  it('lands every face at the front, after any number of tumbles', () => {
    for (let face = 1; face <= 6; face++) for (const turns of [0, 2, 5]) {
      const { x, y } = diceRotation(face, turns);
      expect(frontAfter(x, y)).toBe(face);
    }
  });
  it('keeps out-of-range faces on the die', () => {
    expect(diceRotation(0)).toEqual(diceRotation(1));
    expect(diceRotation(9)).toEqual(diceRotation(6));
  });
});
