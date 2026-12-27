import { afterEach, describe, expect, it, vi } from 'vitest';
import { styleForOlderBrowsers } from '../older-browsers';

/** Takes a feature away, loads the stand-ins again, and gives the feature back after the test. */
const undo: Array<() => void> = [];
const without = async (...features: Array<[object, string]>) => {
  for (const [owner, name] of features) {
    const original = Object.getOwnPropertyDescriptor(owner, name);
    if (!original) continue;
    delete (owner as Record<string, unknown>)[name];
    undo.push(() => Object.defineProperty(owner, name, original));
  }
  vi.resetModules();
  await import('./olderBrowsers');
};
afterEach(() => { undo.splice(0).forEach((restore) => restore()); });

describe('stand-ins for older browsers', () => {
  it('leaves features alone that the browser already has', async () => {
    const own = globalThis.structuredClone;
    await without();
    expect(globalThis.structuredClone).toBe(own);
  });

  it('copies values fully, including loops, dates, maps and number lists', async () => {
    const native = globalThis.structuredClone;
    await without([globalThis, 'structuredClone']);
    expect(globalThis.structuredClone).not.toBe(native);
    const source: Record<string, unknown> = { points: [{ x: 1 }], when: new Date(5), map: new Map([['a', { b: 1 }]]), set: new Set([1]), numbers: new Float32Array([1, 2]), none: undefined };
    source.self = source;
    const copy = structuredClone(source) as typeof source;
    expect(copy).toEqual(source);
    expect(copy.points).not.toBe(source.points);
    expect((copy.points as unknown[])[0]).not.toBe((source.points as unknown[])[0]);
    expect(copy.self).toBe(copy);
    expect(() => structuredClone({ run: () => 1 })).toThrow();
  });

  it('finds items from the end', async () => {
    await without([Array.prototype, 'at'], [Array.prototype, 'findLast'], [Array.prototype, 'findLastIndex'], [String.prototype, 'at'], [Object, 'hasOwn']);
    expect([1, 2, 3].at(-1)).toBe(3);
    expect([1, 2, 3].at(5)).toBeUndefined();
    expect('abc'.at(-2)).toBe('b');
    const list = [1, 2, 3] as unknown as { findLast(test: (n: number) => boolean): number; findLastIndex(test: (n: number) => boolean): number };
    expect(list.findLast((n) => n < 3)).toBe(2);
    expect(list.findLastIndex((n) => n > 5)).toBe(-1);
    expect(Object.hasOwn({ a: 1 }, 'a')).toBe(true);
    expect(Object.hasOwn({ a: 1 }, 'toString')).toBe(false);
  });

  it('makes proper random ids', async () => {
    await without([Object.getPrototypeOf(crypto), 'randomUUID']);
    const id = crypto.randomUUID();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(crypto.randomUUID()).not.toBe(id);
  });

  it('stops requests on a time limit or when any signal stops', async () => {
    await without([AbortSignal, 'any'], [AbortSignal, 'timeout']);
    const first = new AbortController(), second = new AbortController();
    const both = AbortSignal.any([first.signal, second.signal]);
    expect(both.aborted).toBe(false);
    second.abort('closed');
    expect(both.aborted).toBe(true);
    expect(both.reason).toBe('closed');
    expect(AbortSignal.any([second.signal]).aborted).toBe(true);
    const limit = AbortSignal.timeout(5);
    await new Promise((done) => setTimeout(done, 40));
    expect(limit.aborted).toBe(true);
    expect((limit.reason as Error).name).toBe('TimeoutError');
  });
});

describe('styles for older browsers', () => {
  const tidy = (css: string) => styleForOlderBrowsers(css).replace(/\s+/g, ' ');

  it('takes rules out of layers and keeps the app’s own rules stronger', () => {
    const css = tidy('@layer theme, utilities; @layer utilities{.p-4{padding:1rem}} button{padding:0} .a::before,html .b{color:red}');
    expect(css).not.toContain('@layer');
    expect(css).toContain('.p-4{padding:1rem}');
    expect(css).toContain('button:not(#\\#){padding:0}');
    expect(css).toMatch(/:not\(#\\#\)\.a::before, ?html:not\(#\\#\) \.b\{/);
  });

  it('keeps important layered rules stronger than important rules of the app', () => {
    const css = tidy('@layer utilities{.x{left:0!important;top:1px}} .x{left:9px!important}');
    expect(css).toContain(':not(#\\#):not(#\\#).x{left:0!important}');
    expect(css).toContain('.x{top:1px}');
  });

  it('does not change animation frames', () => {
    expect(tidy('@keyframes a{from{opacity:0;scale:.9}to{opacity:1}}')).toBe('@keyframes a{from{opacity:0;scale:.9}to{opacity:1}}');
  });

  it('adds a plain version next to newer features', () => {
    expect(tidy('.a{max-height:calc(100dvh - 4px)}')).toContain('max-height:calc(100vh - 4px);max-height:calc(100dvh - 4px)');
    expect(tidy('.a{scale:.9}')).toMatch(/@supports not \(translate: 0 0\) ?\{ ?:not\(#\\#\)\.a\{transform: ?scale\(\.9\);?\}/);
    expect(tidy('.a{width:min(4px,9vh);aspect-ratio:1}')).toMatch(/@supports not \(aspect-ratio: 1\) ?\{ ?:not\(#\\#\)\.a\{height: ?min\(4px,9vh\);?\}/);
    expect(tidy('@layer utilities{:where(.s>:not(:last-child)){margin:1px}}')).toMatch(/@supports not selector\(:where\(a\)\) ?\{ ?\.s>:not\(:last-child\)\{margin:1px\}/);
  });
});
