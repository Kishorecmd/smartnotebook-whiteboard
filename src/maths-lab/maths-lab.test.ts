import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { seeded } from '../games/random';
import { areaAndPerimeter, cashFor, clockText, columnSteps, cubeNet, expanded, GRADES, gradeFromName, indian, inWords, longDivide, longMultiply, right, roundTo, simplest, SOLIDS, timeInWords, triangleFacts, triangleWith, valueOf, working, type Grade } from './logic';
import { quizFor, TOOLS, toolsFor } from './tools';
import { art, ART, withPictures } from './pictures';

describe('maths rules', () => {
  it('writes and says numbers the Indian way', () => {
    expect(indian(1234567)).toBe('12,34,567'); expect(indian(12345678)).toBe('1,23,45,678'); expect(indian(999)).toBe('999'); expect(indian(-1500.5)).toBe('−1,500.5');
    expect(inWords(105)).toBe('one hundred and five'); expect(inWords(1234567)).toBe('twelve lakh thirty-four thousand five hundred and sixty-seven'); expect(inWords(20000000)).toBe('two crore');
    expect(expanded(4062)).toEqual([4000, 60, 2]);
  });
  it('regroups correctly for every sum it can show', () => {
    const rng = seeded(4);
    for (let i = 0; i < 600; i++) {
      const top = 10 ** (1 + i % 4), a = Math.floor(rng() * top) + 1, b = Math.floor(rng() * a);
      for (const op of ['+', '-'] as const) {
        if (op === '+' && a + b > 9999) continue;
        const steps = columnSteps(a, b, op), last = steps[steps.length - 1], total = op === '+' ? a + b : a - b;
        expect(valueOf(last.written)).toBe(total); expect(valueOf(last.counts)).toBe(total); expect(last.counts.every((n) => n >= 0 && n < 10)).toBe(true);
        if (op === '+') expect(steps.every((one) => valueOf(one.counts) === total)).toBe(true); // Swapping never changes the amount
      }
    }
    expect(columnSteps(300, 7, '-')[0].counts).toEqual([0, 10, 2]);
  });
  it('gives change with the fewest coins and notes', () => { expect(cashFor(87)).toEqual([50, 20, 10, 5, 2]); expect(cashFor(0)).toEqual([]); });
  it('measures triangles, and their angles always total 180', () => {
    expect(triangleFacts([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 0, y: 40 }], 10)).toEqual({ sides: [5, 4, 3], angles: [90, 53, 37], perimeter: 12, area: 6 });
    const rng = seeded(9), p = () => ({ x: rng() * 600, y: rng() * 400 });
    for (let i = 0; i < 300; i++) { const facts = triangleFacts([p(), p(), p()], 40); if (facts) expect(facts.angles.reduce((s, n) => s + n, 0)).toBe(180); }
    expect(triangleFacts([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }], 10)).toBeNull();
    expect(triangleFacts(triangleWith(50, 60, 400, { x: 90, y: 440 }), 40)?.angles).toEqual([50, 60, 70]);
  });
  it('finds area and perimeter, holes included', () => {
    expect(areaAndPerimeter(new Set(['0,0', '0,1', '1,0', '1,1']))).toEqual({ area: 4, perimeter: 8 });
    expect(areaAndPerimeter(new Set(['0,0', '0,1', '0,2', '1,0', '1,2', '2,0', '2,1', '2,2']))).toEqual({ area: 8, perimeter: 16 });
  });
  it('folds the net into a closed cube with opposite faces apart', () => {
    const spots = new Set(cubeNet(0).flatMap(({ points }) => points.map((p) => p.map((n) => (Math.round(n * 1000) / 1000 + 0).toFixed(1)).join())));
    expect(spots.size).toBe(8);
    const middle = Object.fromEntries(cubeNet(0).map(({ name, points }) => [name, [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / 4)]));
    for (const [a, b] of ['AF', 'BD', 'CE']) expect(Math.hypot(...middle[a].map((n, k) => n - middle[b][k]))).toBeCloseTo(1);
    expect(cubeNet(1).every(({ points }) => points.every((p) => Math.abs(p[1]) < 1e-9))).toBe(true);
  });
  it('counts faces, edges and corners that agree with each other', () => {
    for (const solid of SOLIDS.slice(0, 6)) { expect(solid.flat + solid.corners - solid.edges).toBe(2); expect(solid.points).toHaveLength(solid.corners); expect(solid.faces).toHaveLength(solid.flat); }
  });
  it('tells the time', () => { expect(clockText(725)).toBe('12:05'); expect(timeInWords(165)).toBe('quarter to three'); expect(timeInWords(700)).toBe('20 minutes to twelve'); });
  it('knows the class and the answer however they are written', () => {
    expect(['Pre-KG', 'L.K.G'.replace(/\./g, ''), 'UKG', 'Grade 1', 'Grade 5', 'Grade 9'].map(gradeFromName)).toEqual([0, 1, 2, 3, 7, 7]); expect(gradeFromName(undefined)).toBeNull();
    expect(right('1,250', '1250')).toBe(true); expect(right('0.50', '0.5')).toBe(true); expect(right('', '0')).toBe(false); expect(right('1/2', '2/4')).toBe(false); expect(simplest([6, 8])).toEqual([3, 4]);
  });
  it('shows calculator working that ends in the right answer', () => {
    expect(working(58, '+', 27).at(-1)).toBe('58 + 27 = 85'); expect(working(34, '×', 6)).toEqual(['34 = 30 + 4', '30 × 6 = 180', '4 × 6 = 24', 'Add them: 204']); expect(working(23, '×', 45).at(-1)).toBe('Add them: 1,035');
    expect(working(98, '÷', 4)).toEqual(['9 ÷ 4: 2 times, 1 left', '18 ÷ 4: 4 times, 2 left', '98 ÷ 4 = 24 with 2 left over']); expect(working(3, '÷', 0)).toEqual([]); expect(working(0.5, '+', 1)).toEqual([]);
  });
});

describe('written methods', () => {
  it('multiplies row by row to the right total', () => {
    const rng = seeded(3);
    for (let i = 0; i < 400; i++) {
      const a = 12 + Math.floor(rng() * 980), b = 2 + Math.floor(rng() * 97), steps = longMultiply(a, b), last = steps[steps.length - 1];
      expect(last.rows.reduce((sum, row) => sum + valueOf(row), 0)).toBe(a * b); expect(last.total).toBe(b > 9);
    }
    expect(longMultiply(47, 6).map((one) => one.say)).toEqual(['7 × 6 = 42. Write 2 and carry 4.', '4 × 6 = 24, and 4 more is 28. Write 28.']);
  });
  it('divides to the right answer and remainder, with every line in its place', () => {
    const rng = seeded(8);
    for (let i = 0; i < 400; i++) {
      const n = 10 + Math.floor(rng() * 9900), by = 2 + Math.floor(rng() * 24), last = longDivide(n, by).slice(-1)[0];
      expect(Number(last.top.map((digit) => digit ?? '').join(''))).toBe(Math.floor(n / by)); expect(last.lines[last.lines.length - 1].n).toBe(n % by);
      expect(last.lines.every((line) => String(line.n).length <= line.col + 1)).toBe(true);
    }
    expect(longDivide(306, 3).slice(-1)[0].top).toEqual([1, 0, 2]);
  });
  it('rounds halves up', () => { expect([14, 15, 16, 99].map((n) => roundTo(n, 10))).toEqual([10, 20, 20, 100]); expect(roundTo(2500, 1000)).toBe(3000); });
});

it('never puts part of a thing in a story or an ordering card', () => {
  for (const id of ['stories', 'order', 'rounding', 'longtimes', 'longdivide', 'tables']) {
    const tool = TOOLS.find((one) => one.id === id)!, rng = seeded(21);
    for (let grade = tool.grades[0]; grade <= tool.grades[1]; grade++) for (let i = 0; i < 300; i++) { const q = tool.make(grade as Grade, rng); expect(`${q.ask} ${q.answer} ${q.steps.join(' ')}`).not.toMatch(/\d\.\d/); }
  }
});

describe('activities', () => {
  it('has something in every class, and every category by Grade 5', () => {
    GRADES.forEach((_, grade) => expect(toolsFor(grade as Grade).length).toBeGreaterThan(4));
    expect(new Set(toolsFor(7).map((one) => one.category)).size).toBe(8); expect(new Set(TOOLS.map((one) => one.id)).size).toBe(TOOLS.length);
  });
  for (const tool of TOOLS) it(`${tool.name}: every question is sound and can be drawn`, () => {
    const faults: string[] = [];
    for (let grade = tool.grades[0]; grade <= tool.grades[1]; grade++) for (let seed = 1; seed <= 150; seed++) {
      const q = tool.make(grade, seeded(seed * 7919 + grade)), need = (good: boolean, what: string) => { if (!good) faults.push(`${GRADES[grade]}, ${what}: ${q.ask} = ${q.answer} ${q.choices ?? ''}`); };
      need(!/undefined|NaN/.test(JSON.stringify([q.ask, q.answer, q.hint, q.steps, q.choices ?? []])) && !!q.ask && !!q.answer && !!q.hint && q.steps.length > 0 && q.steps.every(Boolean), 'missing words');
      if (q.choices) need(q.choices.filter((one) => right(one, q.answer)).length === 1 && new Set(q.choices).size === q.choices.length && q.choices.length > 1, 'choices');
      // Younger classes have no minus or decimal key, so they must never need one.
      else need((grade < 5 ? /^\d+$/ : /^-?\d+(\.\d+)?$/).test(q.answer), 'typed answer');
      if (seed <= 4) for (const [step, shown] of [[0, false], [q.steps.length, true]] as const) { const html = renderToStaticMarkup(createElement(tool.View, { q, step, shown, grade: grade as Grade })); need(html.includes('<svg') && !/NaN|undefined|Infinity/.test(html), 'drawing'); }
    }
    expect(faults.slice(0, 5)).toEqual([]);
  });
  it('makes a mixed quiz without repeats', () => {
    for (let grade = 0; grade < 8; grade++) { const quiz = quizFor(grade as Grade, 10, 5); expect(quiz).toHaveLength(10); expect(quiz.every(({ tool }) => toolsFor(grade as Grade).includes(tool))).toBe(true); }
    expect(new Set(quizFor(7, 10, 5).map(({ tool }) => tool.id)).size).toBe(10);
  });
});

describe('pictures', () => {
  it('has a drawing for every symbol', () => { for (const [symbol, name] of Object.entries(ART)) expect(art(name), `${symbol} ${name}`).toBeTruthy(); });
  it('has the basket, leaves and tool drawings', () => { for (const name of ['basket', 'leaf', 'monstera', 'tool-pen', 'tool-calculator', 'tool-blocks', 'tool-fraction', 'tool-geometry', 'tool-money', 'tool-graph']) expect(art(name), name).toBeTruthy(); });
  it('puts drawings into words and keeps the words', () => { const html = renderToStaticMarkup(createElement('p', null, withPictures('Next is 🍎 or ☀️.'))); expect(html).toContain('Next is '); expect(html.match(/<img/g)).toHaveLength(2); expect(html).toContain('alt="apple"'); expect(html).not.toMatch(/\uFE0F|🍎/u); });
});
