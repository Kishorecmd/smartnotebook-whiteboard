import { createPageObject, createShapeObject, createStrokeObject, createTextObject } from '../models';
import type { ArtLayer, Point, WhiteboardObject, WhiteboardPage } from '../types';
import { dotsAlong, picture, PICTURES, SHAPE_DRAWINGS, splitAtMiddle, STARTERS, type Line } from './pictures';

export type ActivityId = 'half' | 'dots' | 'trace' | 'finish' | 'shapes' | 'grid' | 'numbers' | 'gallery' | 'timed' | 'mural';
export type Level = 'easy' | 'hard';

export const PAGE = { width: 1600, height: 900 };

export const ACTIVITIES: { id: ActivityId; name: string; about: string; classes: string; levels?: [string, string] }[] = [
  { id: 'half', name: 'Complete the missing half', about: 'One side is drawn. Draw the other to match.', classes: 'UKG to Grade 5' },
  { id: 'dots', name: 'Connect the dots', about: 'Join the numbers in order to find the picture.', classes: 'LKG to Grade 2', levels: ['Fewer dots', 'More dots'] },
  { id: 'trace', name: 'Trace and colour', about: 'Go over the broken lines, then colour.', classes: 'Pre-KG to Grade 1' },
  { id: 'finish', name: 'Finish the picture', about: 'Turn a simple beginning into anything you like.', classes: 'LKG to Grade 5' },
  { id: 'shapes', name: 'Draw from basic shapes', about: 'Build a picture from circles, squares and triangles.', classes: 'LKG to Grade 3' },
  { id: 'grid', name: 'Copy using a grid', about: 'Copy one square at a time.', classes: 'Grade 2 to Grade 5', levels: ['Big squares', 'Small squares'] },
  { id: 'numbers', name: 'Colour by number', about: 'Each number has its own colour.', classes: 'LKG to Grade 2' },
  { id: 'timed', name: 'Timed drawing challenge', about: 'Draw before the time runs out.', classes: 'Grade 1 to Grade 5' },
  { id: 'mural', name: 'Class mural', about: 'Several children draw at once, side by side.', classes: 'Pre-KG to Grade 5' },
  { id: 'gallery', name: 'Classroom art gallery', about: 'Show the pages of this lesson as framed pictures.', classes: 'Pre-KG to Grade 5' },
];

const INK = '#1e293b', GUIDE = '#94a3b8';
type Place = (point: Point) => Point;
const placed = (x: number, y: number, size: number): Place => (p) => ({ x: x + p.x * size / 100, y: y + p.y * size / 100 });

interface Look { layer?: ArtLayer; color?: string; width?: number; step?: number; note?: string; dashed?: boolean; hidden?: boolean; opacity?: number }

/** Broken lines are drawn softly between points, so long straight edges need points along them to stay straight. */
const closer = (points: Point[]): Point[] => points.flatMap((p, i) => {
  const next = points[i + 1];
  const parts = next ? Math.max(1, Math.ceil(Math.hypot(next.x - p.x, next.y - p.y) / 10)) : 1;
  return Array.from({ length: parts }, (_, k) => ({ x: p.x + ((next?.x ?? p.x) - p.x) * k / parts, y: p.y + ((next?.y ?? p.y) - p.y) * k / parts }));
});

/** Printed lines are locked, so an eraser takes off the children's work and leaves the activity. */
const line = (points: Line, place: Place, { layer = 'outline', color = INK, width = 5, step, note, dashed, hidden, opacity = 1 }: Look = {}): WhiteboardObject => ({
  ...createStrokeObject({ tool: 'pen', points: dashed ? closer(points.map(place)) : points.map(place), color, width, opacity }),
  smooth: false, locked: true, visible: !hidden, artLayer: layer, artStep: step, artNote: note,
  ...(dashed ? { penId: 'dashed', penSettings: { smoothing: 'off' as const, spacing: 13, dashLength: 13, lineCap: 'round' } } : {}),
});

const words = (text: string, x: number, y: number, size: number, { color = INK, step, layer = 'outline', align = 'center' }: { color?: string; step?: number; layer?: ArtLayer; align?: 'left' | 'center' } = {}): WhiteboardObject => {
  const width = Math.max(size, text.length * size * 0.62) + 16, height = size * 1.25 + 16;
  return { ...createTextObject({ text, x: align === 'left' ? x : x - width / 2, y: y - height / 2, width, height, fontSize: size, fontFamily: 'Inter, sans-serif', fontWeight: 'bold', textAlign: align, color }),
    locked: true, artLayer: layer, artStep: step };
};
const title = (text: string) => words(text, PAGE.width / 2, 46, 34, { color: '#365f4c' });
const disc = (x: number, y: number, r: number, color: string, note?: string): WhiteboardObject => ({
  ...createShapeObject({ shapeType: 'circle', x: x - r, y: y - r, width: r * 2, height: r * 2, strokeColor: INK, fillColor: color, strokeWidth: 2 }), locked: true, artLayer: 'outline', artNote: note });

const middle = placed(425, 100, 750);

export const picturesFor = (activity: ActivityId): { id: string; name: string; lines: Line[] }[] => {
  if (activity === 'half') return PICTURES.filter((one) => one.same);
  if (activity === 'dots') return PICTURES.filter((one) => one.edge);
  if (activity === 'numbers') return PICTURES.filter((one) => one.numbers);
  if (activity === 'finish') return STARTERS;
  if (activity === 'shapes') return SHAPE_DRAWINGS.map(({ id, name, stages }) => ({ id, name, lines: stages.flatMap((stage) => stage.lines) }));
  return activity === 'trace' || activity === 'grid' ? PICTURES : [];
};

function missingHalf(id: string): WhiteboardObject[] {
  const halves = picture(id).lines.map((one) => splitAtMiddle(one));
  return [title(`Draw the other half of the ${picture(id).name.toLowerCase()}`),
    line([{ x: 50, y: -2 }, { x: 50, y: 102 }], middle, { layer: 'reference', color: GUIDE, width: 3, dashed: true }),
    ...halves.flatMap(({ left }) => left.map((one) => line(one, middle))),
    ...halves.flatMap(({ right }) => right.map((one) => line(one, middle, { hidden: true, note: 'answer', color: '#0f766e' })))];
}

function joinDots(id: string, level: Level): WhiteboardObject[] {
  const { edge, lines, name } = picture(id);
  const dots = dotsAlong(edge!, level === 'easy' ? 12 : 26);
  const centre = { x: dots.reduce((sum, p) => sum + p.x, 0) / dots.length, y: dots.reduce((sum, p) => sum + p.y, 0) / dots.length };
  return [title('Join the dots in order. What can you see?'),
    ...lines.map((one) => line(one, middle, { hidden: true, note: 'answer', color: '#0f766e' })),
    ...dots.flatMap((dot, i) => {
      const away = Math.hypot(dot.x - centre.x, dot.y - centre.y) || 1;
      const at = middle(dot), label = middle({ x: dot.x + (dot.x - centre.x) / away * 4, y: dot.y + (dot.y - centre.y) / away * 4 });
      return [disc(at.x, at.y, i ? 6 : 9, i ? INK : '#dc2626'), words(String(i + 1), label.x, label.y, 26, { color: i ? INK : '#dc2626' })];
    }), { ...words(name, 1400, 840, 30, { color: '#0f766e' }), visible: false, artNote: 'answer' }];
}

const trace = (id: string): WhiteboardObject[] => [title(`Trace the ${picture(id).name.toLowerCase()}, then colour it`),
  ...picture(id).lines.map((one) => line(one, middle, { layer: 'reference', color: GUIDE, width: 6, dashed: true }))];

function finish(id: string): WhiteboardObject[] {
  const starter = STARTERS.find((one) => one.id === id) ?? STARTERS[0];
  return [title(starter.ask), ...starter.lines.map((one) => line(one, placed(500, 180, 600), { width: 6 }))];
}

function fromShapes(id: string): WhiteboardObject[] {
  const drawing = SHAPE_DRAWINGS.find((one) => one.id === id) ?? SHAPE_DRAWINGS[0];
  const left = placed(130, 95, 560);
  return [title(`Draw ${/^[aeiou]/i.test(drawing.name) ? 'an' : 'a'} ${drawing.name.toLowerCase()} from shapes`),
    line([{ x: 0, y: 0 }, { x: 0, y: 100 }], placed(800, 120, 740), { layer: 'reference', color: '#cbd5e1', width: 3 }),
    words('Your drawing', 1200, 120, 26, { color: GUIDE, layer: 'reference' }),
    ...drawing.stages.flatMap(({ say, lines }, i) => [words(`${i + 1}. ${say}`, 60, 690 + i * 48, 28, { step: i + 1, align: 'left' }), ...lines.map((one) => line(one, left, { step: i + 1 }))])];
}

function copyGrid(id: string, level: Level): WhiteboardObject[] {
  const cells = level === 'easy' ? 4 : 8, size = 660, top = 160;
  const board = (x: number) => {
    const at = placed(x, top, size);
    return Array.from({ length: cells + 1 }, (_, i) => i / cells * 100).flatMap((n) => [
      line([{ x: n, y: 0 }, { x: n, y: 100 }], at, { layer: 'reference', color: GUIDE, width: 2 }), line([{ x: 0, y: n }, { x: 100, y: n }], at, { layer: 'reference', color: GUIDE, width: 2 }),
    ]).concat(Array.from({ length: cells }, (_, i) => (i + 0.5) / cells * size).flatMap((n, i) => [
      words(String.fromCharCode(65 + i), x + n, top - 24, 24, { color: '#64748b', layer: 'reference' }), words(String(i + 1), x - 26, top + n, 24, { color: '#64748b', layer: 'reference' }),
    ]));
  };
  return [title(`Copy the ${picture(id).name.toLowerCase()}, one square at a time`), ...board(80), ...board(860), ...picture(id).lines.map((one) => line(one, placed(80, top, size), { width: 4 }))];
}

function byNumber(id: string): WhiteboardObject[] {
  const { name, lines, colours = [], numbers = [] } = picture(id);
  return [title(`Colour the ${name.toLowerCase()} by number`), ...lines.map((one) => line(one, middle)),
    ...numbers.map(([n, x, y]) => { const at = middle({ x, y }); return words(String(n), at.x, at.y, 26, { color: '#475569' }); }),
    ...colours.flatMap(([colourName, colour], i) => [disc(110, 170 + i * 100, 36, colour, `key:${i + 1}`), words(`${i + 1}  ${colourName}`, 165, 170 + i * 100, 32, { align: 'left' })])];
}

export const MURALS: { id: string; name: string; ask: string; lines: Line[] }[] = [
  { id: 'sea', name: 'Under the sea', ask: 'Fill our sea with fish, plants and treasure', lines: [Array.from({ length: 81 }, (_, i) => ({ x: 10 + i * 19.75, y: 150 + Math.sin(i / 1.6) * 14 })), Array.from({ length: 81 }, (_, i) => ({ x: 10 + i * 19.75, y: 810 + Math.sin(i / 6) * 22 }))] },
  { id: 'village', name: 'Our village', ask: 'Draw homes, trees, people and animals', lines: [Array.from({ length: 81 }, (_, i) => ({ x: 10 + i * 19.75, y: 610 + Math.sin(i / 9) * 45 }))] },
  { id: 'garden', name: 'Our garden', ask: 'Draw flowers, butterflies and birds', lines: [Array.from({ length: 81 }, (_, i) => ({ x: 10 + i * 19.75, y: 720 + Math.sin(i / 4) * 10 }))] },
  { id: 'sky', name: 'Up in the sky', ask: 'Draw kites, clouds, birds and rockets', lines: [] },
];
/** Strong colours that read well across a room, one for each child. */
const TEAM = ['#dc2626', '#2563eb', '#16a34a', '#ea580c', '#9333ea', '#db2777'];
export const zoneColours = (children: number, swap = 0): string[] => Array.from({ length: children }, (_, i) => TEAM[(i + swap) % TEAM.length]);

function mural(id: string, children: number): WhiteboardObject[] {
  const theme = MURALS.find((one) => one.id === id) ?? MURALS[0];
  const asIs: Place = (p) => p;
  return [title(theme.ask), ...theme.lines.map((one) => line(one, asIs, { layer: 'reference', color: '#7dd3fc', width: 5 })),
    ...Array.from({ length: children - 1 }, (_, i) => PAGE.width / children * (i + 1)).map((x) =>
      line([{ x, y: 100 }, { x, y: 890 }], asIs, { layer: 'reference', color: '#cbd5e1', width: 3, dashed: true, note: 'divider' }))];
}

export function buildActivity(activity: ActivityId, choice: string, { level = 'easy', children = 3 }: { level?: Level; children?: number } = {}): WhiteboardPage {
  const objects = activity === 'half' ? missingHalf(choice) : activity === 'dots' ? joinDots(choice, level) : activity === 'trace' ? trace(choice)
    : activity === 'finish' ? finish(choice) : activity === 'shapes' ? fromShapes(choice) : activity === 'grid' ? copyGrid(choice, level)
    : activity === 'numbers' ? byNumber(choice) : activity === 'mural' ? mural(choice, children) : activity === 'timed' ? [title(`Draw ${choice}`)] : [];
  const name = ACTIVITIES.find((one) => one.id === activity)!.name;
  if (objects[0]) objects[0].artNote = `activity:${activity}`;
  // Guides go at the bottom, so everything drawn on the page lands above them.
  const order = [...objects.filter((o) => o.artLayer === 'reference'), ...objects.filter((o) => o.artLayer !== 'reference')];
  return { ...createPageObject({ title: name, objects: order.map((object, i) => ({ ...object, zIndex: i + 1 })) }), ...PAGE };
}

/** Which activity a page came from, still known after it is saved, copied or opened again. */
export const activityOf = (objects: WhiteboardObject[]): ActivityId | null => {
  const note = objects.find((object) => object.artNote?.startsWith('activity:'))?.artNote;
  return ACTIVITIES.find((one) => note === `activity:${one.id}`)?.id ?? null;
};
