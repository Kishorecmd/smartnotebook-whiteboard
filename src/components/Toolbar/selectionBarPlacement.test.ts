import { describe, expect, it } from 'vitest';
import { placeSelectionBar, visiblePart, type Box } from './selectionBarPlacement';

// The free canvas of a 1280x688 board: below a 64px header, above a 64px toolbar row.
const area: Box = { left: 0, top: 64, right: 1280, bottom: 612 };
const bar = { width: 520, height: 52 };

describe('Selection menu placement', () => {
  it('sits above the selection, centred on it', () => {
    const place = placeSelectionBar({ left: 500, top: 300, right: 700, bottom: 360 }, bar, area);
    expect(place.side).toBe('above');
    expect(place.left).toBe(600 - 260);
    expect(place.top).toBe(300 - 10 - 52);
  });
  it('moves below when there is no room above', () => {
    const place = placeSelectionBar({ left: 500, top: 80, right: 700, bottom: 140 }, bar, area);
    expect(place.side).toBe('below');
    expect(place.top).toBe(150);
  });
  it('keeps inside the free area when the selection fills it', () => {
    const place = placeSelectionBar({ left: 100, top: 70, right: 1200, bottom: 600 }, bar, area);
    expect(place.side).toBe('inside');
    expect(place.top).toBe(64 + 8);
  });
  it('is pulled back from the screen edges', () => {
    const left = placeSelectionBar({ left: 0, top: 300, right: 60, bottom: 360 }, bar, area);
    expect(left.left).toBe(8);
    const right = placeSelectionBar({ left: 1220, top: 300, right: 1280, bottom: 360 }, bar, area);
    expect(right.left).toBe(1280 - 520 - 8);
  });
  it('never leaves the screen, even if the menu is wider than it', () => {
    const narrow: Box = { left: 0, top: 64, right: 400, bottom: 600 };
    const place = placeSelectionBar({ left: 100, top: 300, right: 200, bottom: 340 }, bar, narrow);
    expect(place.left).toBe(8);
  });
  it('uses the visible part of a selection that is partly off screen', () => {
    const part = visiblePart({ left: -300, top: 400, right: 200, bottom: 900 }, area);
    expect(part).toEqual({ left: 0, right: 200, top: 400, bottom: 612 });
    const gone = visiblePart({ left: 2000, top: 2000, right: 2100, bottom: 2100 }, area);
    expect(gone.right).toBeGreaterThanOrEqual(gone.left);
  });
});
