/** How big the buttons and panels are drawn. The board itself is never scaled, only the controls around it. */
export type UiSize = 'auto' | 'normal' | 'large' | 'xlarge';

export const UI_SIZE_KEY = 'jhw_ui_size';
export const UI_SIZES: { id: UiSize; label: string }[] = [
  { id: 'auto', label: 'Automatic' },
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra large' },
];

export function loadUiSize(): UiSize {
  try {
    const saved = localStorage.getItem(UI_SIZE_KEY);
    return UI_SIZES.some((size) => size.id === saved) ? (saved as UiSize) : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * The controls are designed for a 1280x800 board. A TV that reports its full 1920 or 3840 pixels would show them
 * tiny, so they grow until the screen "feels" like that board again. A computer with a mouse grows far less,
 * because its screen is an arm's length away; from 2400px it is treated as a TV whatever the pointer.
 */
export function uiScaleFor(width: number, height: number, touch: boolean, size: UiSize = 'auto'): number {
  if (width < 760) return 1; // Phones already use finger-sized buttons that fill the width.
  const fit = Math.max(1, Math.min(width / 1280, height / 800));
  const auto = touch || width >= 2400 ? fit : 1 + (fit - 1) * 0.4;
  const wanted = size === 'normal' ? 1 : size === 'large' ? auto * 1.2 : size === 'xlarge' ? auto * 1.4 : auto;
  // Never so big that the toolbar runs out of screen.
  const largest = Math.max(1, Math.min(width / 760, height / 440));
  return Math.round(Math.min(wanted, largest) * 100) / 100;
}

/**
 * Which toolbar arrangement fits, judged by the room left once the controls are scaled:
 * - `row`: wide board, everything on a single line
 * - `slim`: wide but not tall, smaller buttons on two lines
 * - `short`: a phone on its side or a 960x540 TV browser, where height is precious
 * - `roomy`: everything else
 */
export type WhiteboardLayout = 'row' | 'slim' | 'short' | 'roomy';

export function layoutFor(width: number, height: number, scale: number): WhiteboardLayout {
  const w = width / scale;
  const h = height / scale;
  if (w >= 1280 && h <= 800) return 'row';
  if (w >= 560 && h < 600) return 'short';
  if (w >= 1000 && h <= 800) return 'slim';
  return 'roomy';
}
