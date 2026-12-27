import { useEffect, useState } from 'react';

export const STUDIO_KEY = 'jis.studio.v1';
export const themes = ['Sunny start', 'Space challenge', 'Ocean focus'] as const;
export const widgetNames = ['Attendance', 'Up next', 'Timetable', 'Learning goals', 'Word of the day', 'Birthdays', 'Countdown', 'Class stars'] as const;
/** The widgets each theme starts with, as positions in `widgetNames`. */
export const themeWidgets: readonly (readonly number[])[] = [[0, 1, 2, 3, 4, 5], [1, 2, 3, 6, 7], [2, 3, 4, 6]];
export type StudioPrefs = { theme: number; show: number[] };

/** Anything unreadable in the browser's storage gives the first theme. */
export function readStudioPrefs(raw: string | null): StudioPrefs {
  try {
    const saved = JSON.parse(raw || 'null');
    if (saved && themeWidgets[saved.theme] && Array.isArray(saved.show)) {
      return { theme: saved.theme, show: widgetNames.map((_, i) => i).filter(i => saved.show.includes(i)) };
    }
  } catch { /* fall through */ }
  return { theme: 0, show: [...themeWidgets[0]] };
}

export function useStudio() {
  const [prefs, setPrefs] = useState<StudioPrefs>(() => {
    try { return readStudioPrefs(localStorage.getItem(STUDIO_KEY)); } catch { return readStudioPrefs(null); }
  });
  useEffect(() => { try { localStorage.setItem(STUDIO_KEY, JSON.stringify(prefs)); } catch { /* private window */ } }, [prefs]);
  return {
    ...prefs,
    has: (widget: number) => prefs.show.includes(widget),
    chooseTheme: (theme: number) => setPrefs({ theme, show: [...themeWidgets[theme]] }),
    toggle: (widget: number) => setPrefs(p => ({ ...p, show: p.show.includes(widget) ? p.show.filter(w => w !== widget) : [...p.show, widget] })),
  };
}
export type StudioState = ReturnType<typeof useStudio>;
