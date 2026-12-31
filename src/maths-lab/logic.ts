import type { Point } from '../types';
import { integer, shuffle, type Rng } from '../games/random';

/** 0 Pre-KG, 1 LKG, 2 UKG, then 3 to 7 for Grades 1 to 5. */
export type Grade = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const GRADES = ['Pre-KG', 'LKG', 'UKG', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'];

export interface Question<D = unknown> {
  ask: string;
  /** What to do with the picture, shown under the question. */
  how?: string;
  answer: string;
  /** Tapped instead of typed, when the answer is not a plain number. */
  choices?: string[];
  hint: string;
  /** Shown one at a time. Many tools also move their objects with each step. */
  steps: string[];
  data: D;
}

export const gradeFromName = (name: string | undefined): Grade | null => {
  const text = (name ?? '').toLowerCase();
  if (/pre[- ]?kg|nursery/.test(text)) return 0;
  if (/lkg/.test(text)) return 1;
  if (/ukg/.test(text)) return 2;
  const number = Number(/\d+/.exec(text)?.[0]);
  return number >= 1 ? Math.min(7, number + 2) as Grade : null;
};

export const right = (typed: string, answer: string): boolean => {
  const clean = (text: string) => text.replace(/[\s,₹]/g, '').toLowerCase();
  const a = clean(typed), b = clean(answer);
  return a !== '' && (a === b || (/^-?[\d.]+$/.test(a) && /^-?[\d.]+$/.test(b) && Number(a) === Number(b)));
};

/** The right answer among wrong ones that a child might really give, with no repeats. */
export const choose = (answer: string, wrong: string[], rng: Rng, count = 4): string[] =>
  shuffle([answer, ...shuffle([...new Set(wrong)].filter((one) => one !== answer), rng).slice(0, count - 1)], rng);

/* Numbers, the Indian way */

/** 1234567 is written 12,34,567. */
export const indian = (n: number): string => {
  const [whole, part] = String(Math.abs(n)).split('.');
  const last = whole.slice(-3), rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return (n < 0 ? '−' : '') + (rest ? `${rest},${last}` : last) + (part ? `.${part}` : '');
};

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function inWords(n: number): string {
  if (n < 20) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${SMALL[n % 10]}` : '');
  for (const [size, name] of [[10_000_000, 'crore'], [100_000, 'lakh'], [1000, 'thousand'], [100, 'hundred']] as const) {
    if (n >= size) return `${inWords(Math.floor(n / size))} ${name}${n % size ? `${n % size < 100 ? ' and' : ''} ${inWords(n % size)}` : ''}`;
  }
  return '';
}

export const PLACES = ['Ones', 'Tens', 'Hundreds', 'Thousands', 'Ten thousands', 'Lakhs', 'Ten lakhs', 'Crores'];
/** Ones first: 246 gives [6, 4, 2]. */
export const digitsOf = (n: number, places = 0): number[] => {
  const digits = String(n).split('').map(Number).reverse();
  return Array.from({ length: Math.max(places, digits.length) }, (_, i) => digits[i] ?? 0);
};
export const valueOf = (counts: number[]): number => counts.reduce((sum, count, place) => sum + count * 10 ** place, 0);
/** 246 gives 200, 40 and 6. */
export const expanded = (n: number): number[] => digitsOf(n).map((digit, i) => digit * 10 ** i).reverse().filter(Boolean);

/* Adding and taking away in columns, with regrouping */

export interface ColumnStep {
  say: string;
  /** Blocks in each column after this step, ones first. */
  counts: number[];
  /** Digits written in the answer so far, ones first. */
  written: number[];
  /** Small carried digits (adding) or the changed top digits (taking away), by place. */
  marks: (number | null)[];
}

const one = (place: number) => ['one', 'ten', 'hundred', 'thousand'][place];
const many = (count: number, place: number) => `${count} ${one(place)}${count === 1 ? '' : 's'}`;

export function columnSteps(a: number, b: number, op: '+' | '-'): ColumnStep[] {
  const places = String(op === '+' ? a + b : a).length;
  const top = digitsOf(a, places), low = digitsOf(b, places);
  const steps: ColumnStep[] = [], written: number[] = [];
  const marks: (number | null)[] = Array(places).fill(null);
  const counts = op === '+' ? top.map((digit, i) => digit + low[i]) : [...top];
  const push = (say: string) => steps.push({ say, counts: [...counts], written: [...written], marks: [...marks] });
  for (let place = 0; place < places; place++) {
    if (op === '+') {
      if (counts[place] >= 10) {
        push(`${many(counts[place], place)} altogether. That is enough to make a ${one(place + 1)}.`);
        counts[place] -= 10; counts[place + 1]++; marks[place + 1] = 1;
        written.push(counts[place]);
        push(`Swap ten ${one(place)}s for one ${one(place + 1)}. Write ${counts[place]} and carry 1.`);
      } else { written.push(counts[place]); push(`${many(counts[place], place)}. Write ${counts[place]}.`); }
      continue;
    }
    if (counts[place] < low[place]) {
      let from = place + 1;
      while (!counts[from]) from++;
      const say = `${counts[place]} is less than ${low[place]}, so we need more ${one(place)}s.`;
      for (; from > place; from--) {
        counts[from]--; counts[from - 1] += 10;
        marks[from] = counts[from]; marks[from - 1] = counts[from - 1];
        push(`${say} Break one ${one(from)} into ten ${one(from - 1)}s.`);
      }
    }
    const before = counts[place];
    counts[place] -= low[place]; written.push(counts[place]);
    push(`${before} − ${low[place]} = ${counts[place]}. Write ${counts[place]} in the ${PLACES[place].toLowerCase()}.`);
  }
  return steps;
}

export interface TimesStep {
  say: string;
  /** Each row of working, ones first. */
  rows: number[][];
  carry: { place: number; n: number } | null;
  total: boolean;
}
export function longMultiply(a: number, b: number): TimesStep[] {
  const top = digitsOf(a), low = digitsOf(b), rows: number[][] = [], steps: TimesStep[] = [];
  const push = (say: string, carry: TimesStep['carry'] = null, total = false) => steps.push({ say, carry, total, rows: rows.map((row) => [...row]) });
  low.forEach((by, r) => {
    rows.push(Array(r).fill(0));
    if (r) push(`Now multiply by the ${by} ${PLACES[r].toLowerCase()}. Write ${r === 1 ? '0 in the ones' : 'the zeros'} first.`);
    let carry = 0;
    top.forEach((digit, i) => {
      const plain = digit * by, value = plain + carry, last = i === top.length - 1, sum = `${digit} × ${by} = ${plain}${carry ? `, and ${carry} more is ${value}` : ''}.`;
      if (last || value < 10) { rows[r].push(...(last ? digitsOf(value) : [value])); carry = 0; push(`${sum} Write ${value}.`); }
      else { rows[r].push(value % 10); carry = Math.floor(value / 10); push(`${sum} Write ${value % 10} and carry ${carry}.`, { place: i + 1, n: carry }); }
    });
  });
  if (rows.length > 1) push(`Add the rows: ${rows.map((row) => indian(valueOf(row))).join(' + ')} = ${indian(a * b)}.`, null, true);
  return steps;
}

export interface DivideStep {
  say: string;
  /** Digits written on top, one place for each digit of the number being shared. */
  top: (number | null)[];
  /** Numbers written underneath. `col` is the digit each one ends below. */
  lines: { n: number; col: number; take: boolean }[];
}
export function longDivide(n: number, by: number): DivideStep[] {
  const digits = String(n).split('').map(Number), top: (number | null)[] = digits.map(() => null), lines: DivideStep['lines'] = [], steps: DivideStep[] = [];
  const push = (say: string) => steps.push({ say, top: [...top], lines: [...lines] });
  let left = 0, begun = false, small = '';
  digits.forEach((digit, i) => {
    const now = left * 10 + digit, last = i === digits.length - 1;
    if (!begun && now < by && !last) { small = `${by} is bigger than ${now}, so take the next digit too. `; left = now; return; }
    const times = Math.floor(now / by);
    begun = true; top[i] = times;
    push(`${small}How many ${by}s are in ${now}? ${times}. Write ${times} on top.`);
    small = ''; left = now - times * by;
    lines.push({ n: times * by, col: i, take: true }, last ? { n: left, col: i, take: false } : { n: left * 10 + digits[i + 1], col: i + 1, take: false });
    push(`${times} × ${by} = ${times * by}. ${now} − ${times * by} = ${left}. ${last ? left ? `${left} left over.` : 'Nothing is left over.' : `Bring down the ${digits[i + 1]} to make ${left * 10 + digits[i + 1]}.`}`);
  });
  return steps;
}

/** To the nearest 10, 100 or 1000. Exactly halfway goes up. */
export const roundTo = (n: number, to: number): number => Math.floor(n / to + 0.5) * to;

/** The working for a sum typed on the calculator, one line at a time. */
export function working(a: number, op: string, b: number): string[] {
  const whole = [a, b].every((n) => Number.isInteger(n) && n >= 0 && n < 100_000), show = (n: number) => indian(Number(n.toPrecision(12)));
  if ((op === '+' || (op === '-' && a >= b)) && whole && Math.max(a, b, op === '+' ? a + b : 0) < 10_000) return [...columnSteps(a, b, op).map((one) => one.say), `${show(a)} ${op === '+' ? '+' : '−'} ${show(b)} = ${show(op === '+' ? a + b : a - b)}`];
  if (op === '×' && whole && a && b) {
    const split = b < a || a < 10 ? [a, b] : [b, a], parts = expanded(split[0]);
    if (split[1] < 10 && parts.length > 1) return [`${show(split[0])} = ${parts.map(show).join(' + ')}`, ...parts.map((part) => `${show(part)} × ${split[1]} = ${show(part * split[1])}`), `Add them: ${show(a * b)}`];
    const rows = expanded(split[1]);
    if (rows.length > 1) return [`${show(split[1])} = ${rows.map(show).join(' + ')}`, ...rows.map((part) => `${show(split[0])} × ${show(part)} = ${show(split[0] * part)}`), `Add them: ${show(a * b)}`];
  }
  if (op === '÷' && whole && b) {
    const lines: string[] = [];
    let left = 0;
    for (const digit of String(a)) {
      const now = left * 10 + Number(digit), times = Math.floor(now / b);
      if (times || lines.length) lines.push(`${show(now)} ÷ ${show(b)}: ${times} ${times === 1 ? 'time' : 'times'}, ${show(now - times * b)} left`);
      left = now - times * b;
    }
    return [...lines, left ? `${show(a)} ÷ ${show(b)} = ${show(Math.floor(a / b))} with ${show(left)} left over` : `${show(a)} ÷ ${show(b)} = ${show(a / b)}`];
  }
  return [];
}

/* Fractions */

export const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : Math.abs(a);
export type Fraction = [top: number, bottom: number];
export const simplest = ([n, d]: Fraction): Fraction => { const g = gcd(n, d) || 1; return [n / g, d / g]; };
export const fractionText = (f: Fraction): string => { const [n, d] = f; return d === 1 ? String(n) : `${n}/${d}`; };
export const commonParts = (a: number, b: number): number => a * b / gcd(a, b);

/* Money */

export const CASH = [500, 200, 100, 50, 20, 10, 5, 2, 1];
/** The fewest coins and notes that make the amount. */
export const cashFor = (amount: number): number[] => {
  const out: number[] = [];
  for (const value of CASH) while (amount >= value) { out.push(value); amount -= value; }
  return out;
};

/* Shapes and space */

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export interface TriangleFacts { sides: [number, number, number]; angles: [number, number, number]; perimeter: number; area: number }
/** Sides are opposite A, B and C. The whole-number angles always add up to 180, as children expect. */
export function triangleFacts([a, b, c]: [Point, Point, Point], unit: number): TriangleFacts | null {
  const raw = [apart(b, c), apart(a, c), apart(a, b)].map((side) => side / unit);
  const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2 / unit ** 2;
  if (area < 0.05) return null;
  const exact = raw.map((side, i) => {
    const p = raw[(i + 1) % 3], q = raw[(i + 2) % 3];
    return Math.acos(Math.max(-1, Math.min(1, (p * p + q * q - side * side) / (2 * p * q)))) * 180 / Math.PI;
  });
  const angles = exact.map(Math.floor);
  const order = [0, 1, 2].sort((i, j) => (exact[j] % 1) - (exact[i] % 1));
  for (let i = 0, left = 180 - angles.reduce((sum, n) => sum + n, 0); i < left; i++) angles[order[i % 3]]++;
  const tidy = (n: number) => Math.round(n * 10) / 10;
  return { sides: raw.map(tidy) as [number, number, number], angles: angles as [number, number, number],
    perimeter: tidy(raw.map(tidy).reduce((sum, n) => sum + n, 0)), area: tidy(area) };
}
/** Corners of a triangle with these angles at A and B, sitting on a base of the given length. */
export function triangleWith(angleA: number, angleB: number, base: number, at: Point): [Point, Point, Point] {
  const a = angleA * Math.PI / 180, b = angleB * Math.PI / 180;
  const side = base * Math.sin(b) / Math.sin(a + b);
  return [at, { x: at.x + base, y: at.y }, { x: at.x + Math.cos(a) * side, y: at.y - Math.sin(a) * side }];
}

/** Squares coloured on a grid, as "row,column". */
export function areaAndPerimeter(cells: ReadonlySet<string>): { area: number; perimeter: number } {
  let perimeter = 0;
  for (const cell of cells) {
    const [row, column] = cell.split(',').map(Number);
    for (const [r, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(`${row + r},${column + c}`)) perimeter++;
  }
  return { area: cells.size, perimeter };
}

export type Vec = [number, number, number];
export const turn = ([x, y, z]: Vec, across: number, up: number): Vec => {
  const x1 = x * Math.cos(across) + z * Math.sin(across), z1 = z * Math.cos(across) - x * Math.sin(across);
  return [x1, y * Math.cos(up) - z1 * Math.sin(up), y * Math.sin(up) + z1 * Math.cos(up)];
};

export interface Solid { name: string; points: Vec[]; faces: number[][]; edges: number; corners: number; flat: number; note?: string }
const ring = (sides: number, y: number, r = 1): Vec[] => Array.from({ length: sides }, (_, i) => {
  const a = (i + 0.5) * Math.PI * 2 / sides;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const prism = (name: string, sides: number, h: number, more: Partial<Solid> = {}): Solid => ({
  name, points: [...ring(sides, -h), ...ring(sides, h)],
  faces: [Array.from({ length: sides }, (_, i) => i), Array.from({ length: sides }, (_, i) => sides + i), ...Array.from({ length: sides }, (_, i) => [i, (i + 1) % sides, sides + (i + 1) % sides, sides + i])],
  edges: sides * 3, corners: sides * 2, flat: sides + 2, ...more });
const pyramid = (name: string, sides: number, more: Partial<Solid> = {}): Solid => ({
  name, points: [...ring(sides, -0.8, 1.1), [0, 1.1, 0]],
  faces: [Array.from({ length: sides }, (_, i) => i), ...Array.from({ length: sides }, (_, i) => [i, (i + 1) % sides, sides])],
  edges: sides * 2, corners: sides + 1, flat: sides + 1, ...more });
export const cuboid = (w: number, h: number, d: number, name = 'Cuboid'): Solid => ({
  name, points: [-1, 1].flatMap((y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]): Vec => [x * w / 2, y * h / 2, z * d / 2])),
  faces: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], edges: 12, corners: 8, flat: 6 });
export const SOLIDS: Solid[] = [cuboid(1.7, 1.7, 1.7, 'Cube'), cuboid(2.4, 1.3, 1.5), prism('Triangular prism', 3, 1), pyramid('Square pyramid', 4), pyramid('Triangular pyramid', 3), prism('Hexagonal prism', 6, 0.9),
  prism('Cylinder', 28, 1, { edges: 2, corners: 0, flat: 2, note: 'and 1 curved surface' }), pyramid('Cone', 28, { edges: 1, corners: 1, flat: 1, note: 'and 1 curved surface' })];

/** The six squares of a cube, flat when open is 1 and a closed box when it is 0. Side length 1, base in the middle. */
export function cubeNet(open: number): { name: string; points: Vec[] }[] {
  const fold = (1 - open) * Math.PI / 2;
  const base: Vec[] = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]];
  /** The next square along: starts on edge p–q, going the way `out` points, bent up by `angle`. */
  const flap = (p: Vec, q: Vec, out: Vec, angle: number): Vec[] => {
    const tip = (v: Vec): Vec => [v[0] + out[0] * Math.cos(angle), v[1] + Math.sin(angle), v[2] + out[2] * Math.cos(angle)];
    return [p, q, tip(q), tip(p)];
  };
  const north = flap(base[0], base[1], [0, 0, -1], fold), south = flap(base[2], base[3], [0, 0, 1], fold);
  return [{ name: 'A', points: base }, { name: 'B', points: north }, { name: 'C', points: flap(base[1], base[2], [1, 0, 0], fold) }, { name: 'D', points: south },
    { name: 'E', points: flap(base[3], base[0], [-1, 0, 0], fold) }, { name: 'F', points: flap(north[3], north[2], [0, 0, -1], fold * 2) }];
}

/* Time */

export const clockText = (minutes: number): string => { const m = ((minutes % 720) + 720) % 720; return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')}`; };
export const timeInWords = (minutes: number): string => {
  const m = minutes % 60, hour = SMALL[Math.floor(minutes / 60) % 12 || 12], next = SMALL[(Math.floor(minutes / 60) + 1) % 12 || 12];
  return m === 0 ? `${hour} o’clock` : m === 15 ? `quarter past ${hour}` : m === 30 ? `half past ${hour}` : m === 45 ? `quarter to ${next}` : m < 30 ? `${m} minutes past ${hour}` : `${60 - m} minutes to ${next}`;
};
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A number near the answer, for wrong choices. */
export const near = (n: number, by: number[]): string[] => by.map((step) => n + step).filter((value) => value >= 0).map(String);
export const between = integer;
