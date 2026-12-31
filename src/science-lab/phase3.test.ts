import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Grade } from '../maths-lab/logic';
import { inSpace, onBall, onSurface } from './globe';
import { earthsWide, fieldAt, fieldLines, PLANETS, SHEER, shadowHeight, type Reading } from './logic';
import { MemoryContext, newMemory, type Memory } from './memory';
import { MODELS } from './models';
import { reportHtml } from './report';
import { makeExperiment, readExperiment, sessionFrom } from './saved';
import { newSession } from './session';
import { CIRCUIT_TASKS, circuitNow, DONE, endLevel, MAGNET_TASKS, SHADOW_TASKS, SOLAR_TASKS, tasksFor, type Task } from './tasks';

const model = (id: string) => MODELS.find((one) => one.id === id)!;
const PHASE3 = ['solar', 'magnet', 'lights', 'circuit', 'conductors', 'shadow', 'mirror'];
const draw = (id: string, values: Record<string, unknown> = {}, grade = model(id).grades[1], t = 0) => { const memory = newMemory(); memory.values = values; return renderToStaticMarkup(createElement(MemoryContext.Provider, { value: { memory, paused: false } }, createElement(model(id).View, { t, stage: 0, labels: true, grade, pace: 1, read: () => {}, playing: false, play: () => {} }))); };
const words = (html: string) => html.replace(/<[^>]+>/g, ' ');

describe('light and shadow', () => {
  it('measures a shadow only when there is one', () => {
    expect(shadowHeight('card', 51)).toBe(51); expect(shadowHeight('tracing', 51)).toBe(51); expect(shadowHeight('glass', 51)).toBeNull();
    expect([SHEER.card.word, SHEER.tracing.word, SHEER.glass.word]).toEqual(['opaque', 'translucent', 'transparent']); expect(SHEER.card.through).toBeLessThan(SHEER.tracing.through); expect(SHEER.tracing.through).toBeLessThan(SHEER.glass.through);
  });
  it('never gives clear glass a height, in the picture or in its label', () => {
    const at = { torch: { x: 120, y: 230 }, object: 330 }, card = draw('shadow', { ...at, kind: 'card' }), paper = draw('shadow', { ...at, kind: 'tracing' }), glass = draw('shadow', { ...at, kind: 'glass' });
    expect(card).toContain('Dark shadow: 53 cm tall'); expect(card).toMatch(/aria-label="Cardboard is opaque[^"]*53 cm tall/); expect(paper).toContain('Faint shadow: 53 cm tall');
    expect(glass).toContain('Shadow: N/A'); expect(glass).toMatch(/aria-label="Clear glass is transparent[^"]*no measurable shadow/); expect(glass).not.toMatch(/\d+ cm/);
    const all = words(draw('shadow', { ...at, compare: true })); expect(all).toContain('Dark shadow, 53 cm tall'); expect(all).toContain('Faint shadow, 53 cm tall'); expect(all).toContain('No measurable shadow');
  });
  it('keeps N/A in a saved experiment and its report, and still opens older ones', () => {
    const one = newSession(model('shadow')), row = (n: number | null, at: string): Reading => ({ at, values: { 'Shadow height': n }, unit: 'cm' }); one.notes.rows = [row(51, 'Cardboard'), row(null, 'Clear glass')]; one.memory.reading = row(null, 'Clear glass');
    const saved = makeExperiment('a', model('shadow'), 5 as Grade, one), back = readExperiment(JSON.stringify(saved))!; expect(back.rows.map((each) => each.values['Shadow height'])).toEqual([51, null]);
    const html = reportHtml(back); expect(html).toContain('<td>N/A</td>'); expect(html).toContain('</b> N/A</li>'); expect(html).toContain('text-anchor="middle">N/A</text>'); expect(html).not.toContain('null'); expect(html.match(/<rect /g)).toHaveLength(1);
    expect(readExperiment(JSON.stringify({ ...saved, rows: [{ at: 'x', unit: 'cm', values: { a: 'tall' } }] }))).toBeNull(); expect(readExperiment(JSON.stringify({ ...saved, values: { torch: { x: 120, y: 230 }, object: 480, kind: 'glass' } }))).not.toBeNull();
  });
});

describe('solar system', () => {
  it('compares the planets by their real widths', () => {
    for (const one of PLANETS) expect(Math.abs(earthsWide(one) - one.size), one.name).toBeLessThan(0.06);
    const html = draw('solar', { view: 'sizes' }), sizes = PLANETS.map((one) => Number(html.match(new RegExp(`aria-label="${one.name},.*?<circle r="([\\d.]+)" fill="#`))![1])); PLANETS.forEach((one, i) => expect(sizes[i] / sizes[2], one.name).toBeCloseTo(earthsWide(one), 5));
    expect(words(draw('solar', { view: 'sizes', pair: { on: true, a: 4, b: 2 } }))).toContain('About 11 fit side by side'); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (a !== b) expect(draw('solar', { view: 'sizes', pair: { on: true, a, b } })).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('says which views are to scale', () => { expect(draw('solar', { view: 'paths' })).toContain('Simplified view: not to scale'); expect(draw('solar', { view: 'close' })).toContain('size is not to scale'); expect(draw('solar', { view: 'sizes' })).toContain('True scale'); });
  it('turns a ball in three dimensions', () => {
    const flat = { spin: 0, tilt: 0, pitch: 0 }; onBall(0, 0, flat).forEach((n, i) => expect(n).toBeCloseTo([0, 0, 1][i])); onBall(0, 90, { ...flat, pitch: 90 }).forEach((n, i) => expect(n).toBeCloseTo([0, 0, 1][i])); expect(onBall(0, 0, { ...flat, spin: 30 })[0]).toBeGreaterThan(0); expect(onBall(0, 90, { ...flat, tilt: 98 })[1]).toBeLessThan(0);
    expect(onSurface([[170, 0], [180, 10], [190, 0]], flat, 10)).toBe(''); expect(onSurface([[-10, 0], [0, 10], [10, 0]], flat, 10)).toMatch(/^M/);
    const above = inSpace(100, Math.PI / 2, { yaw: 0, tilt: 90, zoom: 1 }), side = inSpace(100, Math.PI / 2, { yaw: 0, tilt: 10, zoom: 1 }); expect(above.y).toBeCloseTo(100); expect(side.y).toBeLessThan(25); expect(side.size).toBeGreaterThan(1); expect(inSpace(100, -1, { yaw: 0, tilt: 40, zoom: 1 }).behind).toBe(true);
  });
  for (const one of PLANETS) it(`draws ${one.name} from every side`, () => { for (const pitch of [-80, 0, 80]) for (const turn of [0, 130, 260]) expect(draw('solar', { view: 'close', tapped: { i: PLANETS.indexOf(one), stage: 0 }, turned: { turn, pitch, zoom: 1.4 } }, 5 as Grade, 2.2)).not.toMatch(/NaN|undefined|Infinity/); });
});

describe('magnetic field', () => {
  const n: [number, number] = [425, 250], s: [number, number] = [575, 250], box = { left: 14, right: 986, top: 58, bottom: 448 };
  it('goes from north to south outside the magnet', () => { expect(fieldAt(500, 150, n, s)[0]).toBeGreaterThan(0.9); expect(fieldAt(380, 250, n, s)[0]).toBeLessThan(-0.9); expect(fieldAt(620, 250, n, s)[0]).toBeLessThan(-0.9); expect(fieldAt(500, 350, n, s)[0]).toBeGreaterThan(0.9); });
  it('draws every line along the field', () => {
    const lines = fieldLines(n, s, box), home = lines.filter((line) => Math.hypot(line.at(-1)![0] - s[0], line.at(-1)![1] - s[1]) < 20 && Math.hypot(line[0][0] - n[0], line[0][1] - n[1]) < 20); expect(home.length).toBeGreaterThan(3);
    for (const line of lines) for (let i = 1; i < line.length - 1; i += 9) { const [x, y] = line[i], [fx, fy] = fieldAt(x, y, n, s), dx = line[i + 1][0] - x, dy = line[i + 1][1] - y; expect((fx * dx + fy * dy) / Math.hypot(dx, dy)).toBeGreaterThan(0.95); }
  });
});

describe('challenges', () => {
  const memory = (values: Record<string, unknown>, said: Record<string, string> = {}, reading: Reading | null = null): Memory => ({ ...newMemory(), values, said, reading });
  it('has some for every class that uses a Phase 3 model, easier ones first', () => {
    for (const id of PHASE3) { const one = model(id), tasks = one.tasks ?? []; expect(new Set(tasks.map((each) => each.id)).size).toBe(tasks.length); for (let grade = one.grades[0]; grade <= one.grades[1]; grade++) expect(tasksFor(tasks, grade as Grade).length, `${id} ${grade}`).toBeGreaterThan(0); expect(tasks.some((each) => each.level.includes('Explain') || each.choices)).toBe(true); }
    expect(tasksFor(CIRCUIT_TASKS, 4).some((one) => /Series|Parallel/.test(one.level))).toBe(false); expect(new Set(tasksFor(CIRCUIT_TASKS, 7).map((one) => one.level)).size).toBe(4);
  });
  it('gives every one a hint, a reason and one kind of answer', () => { for (const id of PHASE3) for (const one of model(id).tasks!) { expect(!!one.choices).not.toBe(!!one.check); expect(one.why).toMatch(/[.!]$/); expect(one.hint).toMatch(/[.?]$/); if (one.choices) { expect(new Set(one.choices).size).toBe(one.choices.length); expect(one.choices.length).toBeGreaterThan(2); } } });
  it('starts each one unsolved and draws it', () => {
    for (const id of PHASE3) for (const one of model(id).tasks!) { const html = draw(id, structuredClone(one.setup ?? {}), model(id).grades[1]); expect(html, one.id).not.toMatch(/NaN|undefined|Infinity/); }
    for (const one of CIRCUIT_TASKS) if (one.check) { const got = one.check(memory(one.setup!)); expect(typeof got, one.id).toBe('string'); expect(got).not.toContain('undefined'); }
  });
  const solve = (id: string, change: Record<string, unknown>) => { const one = CIRCUIT_TASKS.find((each) => each.id === id)!; return one.check!(memory({ ...one.setup, ...change })); };
  it('accepts right circuits and explains wrong ones', () => {
    expect(solve('fill', { 'level slots': [0, 2, 8, 7] })).toBe(true); expect(solve('push', { 'level slots': [7, 2, 8, 0] })).toBe(true); expect(solve('push', { 'level slots': [7, 2, 8, 3] })).toMatch(/battery/);
    expect(solve('off', { 'level closed': false })).toBe(true); expect(solve('off', { 'level slots': [0, null, 4, 7] })).toMatch(/Put every part back/); expect(solve('motor', { 'level slots': [0, 4, 5, 7], 'level closed': true })).toBe(true); expect(solve('motor', { 'level slots': [0, 4, 5, 7] })).toMatch(/switch is open/);
    expect(solve('two', { 'level slots': [0, 2, 3, 7] })).toBe(true); expect(solve('bright', { 'level slots': [0, 2, 1, 7] })).toBe(true); expect(solve('bright', { 'level slots': [0, 2, 3, 1] })).toMatch(/one bulb/);
    expect(solve('own', { 'level slots': [0, 2, 3, 7] })).toMatch(/Tap Parallel/); expect(solve('own', { 'level slots': [0, 7, 2, 3], 'level kind': 'parallel' })).toBe(true); expect(solve('out', { 'level slots': [0, 7, 2, null] })).toBe(true); expect(solve('out', { 'level slots': [0, 7, null, null] })).toBeTypeOf('string');
    expect(solve('both', { 'level slots': [0, 4, 2, 3] })).toBe(true); expect(solve('both', { 'level slots': [0, 7, 4, 3] })).toMatch(/only one branch/);
    expect(circuitNow(memory({})).why).toBe('gap');
  });
  const check = (list: Task[], id: string, now: Memory) => list.find((one) => one.id === id)!.check!(now);
  it('checks the other models', () => {
    expect(check(SOLAR_TASKS, 'home', memory({}, { Planet: 'Earth' }))).toBe(true); expect(check(SOLAR_TASKS, 'home', memory({}, { Planet: 'Mars' }))).toMatch(/That is Mars/); expect(check(SOLAR_TASKS, 'above', memory({ view: 'paths', look: { tilt: 88 } }))).toBe(true); expect(check(SOLAR_TASKS, 'pair', memory({ view: 'sizes' }, { Planet: 'Earth and Uranus' }))).toBe(true);
    expect(check(MAGNET_TASKS, 'nail', memory({ tested: [0] }))).toMatch(/one more/); expect(check(MAGNET_TASKS, 'nail', memory({ tested: [0, 3] }))).toBe(true); expect(check(MAGNET_TASKS, 'push', memory({ view: 'two' }, { 'What happens': 'Repulsion: they push apart' }))).toBe(true); expect(check(MAGNET_TASKS, 'arrive', memory({ view: 'field', compass: { x: 640, y: 250 } }))).toBe(true); expect(check(MAGNET_TASKS, 'arrive', memory({ view: 'field', compass: { x: 340, y: 250 } }))).toMatch(/north pole/);
    expect(check(SHADOW_TASKS, 'none', memory({ kind: 'glass' }, { Object: 'Clear glass' }))).toBe(true); expect(check(SHADOW_TASKS, 'none', memory({ kind: 'card' }, { Object: 'Cardboard' }))).toMatch(/dark shadow/); expect(check(SHADOW_TASKS, 'tall', memory({ kind: 'card' }, {}, { at: '', unit: 'cm', values: { 'Shadow height': 53 } }))).toBe(true);
  });
  it('gives the class its own circuit back, also when a challenge was saved', () => {
    const values = { slots: [0, 4, 2, 7], ...structuredClone(CIRCUIT_TASKS[0].setup!), [DONE]: ['fill'] }, one = newSession(model('circuit')); one.memory.values = values;
    const back = sessionFrom(makeExperiment('b', model('circuit'), 5 as Grade, one)); expect(back.memory.values.mode).toBe('free'); expect(back.memory.values.slots).toEqual([0, 4, 2, 7]); expect(back.memory.values[DONE]).toEqual(['fill']);
    expect(endLevel(values as Record<string, unknown>)).toBe(true); expect(endLevel(values as Record<string, unknown>)).toBe(false);
  });
});
