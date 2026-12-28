import { seeded, shuffle } from '../games/random';
import { choose, type Grade } from '../maths-lab/logic';
import { ANIMALS, PLANT_CYCLE } from './animals';
import { BODY } from './body';
import { ENERGY } from './energy';
import { ENVIRONMENT } from './environment';
import { FORCES } from './forces';
import { INSTRUMENTS } from './instruments';
import { investigate } from './investigate';
import type { Ask, Group, Model } from './kit';
import { MATERIALS } from './materials';
import { PLANTS } from './plants';
import { SPACE } from './space';
import { WEATHER } from './weather';

export const MODELS: Model[] = [...PLANTS, PLANT_CYCLE, ...ANIMALS, ...BODY, ...SPACE, ...WEATHER, ...MATERIALS, ...FORCES, ...ENERGY, ...ENVIRONMENT, ...INSTRUMENTS, investigate];
export const modelsFor = (grade: Grade, group?: Group) => MODELS.filter((one) => grade >= one.grades[0] && grade <= one.grades[1] && (!group || one.group === group));
export interface Asked { model: Model; ask: string; answer: string; choices: string[]; why: string }
export const asksFor = (model: Model, grade: Grade): Ask[] => model.quiz.filter((one) => grade >= (one[4] ?? 0));
export const asked = (model: Model, one: Ask, seed: number): Asked => ({ model, ask: one[0], answer: one[1], choices: choose(one[1], one[2], seeded(seed)), why: one[3] });

/** A mixed set for the class: every topic is used once before any comes round again, and no question twice. */
export function quizSet(grade: Grade, count: number, seed: number): Asked[] {
  const rng = seeded(seed), piles = shuffle(modelsFor(grade), rng).map((model) => ({ model, asks: shuffle(asksFor(model, grade), rng) })), out: Asked[] = [];
  for (let turn = 0; out.length < count && piles.some((one) => one.asks.length > turn); turn++) for (const { model, asks } of piles) if (asks[turn] && out.length < count) out.push(asked(model, asks[turn], seed + out.length));
  return out;
}
