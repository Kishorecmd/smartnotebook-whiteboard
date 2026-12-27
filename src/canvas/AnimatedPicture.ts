const ANIMATED_TYPES = ['image/gif', 'image/webp'];
/** Each frame redraws the board, so a fast picture is slowed to spare a TV. */
const SHORTEST_FRAME_MS = 80;

/**
 * Plays an animated GIF or WebP on the board. A canvas only ever draws the first
 * frame of an <img>, so frames are decoded one at a time here. Without a decoder
 * (older TVs), or when the device asks for less motion, the still picture stays.
 */
export class AnimatedPicture {
  frame: VideoFrame | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private readonly decoder: ImageDecoder;
  private readonly onFrame: () => void;

  private constructor(decoder: ImageDecoder, onFrame: () => void) {
    this.decoder = decoder;
    this.onFrame = onFrame;
  }

  static async open(blob: Blob, onFrame: () => void): Promise<AnimatedPicture | null> {
    if (!ANIMATED_TYPES.includes(blob.type) || typeof ImageDecoder === 'undefined') return null;
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
    const decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type });
    try {
      await decoder.completed;
      await decoder.tracks.ready;
      if ((decoder.tracks.selectedTrack?.frameCount ?? 0) > 1) return new AnimatedPicture(decoder, onFrame);
    } catch { /* The still picture is drawn instead. */ }
    decoder.close();
    return null;
  }

  play(): void { void this.show(0); }

  private async show(index: number): Promise<void> {
    try {
      const { image } = await this.decoder.decode({ frameIndex: index });
      if (this.stopped) { image.close(); return; }
      this.frame?.close();
      this.frame = image;
      this.onFrame();
      const next = (index + 1) % this.decoder.tracks.selectedTrack!.frameCount;
      this.timer = setTimeout(() => void this.show(next), Math.max(SHORTEST_FRAME_MS, (image.duration ?? 100_000) / 1000));
    } catch { this.stop(); }
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.timer);
    this.frame?.close();
    this.frame = null;
    this.decoder.close();
  }
}
