import { describe, expect, it } from 'vitest';
import { nextInDirection } from './remoteNavigation';

const box = (left: number, top: number, width = 50, height = 50) => ({ left, top, right: left + width, bottom: top + height });

describe('moving between buttons with a remote', () => {
  const row = [box(0, 600), box(60, 600), box(120, 600)];
  const menu = box(1200, 10);

  it('steps along a row', () => {
    expect(nextInDirection(row[0], [row[1], row[2]], 'right')).toBe(0);
    expect(nextInDirection(row[2], [row[0], row[1]], 'left')).toBe(1);
  });
  it('stays put at the end of the row instead of jumping back', () => {
    expect(nextInDirection(row[0], [row[1], row[2]], 'left')).toBe(-1);
  });
  it('goes up to the header even when nothing is straight above', () => {
    expect(nextInDirection(row[0], [row[1], menu], 'up')).toBe(1);
  });
  it('prefers the button straight ahead to a nearer one off to the side', () => {
    expect(nextInDirection(box(0, 300), [box(400, 200), box(0, 100)], 'up')).toBe(1);
  });
});
