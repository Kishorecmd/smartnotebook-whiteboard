/**
 * Pushes colour along with the finger. `held` is what the finger has picked up so far, `size` pixels square, with the
 * colour already multiplied by how solid it is, so clear paper blends in without leaving dark edges.
 */
export function smudgeStep(pixels: Uint8ClampedArray, held: Float32Array, size: number, strength = 0.72): void {
  const middle = (size - 1) / 2, reach = size / 2;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const away = Math.hypot(x - middle, y - middle) / reach;
      if (away >= 1) continue;
      const pull = strength * (1 - away * away);
      const alpha = pixels[i + 3] / 255;
      const mixedAlpha = alpha + (held[i + 3] - alpha) * pull;
      for (let c = 0; c < 3; c++) {
        const own = pixels[i + c] * alpha;
        const mixed = own + (held[i + c] - own) * pull;
        pixels[i + c] = mixedAlpha > 0.002 ? mixed / mixedAlpha : 0;
        held[i + c] += (own - held[i + c]) * 0.22;
      }
      pixels[i + 3] = mixedAlpha * 255;
      held[i + 3] += (alpha - held[i + 3]) * 0.22;
    }
  }
}

export function pickUp(pixels: Uint8ClampedArray): Float32Array {
  const held = new Float32Array(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    held[i] = pixels[i] * alpha; held[i + 1] = pixels[i + 1] * alpha; held[i + 2] = pixels[i + 2] * alpha; held[i + 3] = alpha;
  }
  return held;
}
