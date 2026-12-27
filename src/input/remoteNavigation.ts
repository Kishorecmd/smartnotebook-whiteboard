export type Direction = 'up' | 'down' | 'left' | 'right';
export interface Box { left: number; top: number; right: number; bottom: number }

const KEYS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const FOCUSABLE = 'button:not(:disabled), a[href], select, input:not([type=hidden]):not(:disabled), textarea, [tabindex="0"][role=button]';

/** The nearest box in the pressed direction, preferring one that is straight ahead. Returns -1 when there is none. */
export function nextInDirection(from: Box, boxes: Box[], direction: Direction): number {
  const across = direction === 'left' || direction === 'right';
  const forward = direction === 'right' || direction === 'down';
  const centre = (box: Box) => across ? (box.left + box.right) / 2 : (box.top + box.bottom) / 2;
  const side = (box: Box) => across ? [box.top, box.bottom] : [box.left, box.right];
  const [fromStart, fromEnd] = side(from);
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((box, index) => {
    const ahead = (centre(box) - centre(from)) * (forward ? 1 : -1);
    if (ahead <= 1) return;
    const [start, end] = side(box);
    const missed = Math.max(0, start - fromEnd, fromStart - end);
    const score = ahead + missed * 4;
    if (score < bestScore) { best = index; bestScore = score; }
  });
  return best;
}

const visible = (element: Element) => {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight
    && getComputedStyle(element).visibility !== 'hidden';
};

/**
 * Lets a TV remote (or the arrow keys) move between buttons, with OK to press. It keeps out of the way when the
 * arrows already mean something: typing, sliders and lists, moving a selected object, or turning pages while
 * presenting.
 */
export function startRemoteNavigation(isBusy: () => boolean): () => void {
  const onKey = (event: KeyboardEvent) => {
    const direction = KEYS[event.key];
    if (!direction || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || isBusy()) return;
    const active = document.activeElement as HTMLElement | null;
    if (active?.matches('textarea, select, iframe, video, audio, [contenteditable=true], input:not([type=checkbox]):not([type=button])')) return;
    // Stay inside an open dialog.
    const dialogs = [...document.querySelectorAll('dialog[open], [aria-modal=true]')].filter(visible);
    const scope = dialogs[dialogs.length - 1] ?? document;
    const targets = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
    const onControl = !!active && active !== document.body && targets.includes(active);
    const next = onControl
      ? targets.filter((element) => element !== active)[nextInDirection(active.getBoundingClientRect(), targets.filter((element) => element !== active).map((element) => element.getBoundingClientRect()), direction)]
      : targets.find((element) => element.matches('.main-toolbar-strip [aria-pressed=true]')) ?? targets[0];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
