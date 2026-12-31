import { GRADES, type Grade } from '../maths-lab/logic';
import type { Model } from './kit';
import type { Reading, Row } from './logic';
import { newMemory } from './memory';
import { MODELS } from './models';
import type { Session } from './session';
import { endLevel } from './tasks';

/** Saved on this device only. There is no place in it for a child's name. */
export interface Experiment {
  v: 1; id: string; model: string; grade: Grade; savedAt: string;
  t: number; stage: number; labels: boolean; strokes: Session['strokes'];
  values: Record<string, unknown>; steps: number;
  settings: Record<string, string>; now: Reading | null; rows: Row[]; words: string[];
}
export type Outcome = { ok: true } | { ok: false; why: string };
const KEY = 'jhw-science-experiment:', MOST = 30, LONGEST = 400_000;
const fail = (why: string): Outcome => ({ ok: false, why });

/** The part of an experiment that changes when the class does something. */
export const workOf = (one: Session, grade: Grade): Omit<Experiment, 'v' | 'id' | 'model' | 'savedAt' | 'now'> => ({ grade, t: one.t, stage: one.stage, labels: one.labels, strokes: one.strokes, values: one.memory.values, steps: one.memory.steps, settings: one.memory.said, rows: one.notes.rows, words: one.notes.words });
export const makeExperiment = (id: string, model: Model, grade: Grade, session: Session, at = new Date()): Experiment => JSON.parse(JSON.stringify({ v: 1, id, model: model.id, savedAt: at.toISOString(), now: session.memory.reading, ...workOf(session, grade) })) as Experiment;
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export function sessionFrom(one: Experiment): Session {
  const session: Session = { t: one.t, stage: one.stage, labels: one.labels, asks: 0, strokes: one.strokes, notes: { rows: one.rows, words: one.words }, memory: { ...newMemory(), values: { ...one.values }, said: { ...one.settings }, steps: one.steps, reading: one.now }, saved: null };
  endLevel(session.memory.values);
  return { ...session, saved: { id: one.id, text: JSON.stringify(workOf(session, one.grade)) } };
}

const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): value is Record<string, string> => plain(value) && Object.values(value).every((one) => typeof one === 'string');
const count = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isReading = (value: unknown): value is Row => plain(value) && typeof value.at === 'string' && typeof value.unit === 'string' && plain(value.values) && Object.values(value.values).every((n) => n === null || (typeof n === 'number' && Number.isFinite(n)))
  && (value.looks === undefined || words(value.looks)) && (value.settings === undefined || words(value.settings)) && (value.note === undefined || typeof value.note === 'string');
const isStroke = (value: unknown) => plain(value) && typeof value.id === 'number' && typeof value.colour === 'string' && typeof value.points === 'string';
export function readExperiment(text: string | null): Experiment | null {
  let one: unknown;
  try { one = JSON.parse(text ?? 'null'); } catch { return null; }
  if (!plain(one) || one.v !== 1 || typeof one.id !== 'string' || typeof one.savedAt !== 'string' || Number.isNaN(Date.parse(one.savedAt))) return null;
  const model = MODELS.find((each) => each.id === one.model);
  if (!model || !count(one.grade) || !GRADES[one.grade] || !count(one.t) || !count(one.stage) || !Number.isInteger(one.stage) || one.stage > model.stages.length || !count(one.steps) || typeof one.labels !== 'boolean') return null;
  if (!plain(one.values) || !words(one.settings) || !(one.now === null || isReading(one.now))) return null;
  if (!Array.isArray(one.strokes) || !one.strokes.every(isStroke) || !Array.isArray(one.rows) || !one.rows.every(isReading) || !Array.isArray(one.words) || !one.words.every((word) => typeof word === 'string')) return null;
  return one as unknown as Experiment;
}

/** Newest first. An experiment that can't be read is counted and left where it is. */
export function listExperiments(): { list: Experiment[]; broken: string[]; why?: string } {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((key): key is string => !!key?.startsWith(KEY)), list: Experiment[] = [], broken: string[] = [];
    for (const key of keys) { const one = readExperiment(localStorage.getItem(key)); if (one && KEY + one.id === key) list.push(one); else broken.push(key.slice(KEY.length)); }
    return { list: list.sort((a, b) => b.savedAt.localeCompare(a.savedAt)), broken };
  } catch { return { list: [], broken: [], why: 'This browser does not let Science Lab keep anything. You can still download a report.' }; }
}
export function saveExperiment(one: Experiment): Outcome {
  const text = JSON.stringify(one), key = KEY + one.id;
  if (text.length > LONGEST) return fail('Not saved: there is too much drawing on the model. Clear some of it and save again.');
  const kept = listExperiments();
  if (kept.why) return fail(`Not saved. ${kept.why}`);
  try {
    if (localStorage.getItem(key) === null && kept.list.length + kept.broken.length >= MOST) return fail(`Not saved: this device already has ${MOST} experiments. Delete one in More, then save again.`);
    localStorage.setItem(key, text);
    return localStorage.getItem(key) === text ? { ok: true } : fail('Not saved. Please try again, or download the report.');
  } catch (error) {
    const full = error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return fail(full ? 'Not saved: this device has no room left. Delete an old experiment in More, or download the report.' : 'Not saved: this browser would not keep it. Download the report instead.');
  }
}
export function deleteExperiment(id: string): Outcome {
  try { localStorage.removeItem(KEY + id); return localStorage.getItem(KEY + id) === null ? { ok: true } : fail('It could not be deleted. Please try again.'); } catch { return fail('It could not be deleted. Please try again.'); }
}
export const whenSaved = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
