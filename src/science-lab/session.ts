import type { Grade } from '../maths-lab/logic';
import type { Stroke } from './Ink';
import type { Group, Model } from './kit';
import type { Row } from './logic';
import { newMemory, type Memory } from './memory';

export interface Notes { rows: Row[]; words: string[] }
/** Everything the class has done with one model. */
export interface Session { t: number; stage: number; labels: boolean; asks: number; strokes: Stroke[]; notes: Notes; memory: Memory; saved: { id: string; text: string } | null }
export const newSession = (model: Pick<Model, 'puzzle'>): Session => ({ t: 0, stage: 0, labels: !model.puzzle, asks: 0, strokes: [], notes: { rows: [], words: [] }, memory: newMemory(), saved: null });
export const started = (one: Session) => one.t > 0 || one.stage > 0 || one.strokes.length > 0 || one.notes.rows.length > 0 || one.notes.words.length > 0 || one.memory.touched;

/** Kept outside the window, so opening the Maths Lab in its place loses nothing. The Close button empties it. */
export interface Desk { sessions: Record<string, Session>; last: Partial<Record<Group, string>>; model: string | null; grade: Grade | null }
export const newDesk = (): Desk => ({ sessions: {}, last: {}, model: null, grade: null });
export const desk: { now: Desk } = { now: newDesk() };
