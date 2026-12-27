import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AnimatedPicture } from './AnimatedPicture';

const closed: number[] = [];
let frames = 3;
const close = vi.fn();
class Decoder {
  completed = Promise.resolve();
  tracks = { ready: Promise.resolve(), selectedTrack: { frameCount: frames } };
  decode = async ({ frameIndex }: { frameIndex: number }) => ({ image: { index: frameIndex, duration: 180_000, close: () => closed.push(frameIndex) } });
  close = close;
}
const gif = new Blob(['x'], { type: 'image/gif' });
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('ImageDecoder', Decoder); frames = 3; closed.length = 0; close.mockClear(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('plays every frame in a loop, and frees them when it stops', async () => {
  const draw = vi.fn();
  const picture = (await AnimatedPicture.open(gif, draw))!;
  const shown = () => (picture.frame as unknown as { index: number } | null)?.index;
  picture.play();
  await vi.advanceTimersByTimeAsync(0); expect(shown()).toBe(0);
  await vi.advanceTimersByTimeAsync(180); expect(shown()).toBe(1);
  await vi.advanceTimersByTimeAsync(360); expect(shown()).toBe(0);
  expect(closed).toEqual([0, 1, 2]);
  picture.stop();
  expect(shown()).toBeUndefined(); expect(closed).toHaveLength(4); expect(close).toHaveBeenCalledTimes(1);
  draw.mockClear(); await vi.advanceTimersByTimeAsync(1000); expect(draw).not.toHaveBeenCalled();
});

it('leaves still pictures, reduced motion and older TVs with the still picture', async () => {
  frames = 1; expect(await AnimatedPicture.open(gif, vi.fn())).toBeNull(); expect(close).toHaveBeenCalledTimes(1);
  frames = 3; expect(await AnimatedPicture.open(new Blob(['x'], { type: 'image/png' }), vi.fn())).toBeNull();
  vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(await AnimatedPicture.open(gif, vi.fn())).toBeNull();
  vi.unstubAllGlobals(); expect(await AnimatedPicture.open(gif, vi.fn())).toBeNull();
});
