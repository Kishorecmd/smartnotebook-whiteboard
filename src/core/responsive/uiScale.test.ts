import { describe, expect, it } from 'vitest';
import { layoutFor, uiScaleFor } from './uiScale';

const layout = (w: number, h: number, touch = true) => layoutFor(w, h, uiScaleFor(w, h, touch));

describe('control size', () => {
  it('grows on TVs that report all their pixels', () => {
    expect(uiScaleFor(1280, 720, true)).toBe(1);
    expect(uiScaleFor(1920, 1080, true)).toBe(1.35);
    expect(uiScaleFor(3840, 2160, true)).toBe(2.7);
    expect(uiScaleFor(3840, 2160, false)).toBe(2.7);
  });

  it('grows only a little on a computer with a mouse', () => {
    expect(uiScaleFor(1920, 1080, false)).toBeCloseTo(1.14, 2);
  });

  it('leaves phones alone, whatever size is chosen', () => {
    expect(uiScaleFor(390, 844, true, 'xlarge')).toBe(1);
  });

  it('follows the chosen size but always leaves room for the toolbar', () => {
    expect(uiScaleFor(1920, 1080, true, 'normal')).toBe(1);
    expect(uiScaleFor(1280, 720, true, 'large')).toBe(1.2);
    expect(768 / uiScaleFor(768, 1024, true, 'xlarge')).toBeGreaterThanOrEqual(759);
    expect(540 / uiScaleFor(960, 540, true, 'xlarge')).toBeGreaterThanOrEqual(435);
  });
});

describe('toolbar arrangement', () => {
  it('puts everything on one line on boards of every resolution', () => {
    expect(layout(1280, 720)).toBe('row');
    expect(layout(1920, 1080)).toBe('row');
    expect(layout(3840, 2160)).toBe('row');
  });

  it('uses the low arrangement where height is short', () => {
    expect(layout(844, 390)).toBe('short');
    expect(layout(960, 540)).toBe('short');
  });

  it('keeps the roomy arrangement on tablets and upright phones', () => {
    expect(layout(390, 844)).toBe('roomy');
    expect(layout(768, 1024)).toBe('roomy');
    expect(layout(1180, 820)).toBe('roomy');
  });
});
