import { describe, expect, it } from 'vitest';
import type { Point } from '../types';
import { recogniseShape } from './shapeRecognition';

// A repeatable wobble, like a real hand.
const wobble = (i: number, amount = 4) => Math.sin(i * 1.7) * amount;
const along = (corners: [number, number][], per = 25, amount = 4): Point[] => corners.slice(1).flatMap(([x, y], c) => {
  const [px, py] = corners[c];
  return Array.from({ length: per }, (_, i) => ({ x: px + (x - px) * (i / per) + wobble(i, amount), y: py + (y - py) * (i / per) + wobble(i + 3, amount) }));
});
const round = (rx: number, ry: number, turns = 1): Point[] => Array.from({ length: 80 }, (_, i) => {
  const a = (i / 79) * Math.PI * 2 * turns;
  return { x: 300 + Math.cos(a) * rx + wobble(i), y: 300 + Math.sin(a) * ry + wobble(i + 2) };
});

describe('neat shapes', () => {
  it('straightens a line and makes a nearly level one level', () => {
    const line = recogniseShape(along([[100, 100], [500, 112]], 40, 2), 40);
    expect(line?.shapeType).toBe('line');
    expect(line?.end.y).toBe(line?.start.y);
  });
  it('recognises circles and ovals', () => {
    expect(recogniseShape(round(120, 118), 40)?.shapeType).toBe('circle');
    expect(recogniseShape(round(200, 90), 40)?.shapeType).toBe('ellipse');
  });
  it('recognises rectangles, triangles and diamonds', () => {
    expect(recogniseShape(along([[100, 100], [400, 100], [400, 300], [100, 300], [100, 104]]), 40)?.shapeType).toBe('rectangle');
    expect(recogniseShape(along([[250, 100], [400, 300], [100, 300], [248, 104]]), 40)?.shapeType).toBe('triangle');
    expect(recogniseShape(along([[250, 100], [400, 250], [250, 400], [100, 250], [248, 104]]), 40)?.shapeType).toBe('diamond');
  });
  it('leaves writing, scribbles, curves and dots alone', () => {
    expect(recogniseShape(along([[100, 100], [130, 200], [160, 100], [190, 200], [220, 100]]), 40)).toBeNull(); // w
    expect(recogniseShape(round(100, 100, 3), 40)).toBeNull(); // scribbled round and round
    expect(recogniseShape(round(100, 100, 0.6), 40)).toBeNull(); // c
    expect(recogniseShape([{ x: 5, y: 5 }, { x: 6, y: 6 }], 40)).toBeNull();
  });
});
