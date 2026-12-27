/**
 * Small stand-ins for browser features that TVs and tablets with an older browser (from Chrome 87) do not have.
 * Each one is added only when it is missing. Import this before anything else, in the page and in workers.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const add = (target: any, name: string, value: unknown) => {
  if (target && !(name in target)) Object.defineProperty(target, name, { value, writable: true, configurable: true });
};

function at(this: ArrayLike<unknown>, index: number) {
  const whole = Math.trunc(index) || 0;
  return this[whole < 0 ? this.length + whole : whole];
}
add(Array.prototype, 'at', at);
add(String.prototype, 'at', at);
add(Object.getPrototypeOf(Uint8Array.prototype), 'at', at);

const findLastIndex = function (this: unknown[], test: (value: unknown, index: number, list: unknown[]) => unknown, self?: unknown) {
  for (let index = this.length - 1; index >= 0; index--) if (test.call(self, this[index], index, this)) return index;
  return -1;
};
add(Array.prototype, 'findLastIndex', findLastIndex);
add(Array.prototype, 'findLast', function (this: unknown[], test: (value: unknown, index: number, list: unknown[]) => unknown, self?: unknown) {
  return this[findLastIndex.call(this, test, self)];
});
add(Object, 'hasOwn', (object: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(object, key));

add(globalThis, 'structuredClone', (value: unknown) => {
  const seen = new Map<object, unknown>();
  const copy = (item: any): any => {
    if (typeof item === 'function' || typeof item === 'symbol') throw new DOMException('This value could not be copied.', 'DataCloneError');
    if (item === null || typeof item !== 'object') return item;
    if (seen.has(item)) return seen.get(item);
    const keep = <T>(result: T) => { seen.set(item, result); return result; };
    if (Array.isArray(item)) { const list = keep(new Array(item.length)); Object.keys(item).forEach((key) => { list[key as any] = copy((item as any)[key]); }); return list; }
    if (item instanceof Date) return keep(new Date(item.getTime()));
    if (item instanceof RegExp) return keep(new RegExp(item.source, item.flags));
    if (item instanceof Map) { const map = keep(new Map()); item.forEach((entry, key) => map.set(copy(key), copy(entry))); return map; }
    if (item instanceof Set) { const set = keep(new Set()); item.forEach((entry) => set.add(copy(entry))); return set; }
    if (item instanceof ArrayBuffer) return keep(item.slice(0));
    if (ArrayBuffer.isView(item)) {
      const view = item as any;
      const buffer = copy(view.buffer);
      return keep(new view.constructor(buffer, view.byteOffset, view instanceof DataView ? view.byteLength : view.length));
    }
    if (typeof Blob !== 'undefined' && item instanceof Blob) return item; // never changes, so sharing it is safe
    if (typeof ImageData !== 'undefined' && item instanceof ImageData) return keep(new ImageData(new Uint8ClampedArray(item.data), item.width, item.height));
    if (item instanceof Error) { const error = keep(new Error(item.message)); error.name = item.name; error.stack = item.stack; return error; }
    const kind = Object.prototype.toString.call(item);
    if (kind !== '[object Object]') throw new DOMException('This value could not be copied.', 'DataCloneError');
    const object: Record<string, unknown> = keep({});
    Object.keys(item).forEach((key) => { object[key] = copy(item[key]); });
    return object;
  };
  return copy(value);
});

if (typeof crypto !== 'undefined') {
  add(crypto, 'randomUUID', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  });
}

if (typeof AbortSignal !== 'undefined') {
  // Before Chrome 98 a signal does not carry the reason it was stopped for, so it is kept on the signal here.
  const stop = (controller: AbortController, reason: unknown) => {
    if (controller.signal.aborted) return;
    if (!('reason' in AbortSignal.prototype)) Object.defineProperty(controller.signal, 'reason', { value: reason, configurable: true });
    controller.abort(reason);
  };
  add(AbortSignal.prototype, 'throwIfAborted', function (this: AbortSignal) {
    if (this.aborted) throw this.reason ?? new DOMException('This was stopped.', 'AbortError');
  });
  add(AbortSignal, 'timeout', (milliseconds: number) => {
    const controller = new AbortController();
    setTimeout(() => stop(controller, new DOMException('This took too long.', 'TimeoutError')), milliseconds);
    return controller.signal;
  });
  add(AbortSignal, 'any', (signals: Iterable<AbortSignal>) => {
    const controller = new AbortController();
    const list = Array.from(signals);
    const done = (event: Event) => finish(event.target as AbortSignal);
    const finish = (signal: AbortSignal) => {
      list.forEach((each) => each.removeEventListener('abort', done));
      stop(controller, signal.reason ?? new DOMException('This was stopped.', 'AbortError'));
    };
    const stopped = list.find((signal) => signal.aborted);
    if (stopped) finish(stopped);
    else list.forEach((signal) => signal.addEventListener('abort', done));
    return controller.signal;
  });
}

/** Rounded corners: takes one radius or the usual list of one to four, and shrinks them when they do not fit. */
function roundRect(this: CanvasPath, x: number, y: number, width: number, height: number, radii: number | DOMPointInit | Array<number | DOMPointInit> = 0) {
  const list = (Array.isArray(radii) ? radii : [radii]).map((radius) => typeof radius === 'number' ? radius : Math.max(radius.x ?? 0, radius.y ?? 0));
  if (list.some((radius) => radius < 0)) throw new RangeError('A corner radius cannot be negative.');
  const [topLeft = 0, topRight = topLeft, bottomRight = topLeft, bottomLeft = topRight] = list;
  const wide = Math.abs(width), high = Math.abs(height);
  const fit = Math.min(1, ...([[wide, topLeft + topRight], [wide, bottomLeft + bottomRight], [high, topLeft + bottomLeft], [high, topRight + bottomRight]]
    .map(([side, corners]) => corners > 0 ? side / corners : 1)));
  const left = Math.min(x, x + width), top = Math.min(y, y + height), right = left + wide, bottom = top + high;
  const [a, b, c, d] = [topLeft, topRight, bottomRight, bottomLeft].map((radius) => radius * fit);
  this.moveTo(left + a, top);
  this.lineTo(right - b, top); this.arcTo(right, top, right, top + b, b);
  this.lineTo(right, bottom - c); this.arcTo(right, bottom, right - c, bottom, c);
  this.lineTo(left + d, bottom); this.arcTo(left, bottom, left, bottom - d, d);
  this.lineTo(left, top + a); this.arcTo(left, top, left + a, top, a);
  this.closePath();
}
for (const name of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'Path2D']) add((globalThis as any)[name]?.prototype, 'roundRect', roundRect);

export {};
