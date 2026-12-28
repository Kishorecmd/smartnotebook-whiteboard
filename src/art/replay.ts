import type { WhiteboardObject } from '../types';
import { layerOf } from './layers';

export interface ReplayPart { ids: string[]; start: number; length: number }
export interface Replay { parts: ReplayPart[]; length: number }
/** What the renderer shows part-way through: some objects not begun, some part-drawn. */
export interface ReplayView { hidden: Set<string>; partial: Map<string, number> }

const LONGEST = 60_000;

const timeFor = (object: WhiteboardObject): number => {
  if (object.type !== 'stroke') return 450;
  let length = 0;
  for (let i = 1; i < object.points.length; i++) length += Math.hypot(object.points[i].x - object.points[i - 1].x, object.points[i].y - object.points[i - 1].y);
  return Math.min(2600, Math.max(280, length * 1.5));
};

/** The drawing in the order it was made. Printed activity pages and tracing pictures are there from the start. */
export function buildReplay(objects: WhiteboardObject[]): Replay {
  const drawn = objects.filter((object) => object.visible && !object.locked && layerOf(object) && layerOf(object) !== 'reference')
    .sort((a, b) => a.createdAt - b.createdAt);
  const parts: ReplayPart[] = [];
  let at = 0, last = NaN;
  for (const object of drawn) {
    const length = timeFor(object);
    // Mirror copies, and what is left of a rubbed-out line, were drawn together.
    if (object.createdAt === last) {
      const part = parts[parts.length - 1];
      part.ids.push(object.id);
      if (length > part.length) { at += length - part.length; part.length = length; }
      continue;
    }
    parts.push({ ids: [object.id], start: at, length });
    at += length + 140;
    last = object.createdAt;
  }
  const squeeze = Math.min(1, LONGEST / Math.max(1, at));
  return { parts: parts.map((part) => ({ ...part, start: part.start * squeeze, length: part.length * squeeze })), length: at * squeeze };
}

export function replayAt(replay: Replay, time: number): ReplayView {
  const hidden = new Set<string>(), partial = new Map<string, number>();
  for (const { ids, start, length } of replay.parts) {
    const done = (time - start) / length;
    if (done >= 1) continue;
    for (const id of ids) if (done <= 0) hidden.add(id); else partial.set(id, done);
  }
  return { hidden, partial };
}

/** Shares a finished drawing out into stages, in the order it was drawn. */
export function splitIntoSteps(objects: WhiteboardObject[], steps: number): WhiteboardObject[] {
  const { parts } = buildReplay(objects);
  const count = Math.min(steps, parts.length);
  const stepOf = new Map<string, number>();
  parts.forEach(({ ids }, i) => ids.forEach((id) => stepOf.set(id, Math.floor(i * count / parts.length) + 1)));
  return objects.map((object) => stepOf.has(object.id) ? { ...object, artStep: stepOf.get(object.id) } : object);
}
