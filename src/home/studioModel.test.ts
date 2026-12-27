import { describe, expect, it } from 'vitest';
import { readStudioPrefs, themes, themeWidgets, widgetNames } from './studioModel';

describe('Home page themes', () => {
  it('starts with the first theme, which shows what the home page always showed', () => {
    const first = { theme: 0, show: [0, 1, 2, 3, 4, 5] };
    for (const raw of [null, '', '{broken', '[]', '{"theme":9,"show":[1]}', '{"theme":1}']) expect(readStudioPrefs(raw), String(raw)).toEqual(first);
  });
  it('keeps a saved choice and drops widgets it does not know', () => {
    expect(readStudioPrefs('{"theme":2,"show":[7,2,99,"x",2]}')).toEqual({ theme: 2, show: [2, 7] });
    expect(readStudioPrefs('{"theme":1,"show":[]}')).toEqual({ theme: 1, show: [] });
  });
  it('gives every theme widgets that exist', () => {
    expect(themeWidgets).toHaveLength(themes.length);
    for (const show of themeWidgets) for (const widget of show) expect(widgetNames[widget]).toBeTruthy();
  });
});
