export interface Hsv { h: number; s: number; v: number }

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const hex2 = (n: number) => Math.round(clamp01(n) * 255).toString(16).padStart(2, '0');
const toHex = (rgb: number[]) => `#${rgb.map(hex2).join('')}`;

export function hexToRgb(hex: string): [number, number, number] {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
  const full = short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : hex;
  if (!/^#[0-9a-f]{6}$/i.test(full)) return [0, 0, 0];
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as [number, number, number];
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return toHex([channel(5), channel(3), channel(1)]);
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(hex);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  let h = 0;
  if (d) h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
}

/**
 * Mixes two colours the way paint does, so blue and yellow give green. Averaging screen light would give grey.
 * `amount` is how much of the second colour goes in, from 0 to 1.
 */
export function mixPaint(first: string, second: string, amount: number): string {
  const t = clamp01(amount);
  if (t === 0) return first;
  if (t === 1) return second;
  const a = hexToRgb(first), b = hexToRgb(second);
  // Each paint soaks up light, so the light left over multiplies. The floor keeps black from swallowing everything.
  const mixed = a.map((x, i) => Math.pow(Math.max(x, 0.03), 1 - t) * Math.pow(Math.max(b[i], 0.03), t));
  const wanted = Math.max(...a) * (1 - t) + Math.max(...b) * t;
  const lift = Math.sqrt(wanted / Math.max(...mixed));
  return toHex(mixed.map((x) => x * Math.max(1, lift)));
}
