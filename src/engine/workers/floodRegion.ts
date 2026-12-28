export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }
export interface FloodRegion {
  /** 1 where the colour goes. */
  mask: Uint8Array;
  bounds: Bounds;
  /** The colour would run off the screen, because the line has an opening or the tap was outside the drawing. */
  open: boolean;
}
export interface FloodOptions {
  tolerance?: number;
  /** Widest opening in a line, in pixels, that still counts as closed. */
  gap?: number;
  /** How far the colour creeps under the soft edge of a line, in pixels. */
  under?: number;
}

interface Spread { mask: Uint8Array; bounds: Bounds; edge: boolean }

/** Everything reachable from the start without crossing a wall. */
function spread(blocked: Uint8Array, width: number, height: number, start: number): Spread {
  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const bounds = { minX: width, minY: height, maxX: -1, maxY: -1 };
  let head = 0, tail = 0, edge = false;
  queue[tail++] = start;
  mask[start] = 1;
  while (head < tail) {
    const at = queue[head++];
    const x = at % width, y = (at - x) / width;
    if (x < bounds.minX) bounds.minX = x;
    if (x > bounds.maxX) bounds.maxX = x;
    if (y < bounds.minY) bounds.minY = y;
    if (y > bounds.maxY) bounds.maxY = y;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge = true;
    if (x > 0 && !mask[at - 1] && !blocked[at - 1]) { mask[at - 1] = 1; queue[tail++] = at - 1; }
    if (x < width - 1 && !mask[at + 1] && !blocked[at + 1]) { mask[at + 1] = 1; queue[tail++] = at + 1; }
    if (y > 0 && !mask[at - width] && !blocked[at - width]) { mask[at - width] = 1; queue[tail++] = at - width; }
    if (y < height - 1 && !mask[at + width] && !blocked[at + width]) { mask[at + width] = 1; queue[tail++] = at + width; }
  }
  return { mask, bounds, edge };
}

/** Thickens walls by `r` pixels each way: along rows, then along columns. */
function thicken(walls: Uint8Array, width: number, height: number, r: number): Uint8Array {
  const pass = (from: Uint8Array, count: number, length: number, step: number, stride: number) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < count; line++) {
      const base = line * stride;
      let last = -Infinity;
      for (let i = 0; i < length; i++) {
        if (from[base + i * step]) last = i;
        if (i - last <= r) to[base + i * step] = 1;
      }
      last = Infinity;
      for (let i = length - 1; i >= 0; i--) {
        if (from[base + i * step]) last = i;
        if (last - i <= r) to[base + i * step] = 1;
      }
    }
    return to;
  };
  return pass(pass(walls, height, width, 1, width), width, height, width, 1);
}

/** Lets a region creep outwards one pixel at a time, only where `allowed` says so. */
function creep(region: Spread, width: number, height: number, steps: number, allowed: (at: number) => boolean): void {
  const { mask, bounds } = region;
  let front: number[] = [];
  for (let y = bounds.minY; y <= bounds.maxY; y++) for (let x = bounds.minX; x <= bounds.maxX; x++) {
    const at = y * width + x;
    if (!mask[at]) continue;
    if ((x > 0 && !mask[at - 1]) || (x < width - 1 && !mask[at + 1]) || (y > 0 && !mask[at - width]) || (y < height - 1 && !mask[at + width])) front.push(at);
  }
  for (let step = 0; step < steps && front.length; step++) {
    const next: number[] = [];
    for (const at of front) {
      const x = at % width, y = (at - x) / width;
      const visit = (to: number, tx: number, ty: number) => {
        if (mask[to] || !allowed(to)) return;
        mask[to] = 1;
        next.push(to);
        if (tx < bounds.minX) bounds.minX = tx;
        if (tx > bounds.maxX) bounds.maxX = tx;
        if (ty < bounds.minY) bounds.minY = ty;
        if (ty > bounds.maxY) bounds.maxY = ty;
      };
      if (x > 0) visit(at - 1, x - 1, y);
      if (x < width - 1) visit(at + 1, x + 1, y);
      if (y > 0) visit(at - width, x, y - 1);
      if (y < height - 1) visit(at + width, x, y + 1);
    }
    front = next;
  }
}

/**
 * Finds the area to colour from one tap. A shape that is properly closed is filled exactly. When the colour would
 * run off the screen, small openings in the line are treated as closed, smallest first, since children rarely
 * join a line up perfectly.
 */
export function floodRegion(data: Uint8ClampedArray, width: number, height: number, startX: number, startY: number,
  { tolerance = 96, gap = 0, under = 0 }: FloodOptions = {}): FloodRegion {
  const start = startY * width + startX;
  const [r, g, b, a] = [0, 1, 2, 3].map((i) => data[start * 4 + i]);
  const far = (at: number) => {
    const i = at * 4;
    return Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) + Math.abs(data[i + 3] - a);
  };
  const walls = new Uint8Array(width * height);
  for (let at = 0; at < walls.length; at++) if (far(at) > tolerance) walls[at] = 1;

  let region = spread(walls, width, height, start);
  if (region.edge && gap > 0) {
    const reach = Math.ceil(gap / 2);
    const radii = [Math.ceil(reach / 3), Math.ceil(reach * 2 / 3), reach];
    for (const radius of radii.filter((value, i) => radii.indexOf(value) === i)) {
      const thick = thicken(walls, width, height, radius);
      if (thick[start]) break;
      const closed = spread(thick, width, height, start);
      if (closed.edge) continue;
      // The thicker walls kept the colour away from the line: let it back in, but only as far as they pushed it.
      // Corners are reached diagonally, so a little further is needed there.
      creep(closed, width, height, Math.ceil(radius * 1.5), (at) => !walls[at]);
      region = closed;
      break;
    }
  }
  // The soft edge of a line is half line, half paper. Colour goes under it so no pale rim is left behind.
  if (under > 0) creep(region, width, height, under, (at) => walls[at] === 1 && far(at) < 380);
  return { mask: region.mask, bounds: region.bounds, open: region.edge };
}
