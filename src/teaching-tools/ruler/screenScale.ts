const KEY = 'jhw-pixels-per-cm';
/** Pixels in a real centimetre on this screen, once a teacher has matched a card. */
export function screenScale(): number | undefined {
  try { const kept = Number(localStorage.getItem(KEY)); return kept >= 10 && kept <= 300 ? kept : undefined; } catch { return undefined; }
}
export function rememberScale(pixelsPerCm: number) { try { localStorage.setItem(KEY, String(pixelsPerCm)); } catch { /* This ruler is still set. */ } }
