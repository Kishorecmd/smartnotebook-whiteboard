import { useEffect, useRef, useState } from 'react';

/**
 * True while ink is going down on the board (and for a beat after, so the next stroke of a word does not make the
 * controls flicker). Toolbars use it to step aside from writing and from a resting palm.
 */
export function useInking(enabled: boolean): boolean {
  const [inking, setInking] = useState(false);
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!enabled) return;
    const down = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('canvas')) return;
      clearTimeout(release.current);
      setInking(true);
    };
    const up = () => { clearTimeout(release.current); release.current = setTimeout(() => setInking(false), 450); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      clearTimeout(release.current);
      setInking(false);
    };
  }, [enabled]);
  return enabled && inking;
}

export const isInkTool = (tool: string): boolean => ['pen', 'pencil', 'brush', 'crayon', 'marker', 'highlighter', 'eraser'].includes(tool);
