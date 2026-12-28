import { seeded, shuffle } from '../games/random';
import { ARITHMETIC_TOOLS, PLACE_TOOLS } from './arithmetic';
import { DATA_TOOLS } from './data';
import { FRACTION_TOOLS } from './fractions';
import { GEOMETRY_TOOLS } from './geometry';
import type { Tool } from './kit';
import type { Grade, Question } from './logic';
import { EVERYDAY_TOOLS, MEASURE_TOOLS } from './measure';
import { NUMBER_TOOLS } from './numbers';

export const TOOLS: Tool[] = [...NUMBER_TOOLS, ...ARITHMETIC_TOOLS, ...PLACE_TOOLS, ...FRACTION_TOOLS, ...GEOMETRY_TOOLS, ...MEASURE_TOOLS, ...EVERYDAY_TOOLS, ...DATA_TOOLS];
export const toolsFor = (grade: Grade, category?: string): Tool[] => TOOLS.filter((one) => grade >= one.grades[0] && grade <= one.grades[1] && (!category || one.category === category));

/** A mixed set for the class: every topic is used once before any comes round again. */
export function quizFor(grade: Grade, count: number, seed: number): { tool: Tool; q: Question }[] {
  const rng = seeded(seed), pool = toolsFor(grade), out: { tool: Tool; q: Question }[] = [];
  while (out.length < count) for (const tool of shuffle(pool, rng)) if (out.length < count) {
    let q = tool.make(grade, rng);
    for (let i = 0; i < 6 && out.some((one) => one.tool === tool && one.q.ask === q.ask && one.q.answer === q.answer); i++) q = tool.make(grade, rng);
    out.push({ tool, q });
  }
  return out;
}
