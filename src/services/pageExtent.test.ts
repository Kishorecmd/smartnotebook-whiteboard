import { describe, expect, it } from 'vitest';
import { createPageObject, createShapeObject } from '../models';
import { exportScale, pageExtent } from './pageExtent';

const pageWith = (...boxes: [number, number, number, number][]) => ({
  ...createPageObject(0, '#ffffff', 'plain'),
  objects: boxes.map(([x, y, width, height]) => createShapeObject({ shapeType: 'rectangle', x, y, width, height, strokeColor: '#000000', strokeWidth: 3 })),
});

describe('exported page area', () => {
  it('is the standard page when everything is inside it', () => {
    expect(pageExtent(pageWith([100, 100, 300, 300]))).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(pageExtent(pageWith())).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });

  it('grows to hold writing at the far corner of a 4K board', () => {
    const extent = pageExtent(pageWith([3000, 1800, 700, 300]));
    expect(extent.x + extent.width).toBeGreaterThanOrEqual(3700);
    expect(extent.y + extent.height).toBeGreaterThanOrEqual(2100);
  });

  it('includes objects moved off the top left', () => {
    const extent = pageExtent(pageWith([-200, -50, 100, 100]));
    expect(extent.x).toBe(-480);
    expect(extent.y).toBe(-480);
    expect(extent.x + extent.width).toBe(1920);
  });

  it('never grows without limit and keeps the picture a size devices accept', () => {
    const page = pageWith([900000, 900000, 100, 100]);
    const extent = pageExtent(page);
    expect(extent.width).toBeLessThanOrEqual(1920 * 4);
    const scale = exportScale(extent, 3, page);
    expect(extent.width * extent.height * scale * scale).toBeLessThanOrEqual(16_000_001);
  });
});
