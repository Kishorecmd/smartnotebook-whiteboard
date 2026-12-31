/** The science behind the models, kept apart from the drawings so it can be tested. */

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const tau = Math.PI * 2;

/* Plants */
export type Water = 0 | 1 | 2;
export type Light = 0 | 1 | 2;
/** `green` is how green the leaves are and `stem` how strong the stem is, both out of 100. */
export interface Plant { day: number; height: number; health: number; green: number; stem: number; sprouted: number | null }
export const SEED: Plant = { day: 0, height: 0, health: 100, green: 100, stem: 100, sprouted: null };
// What a leaf and a stem come to in the dark, in shade and in the sun.
const LEAF_IN = [10, 75, 100], STEM_IN = [15, 70, 100];
const toward = (now: number, to: number, by: number) => now < to ? Math.min(to, now + by) : Math.max(to, now - by);
/** One day for a bean plant. A seed sprouts with water even in the dark, but cannot live on without light. */
export function growDay(plant: Plant, water: Water, light: Light): Plant {
  const day = plant.day + 1;
  if (plant.sprouted === null) return water && day >= 3 ? { day, height: 1, health: 100, green: [25, 75, 100][light], stem: [30, 70, 90][light], sprouted: day } : { ...plant, day };
  if (plant.health <= 0) return { ...plant, day };
  const age = day - plant.sprouted;
  // In the dark a seedling lives on the food stored in its seed, so it gets weaker from the first day even while it grows taller.
  const health = clamp(plant.health + (water === 0 ? -14 : light === 0 ? age > 6 ? -14 : -10 : water === 2 ? -6 : 5), 0, 100);
  // It stretches fast, thin and pale as it searches for light.
  const speed = health < 35 || water === 0 ? 0 : (light === 0 ? age <= 6 ? 1.8 : 0 : light === 1 ? 0.7 : 1.2) * (water === 2 ? 0.5 : 1);
  return { day, sprouted: plant.sprouted, health, green: toward(plant.green, water === 2 ? Math.min(40, LEAF_IN[light]) : LEAF_IN[light], 20), stem: toward(plant.stem, STEM_IN[light], 10), height: Math.min(30, Math.round((plant.height + speed) * 10) / 10) };
}
export const leafWord = (plant: Plant) => plant.health < 25 ? 'Brown' : plant.green < 45 ? 'Pale yellow' : plant.green < 90 ? 'Light green' : 'Green';
export const stemWord = (plant: Plant) => plant.health < 45 ? 'Drooping' : plant.stem < 45 ? 'Thin, weak' : plant.stem < 80 ? 'A little thin' : 'Strong';
export const healthWord = (plant: Plant) => plant.health <= 0 ? 'Dead' : plant.health < 65 ? 'Weak' : plant.health < 85 || plant.stem < 45 ? 'A little weak' : 'Healthy';
/** What to write down beside the height, because height alone does not show health. */
export const plantLooks = (plant: Plant) => plant.sprouted === null ? 'Not sprouted yet' : `Leaves: ${leafWord(plant).toLowerCase()}. Stem: ${stemWord(plant).toLowerCase()}. Health: ${healthWord(plant).toLowerCase()}`;
/** What the class should notice when two plants are compared. */
export function plantNote(plants: Plant[], lights: Light[]): string {
  const up = plants.map((plant, i) => ({ plant, name: `Plant ${i ? 'B' : 'A'}`, dark: lights[i] === 0 })).filter((one) => one.plant.sprouted !== null), dead = up.filter((one) => one.plant.health <= 0);
  if (dead.length) return dead.map((one) => `${one.name} has died.${one.dark ? ' Without light it could not make food.' : ''}`).join(' ');
  const [tall, short] = [...up].sort((a, b) => b.plant.height - a.plant.height), stretched = up.filter((one) => one.dark && one.plant.green < 45);
  const worse = !!short && tall.plant.height > short.plant.height && (tall.plant.health < short.plant.health || tall.plant.green < short.plant.green || tall.plant.stem < short.plant.stem);
  if (worse) return `${tall.name} is taller, but not healthier. ${stretched.includes(tall) ? 'In the dark a seedling stretches to look for light. It turns pale and weak.' : 'Look at its leaves and stem.'} Height alone does not show health.`;
  if (stretched.length) return `${stretched.map((one) => one.name).join(' and ')} ${stretched.length > 1 ? 'are' : 'is'} pale and thin. Without light, leaves cannot make food.`;
  return '';
}

/* Earth and space */
export interface Planet { name: string; size: number; /** Width across the equator. */ km: number; /** How far it leans, in degrees. More than 90 means it spins backwards. */ tilt: number; year: string; days: number; spin: string; colour: string; fact: string }
/** `size` is how many Earths wide; `days` is one trip around the Sun. */
export const PLANETS: Planet[] = [
  { name: 'Mercury', size: 0.38, km: 4879, tilt: 0, days: 88, year: '88 days', spin: '59 Earth days', colour: '#a99f95', fact: 'The smallest planet, and the nearest to the Sun.' },
  { name: 'Venus', size: 0.95, km: 12104, tilt: 177, days: 225, year: '225 days', spin: '243 Earth days, backwards', colour: '#e6c27a', fact: 'The hottest planet. Thick air traps the heat.' },
  { name: 'Earth', size: 1, km: 12756, tilt: 23.4, days: 365, year: '365¼ days', spin: '24 hours', colour: '#4b93cf', fact: 'Our home. The only planet we know with life.' },
  { name: 'Mars', size: 0.53, km: 6792, tilt: 25, days: 687, year: '687 days', spin: '24½ hours', colour: '#c8633f', fact: 'The red planet. Rusty dust gives it its colour.' },
  { name: 'Jupiter', size: 11.2, km: 142984, tilt: 3, days: 4333, year: '12 Earth years', spin: '10 hours', colour: '#d3a777', fact: 'The biggest planet. Its red spot is a giant storm.' },
  { name: 'Saturn', size: 9.4, km: 120536, tilt: 27, days: 10759, year: '29 Earth years', spin: '10½ hours', colour: '#e3cb92', fact: 'Its bright rings are made of ice and rock.' },
  { name: 'Uranus', size: 4, km: 51118, tilt: 98, days: 30687, year: '84 Earth years', spin: '17 hours', colour: '#9ad3d8', fact: 'It is tipped over and spins on its side.' },
  { name: 'Neptune', size: 3.9, km: 49528, tilt: 28, days: 60190, year: '165 Earth years', spin: '16 hours', colour: '#6f9fd8', fact: 'The farthest planet from the Sun. It is cold and windy.' },
];
/** How many Earths fit side by side across a planet, from its real width. */
export const earthsWide = (planet: Planet) => planet.km / 12756;
export const MOON_DAYS = 29.5;
const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
export const moonPhase = (day: number) => PHASES[Math.round(((day % MOON_DAYS + MOON_DAYS) % MOON_DAYS) / MOON_DAYS * 8) % 8];
/** The bright part of the Moon as seen from the northern half of the Earth, for a disc at 0,0. */
export function moonLit(day: number, r: number): string {
  const part = ((day % MOON_DAYS + MOON_DAYS) % MOON_DAYS) / MOON_DAYS, growing = part < 0.5, bend = Math.cos(part * tau) * r;
  const edge = growing ? 1 : 0, inner = growing === bend > 0 ? 0 : 1;
  return `M0 ${-r} A${r} ${r} 0 0 ${edge} 0 ${r} A${Math.abs(bend).toFixed(2)} ${r} 0 0 ${inner} 0 ${-r} Z`;
}
/** Hours of daylight on the 15th of a month (0 = January) at a latitude. */
export function daylight(month: number, latitude: number): number {
  const tilt = 23.44 * Math.sin(tau * (month * 30.4 + 15 - 80) / 365), turn = -Math.tan(latitude * Math.PI / 180) * Math.tan(tilt * Math.PI / 180);
  return Math.round(24 / Math.PI * Math.acos(clamp(turn, -1, 1)) * 10) / 10;
}
export const partOfDay = (hour: number) => hour < 5 || hour >= 19 ? 'Night' : hour < 7 ? 'Sunrise' : hour < 17 ? 'Day' : 'Sunset';
export const clockHour = (hour: number) => { const h = Math.floor(hour) % 24; return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`; };

/* Matter */
export const waterState = (temperature: number): 'solid' | 'melting' | 'liquid' | 'boiling' | 'gas' => temperature < 0 ? 'solid' : temperature === 0 ? 'melting' : temperature < 100 ? 'liquid' : temperature === 100 ? 'boiling' : 'gas';

/* Forces */
export const SURFACES: { name: string; grip: number; colour: string }[] = [{ name: 'Smooth tiles', grip: 0.12, colour: '#d9e6ee' }, { name: 'Wood', grip: 0.2, colour: '#d3a86f' }, { name: 'Carpet', grip: 0.42, colour: '#b98ab0' }, { name: 'Sand', grip: 0.75, colour: '#e3c67f' }];
/** How far a toy car rolls after a ramp, in cm: the height it falls is used up by friction. */
export const rollDistance = (height: number, grip: number) => Math.round(height / grip);
/** Seconds to fall `metres` with nothing slowing it down. */
export const fallTime = (metres: number, gravity: number) => Math.round(Math.sqrt(2 * metres / gravity) * 100) / 100;

/* Light: a small torch makes a shadow that spreads out in straight lines. */
export function shadowOn(screen: number, torch: { x: number; y: number }, object: { x: number; top: number; bottom: number }): { top: number; bottom: number } {
  const reach = (screen - torch.x) / Math.max(1, object.x - torch.x), cast = (y: number) => torch.y + (y - torch.y) * reach;
  return { top: cast(object.top), bottom: cast(object.bottom) };
}

/** What a material does to light. Only an opaque or translucent one makes a shadow that can be measured. */
export type Sheer = 'card' | 'tracing' | 'glass';
export interface LightThrough { name: string; word: string; passes: string; shadow: 'Dark shadow' | 'Faint shadow' | 'No measurable shadow'; measurable: boolean; /** About how much light goes on, from 0 to 1. */ through: number; note: string }
export const SHEER: Record<Sheer, LightThrough> = {
  card: { name: 'Cardboard', word: 'opaque', passes: 'No light passes through', shadow: 'Dark shadow', measurable: true, through: 0, note: 'Cardboard is opaque. It blocks the light, so the shadow is dark.' },
  tracing: { name: 'Tracing paper', word: 'translucent', passes: 'Some light passes through, scattered', shadow: 'Faint shadow', measurable: true, through: 0.5, note: 'Tracing paper is translucent. Some light passes through, so the shadow is faint.' },
  glass: { name: 'Clear glass', word: 'transparent', passes: 'Almost all the light passes through', shadow: 'No measurable shadow', measurable: false, through: 0.92, note: 'Clear glass is transparent. Almost all the light passes through, so there is no shadow to measure.' },
};
/** The height of the shadow in cm, or null when there is no shadow to measure. */
export const shadowHeight = (kind: Sheer, height: number): number | null => SHEER[kind].measurable ? height : null;

/* Electricity */
export type Part = 'battery' | 'bulb' | 'switch' | 'motor' | 'buzzer' | 'wire';
const LOADS: Part[] = ['bulb', 'motor', 'buzzer'];
export type Power = { flows: boolean; power: number; why: 'gap' | 'battery' | 'open' | 'short' | 'works' };
/** One loop: every place must be filled, and the parts share the push of the batteries. */
export function seriesCircuit(slots: (Part | null)[], closed: boolean): Power {
  const cells = slots.filter((one) => one === 'battery').length, loads = slots.filter((one) => one && LOADS.includes(one)).length;
  const stop = (why: Power['why']): Power => ({ flows: false, power: 0, why });
  if (slots.includes(null)) return stop('gap');
  if (!cells) return stop('battery');
  if (slots.includes('switch') && !closed) return stop('open');
  if (!loads) return stop('short');
  return { flows: true, power: cells / loads, why: 'works' };
}
/** Two branches beside each other: each has its own path, so each gets the full push. */
export function parallelCircuit(main: (Part | null)[], branches: (Part | null)[], closed: boolean): { why: Power['why']; power: number[] } {
  const none = branches.map(() => 0);
  if (main.includes(null) || branches.every((one) => one === null)) return { why: 'gap', power: none };
  const cells = main.filter((one) => one === 'battery').length, spent = main.filter((one) => one && LOADS.includes(one)).length;
  if (!cells) return { why: 'battery', power: none };
  if (main.includes('switch') && !closed) return { why: 'open', power: none };
  if (branches.some((one) => one && !LOADS.includes(one))) return { why: 'short', power: none };
  return { why: 'works', power: branches.map((one) => one ? cells / (1 + spent) : 0) };
}

/** The parts in the tray of the circuit model, in order. */
export const CIRCUIT_KIT: Part[] = ['battery', 'battery', 'bulb', 'bulb', 'switch', 'motor', 'buzzer', 'wire', 'wire'];

/* Magnets */
type Dot = [x: number, y: number];
/** Which way a small compass points near a bar magnet whose north pole is at `n` and south pole at `s`. */
export function fieldAt(x: number, y: number, n: Dot, s: Dot): Dot {
  const pull = ([px, py]: Dot, sign: number): Dot => { const dx = x - px, dy = y - py, d = Math.max(1, Math.hypot(dx, dy)) ** 3; return [sign * dx / d, sign * dy / d]; }, a = pull(n, 1), b = pull(s, -1), size = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
  return [(a[0] + b[0]) / size, (a[1] + b[1]) / size];
}
/** Lines that leave the north pole and arrive at the south pole. One that leaves the picture comes back on the other side. */
export function fieldLines(n: Dot, s: Dot, box: { left: number; right: number; top: number; bottom: number }): Dot[][] {
  const lines: Dot[][] = [], middle = (n[0] + s[0]) / 2;
  for (const degrees of [0, 20, 42, 66, 92, 122, -20, -42, -66, -92, -122]) {
    const a = degrees * Math.PI / 180, line: Dot[] = [];
    let at: Dot = [n[0] - Math.cos(a) * 14, n[1] - Math.sin(a) * 14], home = false;
    for (let i = 0; i < 700 && at[0] > box.left && at[0] < box.right && at[1] > box.top && at[1] < box.bottom; i++) {
      line.push(at);
      if (Math.hypot(at[0] - s[0], at[1] - s[1]) < 14) { home = true; break; }
      const [ax, ay] = fieldAt(at[0], at[1], n, s), [bx, by] = fieldAt(at[0] + ax * 2, at[1] + ay * 2, n, s);
      at = [at[0] + bx * 4, at[1] + by * 4];
    }
    lines.push(line);
    if (!home) lines.push(line.map(([x, y]): Dot => [2 * middle - x, y]).reverse());
  }
  return lines;
}

/* Direction */
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const direction = (degrees: number) => WINDS[Math.round(((degrees % 360 + 360) % 360) / 45) % 8];

/* Results */
export interface Reading {
  at: string;
  /** `null` means there was nothing to measure. It is written as N/A, never as 0. */
  values: Record<string, number | null>; unit: string;
  /** What was seen beside each number, under the same names. */
  looks?: Record<string, string>;
  /** What the class should notice. */
  note?: string;
}
/** How a number is written in a record, a table or a report. */
export const shown = (n: number | null | undefined) => n === undefined ? '–' : n === null ? 'N/A' : String(n);
/** A reading that has been written down, with the settings at that moment. */
export interface Row extends Reading { settings?: Record<string, string> }
export const average = (list: (number | null)[]): number | null => { const got = list.filter((n): n is number => n !== null); return got.length ? Math.round(got.reduce((sum, n) => sum + n, 0) / got.length * 10) / 10 : null; };
/** A round number at or above the biggest value, so graph lines fall on easy numbers. */
export function graphTop(most: number): number {
  if (most <= 0) return 4;
  const size = 10 ** Math.floor(Math.log10(most / 4)), step = [1, 2, 5, 10].map((n) => n * size).find((n) => n * 4 >= most)!;
  return Math.round(step * 4 * 1000) / 1000;
}

/** A point part of the way along a line of points. */
export function along(points: [number, number][], part: number): { x: number; y: number } {
  const far = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let left = clamp(part, 0, 1) * far.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < far.length; i++) { if (left <= far[i] || i === far.length - 1) { const f = far[i] ? left / far[i] : 0; return { x: points[i][0] + (points[i + 1][0] - points[i][0]) * f, y: points[i][1] + (points[i + 1][1] - points[i][1]) * f }; } left -= far[i]; }
  return { x: points[0][0], y: points[0][1] };
}
