import type { Point } from '../types';

/**
 * Line drawings made for these activities, each on a square 100 by 100. A drawing is a list of lines; a line that ends
 * where it began is a closed shape, so colour stays inside it.
 */
export type Line = Point[];

const round = (n: number) => Math.round(n * 100) / 100;
const pt = (x: number, y: number): Point => ({ x: round(x), y: round(y) });
const pairs = (numbers: number[]): Point[] => Array.from({ length: numbers.length / 2 }, (_, i) => pt(numbers[i * 2], numbers[i * 2 + 1]));

const oval = (cx: number, cy: number, rx: number, ry = rx, from = 0, to = 360): Line => {
  const steps = Math.max(8, Math.round(Math.abs(to - from) / 7.5));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (from + (to - from) * i / steps) * Math.PI / 180;
    return pt(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  });
};
/** Straight edges, point to point. */
const path = (...numbers: number[]): Line => pairs(numbers);
const shape = (...numbers: number[]): Line => path(...numbers, numbers[0], numbers[1]);
const box = (x: number, y: number, w: number, h: number) => shape(x, y, x + w, y, x + w, y + h, x, y + h);

function smooth(points: Point[], closed: boolean): Line {
  const at = (i: number) => closed ? points[(i + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, i))];
  const out: Line = [];
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let step = 0; step < 10; step++) {
      const t = step / 10, t2 = t * t, t3 = t2 * t;
      const mix = (k: 'x' | 'y') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
      out.push(pt(mix('x'), mix('y')));
    }
  }
  out.push(closed ? { ...out[0] } : at(points.length - 1));
  return out;
}
/** A soft line through the points, left open or joined up. */
const curve = (...numbers: number[]) => smooth(pairs(numbers), false);
const blob = (...numbers: number[]) => smooth(pairs(numbers), true);

/** The same lines again on the other side of the middle. */
const both = (...lines: Line[]): Line[] => [...lines, ...lines.map((line) => line.map((p) => pt(100 - p.x, p.y)))];

export interface Picture {
  id: string;
  name: string;
  lines: Line[];
  /** The outside edge as one line, for joining dots. */
  edge?: Line;
  /** Both sides match, so half can be left for the class to finish. */
  same?: boolean;
  /** Colour-by-number: the colours, and where each number is written. */
  colours?: [name: string, colour: string][];
  numbers?: [n: number, x: number, y: number][];
}

const wingTop = blob(53, 42, 60, 24, 74, 11, 89, 13, 92, 28, 83, 43, 66, 49, 55, 48);
const wingLow = blob(55, 52, 66, 53, 79, 59, 82, 72, 74, 84, 63, 80, 56, 68);
const petals = Array.from({ length: 6 }, (_, i) => {
  const a = i * 60 - 90, turn = (d: number, r: number) => { const t = (a + d) * Math.PI / 180; return [50 + Math.cos(t) * r, 34 + Math.sin(t) * r]; };
  return blob(...turn(-26, 12), ...turn(-25, 20), ...turn(0, 28), ...turn(25, 20), ...turn(26, 12));
});
const starEdge = shape(...Array.from({ length: 10 }, (_, i) => {
  const a = (i * 36 - 90) * Math.PI / 180, r = i % 2 ? 19 : 46;
  return [50 + Math.cos(a) * r, 53 + Math.sin(a) * r];
}).flat());

export const PICTURES: Picture[] = [
  {
    id: 'butterfly', name: 'Butterfly', same: true,
    lines: [oval(50, 50, 4, 23), oval(50, 22.5, 4.5), ...both(wingTop, wingLow, oval(78, 26, 6), oval(70, 68, 5), curve(52, 18.5, 56, 11, 62, 7))],
    colours: [['Orange', '#fb923c'], ['Pink', '#f472b6'], ['Yellow', '#facc15'], ['Brown', '#a16207']],
    numbers: [[1, 67, 35], [1, 33, 35], [2, 63, 60], [2, 37, 60], [3, 78, 26], [3, 22, 26], [3, 70, 68], [3, 30, 68], [4, 50, 46]],
  },
  {
    id: 'fish', name: 'Fish',
    lines: [blob(12, 50, 24, 33, 44, 26, 62, 34, 72, 47, 72, 53, 62, 66, 44, 74, 24, 67), blob(74, 50, 86, 33, 94, 31, 90, 50, 94, 69, 86, 67),
      curve(32.5, 28.6, 39, 42, 39, 58, 32.5, 71.4), oval(25, 45, 3), curve(17, 57, 21, 60, 26, 59), blob(44, 24, 52, 13, 62, 14, 60, 30, 52, 27), curve(48, 42, 53, 46, 48, 51), curve(58, 42, 63, 46, 58, 51), curve(52, 54, 57, 58, 52, 63)],
    edge: blob(10, 50, 22, 34, 40, 26, 48, 14, 58, 14, 60, 31, 70, 43, 80, 36, 93, 27, 88, 50, 93, 73, 80, 64, 70, 57, 58, 69, 40, 74, 22, 66),
    colours: [['Orange', '#fb923c'], ['Yellow', '#facc15'], ['Blue', '#60a5fa'], ['Red', '#f87171']],
    numbers: [[1, 60, 57], [2, 29, 55], [4, 84, 50], [3, 53, 21]],
  },
  {
    id: 'house', name: 'House', same: true,
    lines: [box(22, 45, 56, 43), shape(14, 45, 50, 14, 86, 45), box(43, 62, 14, 26), box(28, 54, 10, 12), box(62, 54, 10, 12), path(33, 54, 33, 66), path(67, 54, 67, 66), oval(50, 33, 5)],
    edge: shape(22, 45, 14, 45, 50, 14, 86, 45, 78, 45, 78, 88, 22, 88),
    colours: [['Yellow', '#fde047'], ['Red', '#f87171'], ['Brown', '#b45309'], ['Blue', '#7dd3fc']],
    numbers: [[1, 50, 53], [2, 32, 39], [3, 50, 76], [4, 30.5, 60], [4, 35.5, 60], [4, 64.5, 60], [4, 69.5, 60], [4, 50, 33]],
  },
  {
    id: 'flower', name: 'Flower',
    lines: [...petals, oval(50, 34, 9), curve(48.5, 62, 47.5, 78, 48.5, 95), curve(51.5, 62, 50.5, 78, 51.5, 95), blob(52, 84, 62, 70, 80, 68, 72, 82, 58, 87), blob(48, 88, 38, 76, 22, 74, 29, 87, 42, 91)],
    colours: [['Yellow', '#facc15'], ['Pink', '#f472b6'], ['Purple', '#c084fc'], ['Green', '#4ade80']],
    numbers: [[1, 50, 34], ...petals.map((_, i): [number, number, number] => {
      const a = (i * 60 - 90) * Math.PI / 180;
      return [2 + i % 2, 50 + Math.cos(a) * 19, 34 + Math.sin(a) * 19];
    }), [4, 66, 77], [4, 35, 83]],
  },
  {
    id: 'face', name: 'Happy face', same: true,
    lines: [oval(50, 52, 34, 38), ...both(oval(63, 46, 4.5, 6), curve(56, 35, 63, 32, 70, 35), curve(84, 45, 91, 46, 91, 58, 83, 61)), curve(50, 48, 47, 58, 50, 60, 53, 58, 50, 48), curve(34, 69, 42, 77, 50, 79, 58, 77, 66, 69), curve(18, 41, 30, 26, 50, 28, 70, 26, 82, 41)],
  },
  {
    id: 'leaf', name: 'Leaf', same: true,
    lines: [blob(50, 6, 68, 24, 78, 46, 71, 67, 50, 82, 29, 67, 22, 46, 32, 24), path(50, 14, 50, 96), ...both(path(50, 32, 62, 23), path(50, 46, 70, 34), path(50, 60, 71, 50), path(50, 72, 66, 65))],
    edge: blob(50, 6, 68, 24, 78, 46, 71, 67, 53, 82, 53, 95, 47, 95, 47, 82, 29, 67, 22, 46, 32, 24),
  },
  {
    id: 'kite', name: 'Kite', same: true,
    lines: [shape(50, 5, 78, 34, 50, 72, 22, 34), path(50, 5, 50, 72), path(22, 34, 78, 34), curve(50, 72, 55, 79, 46, 86, 50, 96)],
    edge: shape(50, 5, 78, 34, 50, 72, 22, 34),
    colours: [['Red', '#f87171'], ['Yellow', '#facc15'], ['Green', '#4ade80'], ['Blue', '#60a5fa']],
    numbers: [[1, 41, 25], [2, 59, 25], [3, 41, 46], [4, 59, 46]],
  },
  {
    id: 'cat', name: 'Cat', same: true,
    lines: [oval(50, 58, 33, 29), ...both(shape(80, 46.2, 82, 16, 61, 30.7), oval(62, 53, 4.5, 6), path(59, 66, 88, 61), path(59, 69, 89, 71)), shape(46, 62, 54, 62, 50, 67), curve(50, 67, 46, 73, 40, 72), curve(50, 67, 54, 73, 60, 72)],
    edge: path(...[...oval(50, 58, 33, 29, -21, 201), pt(18, 16), pt(39, 30.7), pt(61, 30.7), pt(82, 16), oval(50, 58, 33, 29, -21, 201)[0]].flatMap((p) => [p.x, p.y])),
  },
  {
    id: 'ice-cream', name: 'Ice cream', same: true,
    lines: [shape(29, 47, 71, 47, 50, 95), curve(29, 47, 24, 38, 31, 28, 50, 25, 69, 28, 76, 38, 71, 47), curve(33, 27, 36, 13, 50, 8, 64, 13, 67, 27), oval(50, 5, 3.5), path(38, 47, 57, 79), path(50, 47, 63.5, 65), path(62, 47, 43, 79), path(50, 47, 36.5, 65)],
    edge: blob(50, 95, 40, 72, 30, 49, 24, 39, 32, 27, 37, 13, 50, 7, 63, 13, 68, 27, 76, 39, 70, 49, 60, 72),
  },
  {
    id: 'boat', name: 'Boat',
    lines: [shape(10, 65, 90, 65, 76, 86, 24, 86), path(49, 65, 49, 10), shape(53, 14, 53, 58, 82, 58), shape(45, 22, 45, 58, 22, 58), curve(4, 92, 14, 89, 24, 93, 36, 90, 48, 93, 60, 90, 72, 93, 84, 90, 96, 92)],
    edge: shape(10, 65, 22, 58, 49, 12, 82, 58, 90, 65, 76, 86, 24, 86),
    colours: [['Red', '#f87171'], ['Yellow', '#facc15'], ['Blue', '#60a5fa']],
    numbers: [[1, 50, 76], [2, 62, 48], [3, 38, 49]],
  },
  {
    id: 'star', name: 'Star', same: true,
    lines: [starEdge, ...both(oval(56, 50, 2.2, 3.2)), curve(43, 59, 50, 64, 57, 59)], edge: starEdge,
  },
  {
    id: 'lamp', name: 'Diya', same: true,
    lines: [curve(12, 56, 18, 72, 34, 84, 50, 86, 66, 84, 82, 72, 88, 56), curve(12, 56, 28, 63, 50, 65, 72, 63, 88, 56), blob(50, 14, 59, 34, 60, 47, 50, 55, 40, 47, 41, 34), blob(50, 30, 54, 41, 54, 47, 50, 50, 46, 47, 46, 41), shape(37, 85.5, 63, 85.5, 69, 94, 31, 94), oval(50, 75, 4), ...both(oval(65, 73, 3), oval(76, 67, 2.4))],
    colours: [['Brown', '#c2703d'], ['Orange', '#fb923c'], ['Yellow', '#fde047'], ['Red', '#f87171']],
    numbers: [[1, 42.5, 79.5], [2, 50, 24], [3, 50, 41], [4, 50, 90], [3, 50, 75], [3, 65, 73], [3, 35, 73]],
  },
];

export const picture = (id: string): Picture => PICTURES.find((one) => one.id === id) ?? PICTURES[0];

/** Drawings built up from simple shapes, one stage at a time. */
export interface ShapeDrawing { id: string; name: string; stages: { say: string; lines: Line[] }[] }

export const SHAPE_DRAWINGS: ShapeDrawing[] = [
  { id: 'house', name: 'House', stages: [
    { say: 'Draw a square.', lines: [box(25, 42, 50, 46)] }, { say: 'Add a triangle on top.', lines: [shape(17, 42, 50, 12, 83, 42)] },
    { say: 'Add a rectangle for the door.', lines: [box(43, 63, 14, 25)] }, { say: 'Add two small squares for windows.', lines: [box(30, 51, 10, 10), box(60, 51, 10, 10)] } ] },
  { id: 'cat', name: 'Cat', stages: [
    { say: 'Draw a big circle.', lines: [oval(50, 57, 32)] }, { say: 'Add two triangles for ears.', lines: [shape(22, 41, 22, 12, 42, 26), shape(78, 41, 78, 12, 58, 26)] },
    { say: 'Add two small circles for eyes.', lines: [oval(38, 51, 4), oval(62, 51, 4)] }, { say: 'Add a tiny triangle, a smile and whiskers.', lines: [shape(46, 62, 54, 62, 50, 67), curve(40, 71, 50, 76, 60, 71), path(12, 60, 32, 63), path(12, 69, 32, 67), path(88, 60, 68, 63), path(88, 69, 68, 67)] } ] },
  { id: 'fish', name: 'Fish', stages: [
    { say: 'Draw a long oval.', lines: [oval(42, 50, 32, 21)] }, { say: 'Add a triangle for the tail.', lines: [shape(73, 50, 93, 32, 93, 68)] },
    { say: 'Add small triangles for fins.', lines: [shape(34, 29.5, 52, 30, 46, 15), shape(38, 71, 50, 71, 46, 82)] }, { say: 'Add a circle for the eye, and a mouth.', lines: [oval(24, 45, 3.5), curve(15, 57, 20, 60, 26, 58)] } ] },
  { id: 'car', name: 'Car', stages: [
    { say: 'Draw a long rectangle.', lines: [box(10, 50, 80, 22)] }, { say: 'Add a smaller rectangle on top.', lines: [box(27, 30, 44, 20)] },
    { say: 'Add two circles for wheels.', lines: [oval(28, 74, 10), oval(72, 74, 10)] }, { say: 'Add square windows and a round light.', lines: [box(32, 35, 14, 12), box(52, 35, 14, 12), oval(84, 57, 3)] } ] },
  { id: 'ice-cream', name: 'Ice cream', stages: [
    { say: 'Draw a triangle pointing down.', lines: [shape(30, 46, 70, 46, 50, 94)] }, { say: 'Add half a circle on top.', lines: [oval(50, 46, 24, 24, 180, 360)] },
    { say: 'Add a small circle for the cherry.', lines: [oval(50, 17, 5)] }, { say: 'Add crossing lines on the cone.', lines: [path(38, 46, 57, 77), path(62, 46, 43, 77)] } ] },
  { id: 'rocket', name: 'Rocket', stages: [
    { say: 'Draw a tall rectangle.', lines: [box(37, 34, 26, 44)] }, { say: 'Add a triangle on top.', lines: [shape(37, 34, 50, 8, 63, 34)] },
    { say: 'Add two triangles at the sides.', lines: [shape(37, 58, 37, 78, 21, 84), shape(63, 58, 63, 78, 79, 84)] }, { say: 'Add a circle window and flames.', lines: [oval(50, 48, 7), shape(41, 78, 45, 94, 50, 83, 55, 94, 59, 78)] } ] },
];

/** Beginnings with no right answer: the class decides what they become. */
export const STARTERS: { id: string; name: string; ask: string; lines: Line[] }[] = [
  { id: 'circle', name: 'A circle', ask: 'What could this circle be?', lines: [oval(50, 50, 28)] },
  { id: 'wave', name: 'A wavy line', ask: 'What could this wavy line be?', lines: [curve(4, 55, 16, 42, 28, 55, 40, 68, 52, 55, 64, 42, 76, 55, 88, 68, 96, 55)] },
  { id: 'eyes', name: 'Two eyes', ask: 'Whose eyes are these?', lines: [oval(35, 42, 10), oval(65, 42, 10), oval(37, 44, 4), oval(63, 44, 4)] },
  { id: 'arch', name: 'An arch', ask: 'What could this arch be?', lines: [oval(50, 70, 36, 46, 180, 360)] },
  { id: 'zigzag', name: 'A zigzag', ask: 'What could this zigzag be?', lines: [path(6, 66, 20, 36, 34, 66, 48, 36, 62, 66, 76, 36, 90, 66)] },
  { id: 'triangles', name: 'Two triangles', ask: 'What could these triangles be?', lines: [shape(18, 60, 34, 24, 50, 60), shape(56, 76, 71, 44, 86, 76)] },
  { id: 'spiral', name: 'A spiral', ask: 'What could this spiral be?', lines: [Array.from({ length: 90 }, (_, i) => pt(50 + Math.cos(i / 9) * i * 0.33, 50 + Math.sin(i / 9) * i * 0.33))] },
  { id: 'steps', name: 'Some steps', ask: 'Where do these steps go?', lines: [path(12, 86, 12, 70, 30, 70, 30, 54, 48, 54, 48, 38, 66, 38, 66, 22, 88, 22)] },
];

/** Things to draw against the clock. Every child in Pre-KG to Grade 5 has seen one. */
export const CHALLENGES = ['a smiling sun', 'your favourite fruit', 'a tall tree', 'a fish in the sea', 'your school bag', 'a big umbrella', 'a birthday cake', 'an auto-rickshaw', 'your house', 'a peacock', 'an elephant', 'a flying kite',
  'a cat asleep', 'a bus full of friends', 'a flower garden', 'a coconut tree', 'your best friend', 'a boat on a river', 'a rainbow', 'a robot', 'a butterfly', 'a clock', 'a snail', 'a rocket'];

/** The parts of a line on each side of an upright line through the middle. */
export function splitAtMiddle(line: Line, middle = 50): { left: Line[]; right: Line[] } {
  const sides = { left: [] as Line[], right: [] as Line[] };
  let part: Line = [], side: 'left' | 'right' | null = null;
  const finish = () => { if (side && part.length > 1) sides[side].push(part); };
  line.forEach((point, i) => {
    const here = point.x < middle ? 'left' : point.x > middle ? 'right' : null;
    const before = line[i - 1];
    if (here && side && here !== side) {
      const cut = pt(middle, before.x === point.x ? point.y : before.y + (point.y - before.y) * (middle - before.x) / (point.x - before.x));
      part.push(cut);
      finish();
      part = [cut];
    }
    if (here) side = here;
    part.push(point);
  });
  // A line that runs down the middle itself belongs to the half that is shown.
  if (!side && part.length > 1) sides.left.push(part);
  else finish();
  return sides;
}

/** Dots to join round an edge: one on every corner, the rest spread evenly between. */
export function dotsAlong(edge: Line, wanted: number): Point[] {
  const points = edge.slice(0, -1), n = points.length;
  const turn = (i: number) => {
    const a = points[(i - 1 + n) % n], b = points[i], c = points[(i + 1) % n];
    let d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  };
  let corners = points.map((_, i) => i).filter((i) => turn(i) > 0.6);
  if (!corners.length) corners = [0];
  const gap = (i: number, j: number) => Math.hypot(points[j % n].x - points[i % n].x, points[j % n].y - points[i % n].y);
  let round = 0;
  for (let i = 0; i < n; i++) round += gap(i, i + 1);
  const spacing = round / wanted, dots: Point[] = [];
  corners.forEach((from, k) => {
    const to = k + 1 < corners.length ? corners[k + 1] : corners[0] + n;
    let length = 0;
    for (let i = from; i < to; i++) length += gap(i, i + 1);
    const pieces = Math.max(1, Math.round(length / spacing));
    dots.push(points[from]);
    let walked = 0, next = 1;
    for (let i = from; i < to && next < pieces; i++) {
      const step = gap(i, i + 1);
      while (next < pieces && walked + step >= length * next / pieces) {
        const t = step ? (length * next / pieces - walked) / step : 0, a = points[i % n], b = points[(i + 1) % n];
        dots.push(pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
        next++;
      }
      walked += step;
    }
  });
  // Two corners almost touching would print one number on top of the other.
  const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) >= 5;
  const kept: Point[] = [];
  for (const dot of dots) if (!kept.length || (apart(dot, kept[kept.length - 1]) && apart(dot, kept[0]))) kept.push(dot);
  return kept;
}
