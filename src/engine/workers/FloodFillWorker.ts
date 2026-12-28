import { floodRegion, type Bounds, type FloodOptions } from './floodRegion';

/** Works out the paint bucket's area away from the main thread, so the board never stutters. */
export interface FloodFillRequest extends FloodOptions {
  imageData: ImageData;
  startX: number;
  startY: number;
  fillColor: { r: number; g: number; b: number; a: number };
}

export interface FloodFillResponse {
  /** Just the painted area, clear everywhere else. Missing when that area already has this colour. */
  paint?: ImageData;
  bounds?: Bounds;
  open?: boolean;
  error?: string;
}

const reply = (message: FloodFillResponse, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage(message, transfer);

self.onmessage = (event: MessageEvent<FloodFillRequest>) => {
  const { imageData, startX, startY, fillColor, ...options } = event.data;
  try {
    const { width, height, data } = imageData;
    const start = (startY * width + startX) * 4;
    const colour = [fillColor.r, fillColor.g, fillColor.b, fillColor.a];
    if (fillColor.a === 255 && colour.every((value, i) => Math.abs(data[start + i] - value) <= 2)) { reply({}); return; }

    const { mask, bounds, open } = floodRegion(data, width, height, startX, startY, options);
    const paint = new ImageData(bounds.maxX - bounds.minX + 1, bounds.maxY - bounds.minY + 1);
    for (let y = 0; y < paint.height; y++) for (let x = 0; x < paint.width; x++) {
      if (mask[(bounds.minY + y) * width + bounds.minX + x]) paint.data.set(colour, (y * paint.width + x) * 4);
    }
    reply({ paint, bounds, open }, [paint.data.buffer]);
  } catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) });
  }
};
