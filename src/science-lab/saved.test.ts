import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Grade } from '../maths-lab/logic';
import { investigate, TESTS } from './investigate';
import { growDay, healthWord, leafWord, plantLooks, plantNote, SEED, stemWord, type Light, type Plant, type Water } from './logic';
import { MemoryContext, newMemory } from './memory';
import { MODELS } from './models';
import { reportHtml, reportName } from './report';
import { deleteExperiment, listExperiments, makeExperiment, readExperiment, saveExperiment, sessionFrom } from './saved';
import { newSession, started, type Session } from './session';

const grown = (days: number, water: Water, light: Light, from: Plant = SEED) => { let plant = from; for (let i = 0; i < days; i++) plant = growDay(plant, water, light); return plant; };
const words = (plant: Plant) => [leafWord(plant), stemWord(plant), healthWord(plant)];
const model = (id: string) => MODELS.find((one) => one.id === id)!;

describe('plants in the sun and in the dark', () => {
  it('shows on Day 7 that the taller plant is not the healthier one', () => {
    const sun = grown(7, 1, 2), dark = grown(7, 1, 0);
    expect([sun.height, dark.height]).toEqual([5.8, 8.2]);
    expect(words(sun)).toEqual(['Green', 'Strong', 'Healthy']); expect(words(dark)).toEqual(['Pale yellow', 'Thin, weak', 'Weak']);
    expect(dark.health).toBeLessThan(sun.health);
    for (let day = 3; day < 25; day++) { const plant = grown(day, 1, 0); expect(healthWord(plant), `day ${day}`).not.toBe('Healthy'); if (day > 3) expect(plantNote([grown(day, 1, 2), plant], [2, 0]), `day ${day}`).not.toBe(''); }
    const note = plantNote([sun, dark], [2, 0]); expect(note).toContain('Plant B is taller, but not healthier'); expect(note).toContain('Height alone does not show health'); expect(plantNote([dark, sun], [0, 2])).toContain('Plant A is taller');
  });
  it('says nothing about light when there is nothing to say', () => { expect(plantNote([SEED, SEED], [2, 0])).toBe(''); expect(plantNote([grown(7, 1, 2), grown(7, 1, 2)], [2, 2])).toBe(''); expect(plantNote([grown(20, 1, 0), grown(20, 1, 2)], [0, 2])).toContain('Plant A has died'); expect(plantLooks(SEED)).toBe('Not sprouted yet'); });
  it('greens a pale plant slowly in the light, and never brings a dead one back', () => {
    const dark = grown(7, 1, 0), day = growDay(dark, 1, 2); expect(leafWord(day)).toBe('Pale yellow'); expect(leafWord(grown(6, 1, 2, dark))).toBe('Green'); expect(grown(6, 1, 2, dark).health).toBeGreaterThan(dark.health);
    expect(healthWord(grown(10, 1, 2, grown(20, 1, 0)))).toBe('Dead');
  });
  it('asks and explains the same thing in the lab', () => { const grow = model('grow'); expect(grow.stages[1]).toMatch(/dark it stretches/); expect(grow.quiz.some(([ask, answer]) => ask.includes('taller') && answer.startsWith('No'))).toBe(true); });
});

describe('light for plants investigation', () => {
  const draw = (phase: number, work: unknown, grade = 5) => { const memory = newMemory(); memory.values = { chosen: 'Light for plants', phase, work: work === null ? {} : { 'Light for plants': work } }; return renderToStaticMarkup(createElement(MemoryContext.Provider, { value: { memory, paused: false } }, createElement(investigate.View, { t: 0, stage: 0, labels: true, grade: grade as Grade, pace: 1, read: () => {} }))); };
  const results = [[6, 6, 5], [8, 8, 9]];
  it('decides by health and not by height', () => {
    const html = draw(4, { votes: [5, 1], results, looks: [[0, 0, 0], [2, 2, 2]] });
    expect(html).toContain('Our prediction matched the result.'); expect(html).toContain('Taller: Dark cupboard'); expect(html).toMatch(/Healthier<\/text><text[^>]*>Sunny window</);
  });
  it('does not name a winner from height only', () => { const html = draw(4, { votes: [5, 1], results, looks: [[-1, -1, -1], [-1, -1, -1]] }); expect(html).toContain('Record the health first.'); expect(html).not.toContain('Our prediction matched'); });
  it('asks for leaf colour, stem and health beside the height', () => { const html = draw(3, null); for (const word of ['Leaf colour', 'Stem', 'Health', 'Average height only']) expect(html).toContain(word); expect(draw(1, null)).toContain('healthier'); });
  it('keeps the chosen test when the class is changed', () => { expect(draw(0, null, 3)).toContain('Do seedlings grow better'); expect(TESTS.filter((one) => one.look)).toHaveLength(1); });
});

/** A small stand-in for the browser's storage, which can be made to fail. */
class Shelf { items = new Map<string, string>(); fault: Error | null = null; get length() { return this.items.size; } key(i: number) { return [...this.items.keys()][i] ?? null; } getItem(key: string) { return this.items.get(key) ?? null; } setItem(key: string, value: string) { if (this.fault) throw this.fault; this.items.set(key, value); } removeItem(key: string) { if (this.fault) throw this.fault; this.items.delete(key); } }
const work = (): Session => { const one = newSession(model('grow')), sun = grown(7, 1, 2), dark = grown(7, 1, 0); one.t = 7.2; one.stage = 2; one.memory.steps = 2; one.memory.values = { set: [{ water: 1, light: 2 }, { water: 1, light: 0 }], pots: [sun, dark] }; one.memory.said = { 'Plant A': 'Water, sun', 'Plant B': 'Water, dark' };
  one.memory.reading = { at: 'Day 7', unit: 'cm', values: { 'Plant A': sun.height, 'Plant B': dark.height }, looks: { 'Plant A': plantLooks(sun), 'Plant B': plantLooks(dark) }, note: plantNote([sun, dark], [2, 0]) }; one.notes = { rows: [{ ...one.memory.reading, settings: { ...one.memory.said } }], words: ['B is tall but <pale> & "weak"'] }; return one; };
const made = (id = 'a', at = '2026-12-31T08:00:00Z') => makeExperiment(id, model('grow'), 5, work(), new Date(at));

describe('saving on this device', () => {
  let shelf: Shelf;
  beforeEach(() => { shelf = new Shelf(); vi.stubGlobal('localStorage', shelf); });
  afterEach(() => vi.unstubAllGlobals());
  it('saves, lists newest first, opens the same work and deletes', () => {
    expect(saveExperiment(made('a'))).toEqual({ ok: true }); expect(saveExperiment(made('b', '2026-12-31T09:00:00Z'))).toEqual({ ok: true });
    const { list } = listExperiments(); expect(list.map((one) => one.id)).toEqual(['b', 'a']);
    const back = sessionFrom(list[1]), before = work(); expect(back.memory.values).toEqual(before.memory.values); expect(back.notes).toEqual(before.notes); expect([back.t, back.stage, back.memory.steps]).toEqual([7.2, 2, 2]); expect(started(back)).toBe(true);
    expect(deleteExperiment('a')).toEqual({ ok: true }); expect(listExperiments().list.map((one) => one.id)).toEqual(['b']);
  });
  it('changes a saved experiment without making another', () => { saveExperiment(made('a')); saveExperiment({ ...made('a'), stage: 3 }); expect(listExperiments().list.map((one) => one.stage)).toEqual([3]); });
  it('says why when it cannot save, and keeps the old copy', () => {
    saveExperiment(made('a')); shelf.fault = new DOMException('full', 'QuotaExceededError');
    const full = saveExperiment({ ...made('a'), stage: 4 }); expect(full.ok).toBe(false); expect(!full.ok && full.why).toContain('no room left'); expect(listExperiments().list[0].stage).toBe(2); expect(deleteExperiment('a').ok).toBe(false);
    shelf.fault = null; for (let i = 0; i < 29; i++) expect(saveExperiment(made(`n${i}`)).ok).toBe(true); const many = saveExperiment(made('more')); expect(!many.ok && many.why).toContain('already has 30');
    const drawn = made('a'); drawn.strokes = [{ id: 1, colour: '#000', points: 'x'.repeat(400_000) }]; expect(saveExperiment(drawn).ok).toBe(false);
  });
  it('works when the browser blocks storage', () => {
    vi.stubGlobal('localStorage', new Proxy({}, { get() { throw new DOMException('blocked', 'SecurityError'); } }));
    expect(listExperiments().why).toContain('does not let'); expect(saveExperiment(made()).ok).toBe(false); expect(deleteExperiment('a').ok).toBe(false);
  });
  it('leaves other boards’ storage and damaged experiments alone', () => {
    shelf.items.set('jhw_doc_1', 'board'); shelf.items.set('jhw-science-experiment:bad', '{"v":1'); shelf.items.set('jhw-science-experiment:new', JSON.stringify({ ...made('new'), v: 2 })); saveExperiment(made('a'));
    const { list, broken } = listExperiments(); expect(list.map((one) => one.id)).toEqual(['a']); expect(broken.sort()).toEqual(['bad', 'new']); expect(shelf.items.get('jhw_doc_1')).toBe('board');
    for (const wrong of [{ model: 'nothing' }, { stage: 99 }, { grade: 9 }, { rows: [{ at: 'x' }] }, { strokes: 'x' }, { values: null }, { savedAt: 'today' }]) expect(readExperiment(JSON.stringify({ ...made(), ...wrong })), JSON.stringify(wrong)).toBeNull();
  });
  it('keeps no place for a child’s name', () => expect(Object.keys(made()).sort()).toEqual(['grade', 'id', 'labels', 'model', 'now', 'rows', 'savedAt', 'settings', 'stage', 'steps', 'strokes', 't', 'v', 'values', 'words']));
});

describe('report', () => {
  it('has the settings, readings, looks and observations, and nothing from outside', () => {
    const html = reportHtml(made());
    for (const text of ['Grow a plant', 'Grade 3', 'Water, sun', 'Water, dark', 'Day 7', '5.8', '8.2', 'pale yellow', 'Height alone does not show health', '<svg', 'B is tall but &#60;pale&#62; &#38; &#34;weak&#34;']) expect(html).toContain(text);
    expect(html).toContain('color-scheme:light'); expect(html).not.toMatch(/<script|https?:|NaN|undefined/); expect(reportName(made())).toBe('science-grow-2026-12-31.html');
  });
  it('can be made for every model, even with nothing recorded', () => { for (const one of MODELS) { const html = reportHtml(makeExperiment('x', one, one.grades[0], newSession(one))); expect(html).toContain('No readings were recorded.'); expect(html).not.toMatch(/NaN|undefined/); } });
});
