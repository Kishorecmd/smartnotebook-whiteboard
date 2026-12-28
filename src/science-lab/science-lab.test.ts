import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Grade } from '../maths-lab/logic';
import { TESTS } from './investigate';
import { along, average, clockHour, daylight, direction, fallTime, graphTop, growDay, moonLit, moonPhase, parallelCircuit, partOfDay, PLANETS, rollDistance, SEED, seriesCircuit, shadowOn, SURFACES, waterState, type Light, type Water } from './logic';
import { asksFor, MODELS, modelsFor, quizSet } from './models';

const grown = (days: number, water: Water, light: Light) => { let plant = SEED; for (let i = 0; i < days; i++) plant = growDay(plant, water, light); return plant; };
describe('science behind the models', () => {
  it('grows a plant as a real one grows', () => {
    expect(grown(10, 0, 2).sprouted).toBeNull(); // No water, no germination
    expect(grown(4, 1, 0).sprouted).toBe(3); // A seed sprouts in the dark
    expect(grown(7, 1, 0).height).toBeGreaterThan(grown(7, 1, 2).height); // Tall and thin at first
    expect(grown(20, 1, 0).health).toBe(0); expect(grown(30, 1, 2).health).toBe(100); expect(grown(20, 1, 2).height).toBeGreaterThan(grown(20, 1, 1).height);
  });
  it('knows the sky', () => {
    expect(PLANETS.map((one) => one.name)).toEqual(['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']); expect(PLANETS.every((one, i) => !i || one.days > PLANETS[i - 1].days)).toBe(true);
    expect([0, 7.4, 14.75, 22.1].map(moonPhase)).toEqual(['New moon', 'First quarter', 'Full moon', 'Last quarter']);
    expect(moonLit(3, 10)).toMatch(/^M0 -10 A10 10 0 0 1 0 10 A[\d.]+ 10 0 0 0 0 -10 Z$/); expect(moonLit(26, 10)).toMatch(/0 0 0 0 10 A[\d.]+ 10 0 0 1 0 -10 Z$/);
    expect(daylight(5, 28.6)).toBeGreaterThan(13.5); expect(daylight(11, 28.6)).toBeLessThan(10.5); expect(daylight(2, 28.6)).toBeCloseTo(12, 0); expect(daylight(5, -30)).toBeLessThan(11);
    expect([0, 6, 12, 18, 22].map(partOfDay)).toEqual(['Night', 'Sunrise', 'Day', 'Sunset', 'Night']); expect([0, 9, 12, 15].map(clockHour)).toEqual(['12 am', '9 am', '12 pm', '3 pm']);
  });
  it('changes the state of water at 0 and 100 degrees', () => expect([-5, 0, 20, 100, 110].map(waterState)).toEqual(['solid', 'melting', 'liquid', 'boiling', 'gas']));
  it('rolls, falls and casts shadows correctly', () => {
    const far = SURFACES.map((one) => rollDistance(30, one.grip)); expect([...far].sort((a, b) => b - a)).toEqual(far); expect(far[0]).toBeLessThanOrEqual(250);
    expect(fallTime(2, 9.8)).toBe(0.64); expect(fallTime(2, 1.62)).toBe(1.57);
    const size = (x: number) => { const s = shadowOn(900, { x: 100, y: 200 }, { x, top: 150, bottom: 250 }); return s.bottom - s.top; }; expect(size(500)).toBe(200); expect(size(300)).toBeGreaterThan(size(600));
    expect(shadowOn(900, { x: 100, y: 100 }, { x: 500, top: 150, bottom: 250 }).top).toBeGreaterThan(150);
  });
  it('lights bulbs only when the path is complete', () => {
    expect(seriesCircuit(['battery', 'bulb', null, 'wire'], true).why).toBe('gap'); expect(seriesCircuit(['wire', 'bulb', 'wire', 'wire'], true).why).toBe('battery'); expect(seriesCircuit(['battery', 'bulb', 'switch', 'wire'], false).why).toBe('open'); expect(seriesCircuit(['battery', 'wire', 'wire', 'wire'], true).why).toBe('short');
    expect(seriesCircuit(['battery', 'bulb', 'bulb', 'wire'], true).power).toBe(0.5); expect(seriesCircuit(['battery', 'battery', 'bulb', 'wire'], true).power).toBe(2);
    expect(parallelCircuit(['battery', 'switch'], ['bulb', 'bulb'], true).power).toEqual([1, 1]); expect(parallelCircuit(['battery', 'wire'], ['bulb', null], true).power).toEqual([1, 0]); expect(parallelCircuit(['battery', 'switch'], ['bulb', 'bulb'], false).why).toBe('open'); expect(parallelCircuit(['battery', 'wire'], ['wire', 'bulb'], true).why).toBe('short');
  });
  it('reads directions, averages and graph scales', () => {
    expect([0, 90, 225, 359].map(direction)).toEqual(['north', 'east', 'south-west', 'north']); expect(average([4, null, 6])).toBe(5); expect(average([null])).toBeNull();
    for (const n of [0, 0.3, 3, 7, 12, 99, 101, 784]) { expect(graphTop(n)).toBeGreaterThanOrEqual(n); } expect(graphTop(99)).toBe(200); expect(graphTop(7)).toBe(8);
    expect(along([[0, 0], [10, 0], [10, 10]], 0.75)).toEqual({ x: 10, y: 5 });
  });
});

describe('models', () => {
  it('has its own name for every model and something in most groups for every class', () => {
    expect(new Set(MODELS.map((one) => one.id)).size).toBe(MODELS.length);
    for (let grade = 0; grade < 8; grade++) expect(new Set(modelsFor(grade as Grade).map((one) => one.group)).size).toBeGreaterThanOrEqual(grade ? 6 : 3);
  });
  it('asks clear questions with one right answer', () => {
    for (const model of MODELS) {
      expect(asksFor(model, model.grades[0]).length, model.id).toBeGreaterThan(0);
      for (const [ask, answer, wrong, why] of model.quiz) { expect(wrong, ask).not.toContain(answer); expect(new Set(wrong).size).toBe(wrong.length); expect(wrong.length).toBeGreaterThan(0); expect(why).toMatch(/[.!]$/); }
    }
  });
  it('makes a mixed quiz without repeats', () => { for (let grade = 0; grade < 8; grade++) { const set = quizSet(grade as Grade, 10, 5); expect(set.length).toBe(10); expect(new Set(set.map((one) => one.ask)).size).toBe(10); expect(set.every((one) => one.choices.includes(one.answer))).toBe(true); } });
  it('plans fair tests', () => { for (const one of TESTS) { expect(one.steps).toHaveLength(3); expect(one.options.length).toBeGreaterThan(1); expect(one.options.length).toBeLessThan(4); expect(one.safe).toMatch(/\.$/); } });
  for (const model of MODELS) it(`draws ${model.id} for each of its classes`, () => {
    for (let grade = model.grades[0]; grade <= model.grades[1]; grade++) for (const t of [0, 3.7]) {
      const html = renderToStaticMarkup(createElement(model.View, { t, stage: 0, labels: true, grade: grade as Grade, pace: 1, read: () => {} }));
      expect(html).toContain('<svg'); expect(html).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
