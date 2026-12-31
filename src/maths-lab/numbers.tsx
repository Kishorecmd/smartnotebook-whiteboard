import { useState } from 'react';
import { say } from '../games/feedback';
import { sample, shuffle } from '../games/random';
import { between, choose, indian, inWords } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, moveTo, PALE, Sheet, SheetButton, spread, Tap, tool, useSteps, Words, type Thing } from './kit';
import { art, Picture, Scene } from './pictures';

const THINGS: [picture: string, name: string][] = [['🥭', 'mangoes'], ['🍌', 'bananas'], ['🥥', 'coconuts'], ['🌼', 'flowers'], ['⚽', 'balls'], ['🐟', 'fish'], ['🦋', 'butterflies'], ['🚌', 'buses']];

const counting = tool<{ picture: string; name: string; count: number }>({
  id: 'count', name: 'Count objects', category: 'numbers', grades: [0, 3],
  make: (grade, rng) => {
    const [picture, name] = THINGS[between(0, THINGS.length - 1, rng)], count = grade === 0 ? between(1, 10, rng) : between(grade === 1 ? 4 : 9, 20, rng);
    return { ask: `How many ${name} are there?`, how: 'Tap or drag them into the basket.', answer: String(count), hint: 'Put them in the basket one by one. Say each number.', steps: ['Put each one in the basket once.', `The last number you say is ${count}. There are ${count} ${name}.`], data: { picture, name, count } };
  },
  View: ({ q: { data }, step }) => {
    const [things, setThings] = useState<Thing[]>(() => spread(data.count, 5, 90, 65, 96, data.count > 15 ? 92 : 105));
    // The things in the basket, in the order they were counted.
    const [counted, setCounted] = useState<number[]>([]);
    useSteps(step, () => setCounted((old) => [...old, ...things.map((one) => one.id).filter((id) => !old.includes(id))]));
    const putIn = (id: number) => { if (counted.includes(id)) return; say(inWords(counted.length + 1)); setCounted([...counted, id]); };
    const takeOut = (id: number) => setCounted(counted.filter((one) => one !== id));
    const drop = (id: number, to: { x: number; y: number }) => { if (to.x > 640 && to.y > 90) putIn(id); else { takeOut(id); setThings((all) => moveTo(all, id, to)); } };
    const [held, setHeld] = useState<{ id: number; x: number; y: number } | null>(null);
    return <Sheet label={`${things.length} ${data.name} to count`}>
      <Scene /><ellipse cx={805} cy={424} rx={165} ry={16} fill="#2f7d57" opacity={0.2} /><image href={art('basket')} x={632} y={76} width={346} height={346} />
      <rect x={672} y={446} width={266} height={56} rx={28} fill="#fff" stroke="#8cc79c" strokeWidth={2.5} /><Words x={805} y={475} size={28} colour="#0f4a33">{`In the basket: ${counted.length}`}</Words>
      <SheetButton x={690} y={50} label="Add one more" onTap={() => { if (things.length < 20) setThings([...things, { ...spread(20, 5, 90, 65, 96, 92)[things.length], id: Math.max(-1, ...things.map((t) => t.id)) + 1 }]); }}>Add 1</SheetButton>
      <SheetButton x={810} y={50} label="Take one away" onTap={() => { const last = things[things.length - 1]; if (last) { setThings(things.slice(0, -1)); setCounted(counted.filter((id) => id !== last.id)); } }}>Take 1</SheetButton>
      <SheetButton x={928} y={50} w={104} onTap={() => setCounted([])}>Again</SheetButton>
      {things.map(({ id, x, y }) => { const n = counted.indexOf(id), inside = n >= 0, at = held?.id === id ? held : inside ? { x: 709 + n % 5 * 48, y: 252 + Math.floor(n / 5) * 44 } : { x, y };
        return <Movable key={id} x={at.x} y={at.y} label={inside ? `${data.name} ${id + 1}, number ${n + 1} in the basket` : `${data.name} ${id + 1}`} onMove={(to) => setHeld({ id, ...to })} onDrop={(to) => { setHeld(null); drop(id, to); }} onTap={() => { if (inside) takeOut(id); else putIn(id); }}>
          <circle r={inside ? 25 : 42} fill="transparent" />{!inside && <ellipse cy={40} rx={34} ry={6} fill="#2f7d57" opacity={0.16} />}<Picture size={inside ? 38 : 64}>{data.picture}</Picture>
          {inside && <><circle cx={13} cy={-15} r={12} fill={GREEN} stroke="#fff" strokeWidth={1.5} /><Words x={13} y={-15} size={14} colour="#fff">{n + 1}</Words></>}
        </Movable>; })}
    </Sheet>;
  },
});

const compare = tool<{ picture: string; name: string; a: number; b: number }>({
  id: 'compare', name: 'More, less, equal', category: 'numbers', grades: [0, 2],
  make: (grade, rng) => {
    const [picture, name] = THINGS[between(0, THINGS.length - 1, rng)], top = grade === 0 ? 6 : 12, a = between(1, top, rng), b = rng() < 0.2 ? a : between(1, top, rng);
    return { ask: 'Which side has more?', answer: a === b ? 'Equal' : a > b ? 'Left' : 'Right', choices: ['Left', 'Equal', 'Right'], hint: 'Match them up, one from each side.',
      steps: [`There are ${a} on the left.`, `There are ${b} on the right.`, a === b ? `${a} and ${b} are equal.` : `${Math.max(a, b)} is more than ${Math.min(a, b)}.`], data: { picture, name, a, b } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [things, setThings] = useState<Thing[]>(() => [...spread(data.a, 4, 80, 90, 98, 100), ...spread(data.b, 4, 625, 90, 98, 100).map((one) => ({ ...one, id: one.id + 100 }))]);
    const left = things.filter((one) => one.x < 500).length, side = things.length - left, open = shown || step > 2;
    return <Sheet label={`${left} on the left and ${side} on the right`}>
      <rect x={20} y={20} width={430} height={400} rx={24} fill={PALE} /><rect x={550} y={20} width={430} height={400} rx={24} fill="#fbf0d8" />
      <circle cx={500} cy={220} r={44} fill="#fff" stroke={LINE} strokeWidth={3} /><Words x={500} y={218} size={52} colour={CORAL}>{open ? left > side ? '>' : left < side ? '<' : '=' : '?'}</Words>
      <Words x={235} y={465} size={40}>{open || step > 0 ? left : ''}</Words><Words x={765} y={465} size={40}>{open || step > 1 ? side : ''}</Words>
      {things.map(({ id, x, y }) => <Movable key={id} x={x} y={y} label={data.name} onMove={(to) => setThings((all) => moveTo(all, id, to))}><Picture size={64}>{data.picture}</Picture></Movable>)}
    </Sheet>;
  },
});

const sorting = tool<{ mode: 'size' | 'colour'; items: { kind: number; shape: number }[] }>({
  id: 'sort', name: 'Sort into sets', category: 'numbers', grades: [0, 2],
  make: (_grade, rng) => {
    const mode = rng() < 0.5 ? 'size' : 'colour', first = between(2, 6, rng), items = shuffle([...Array(first).fill(0), ...Array(between(2, 6, rng)).fill(1)], rng).map((kind: number) => ({ kind, shape: between(0, 2, rng) }));
    const name = mode === 'size' ? 'big' : 'gold';
    return { ask: `Sort them. How many are ${name}?`, answer: String(first), hint: `Drag each ${name} one into the ${name} box first.`, steps: ['Put each one in its own box.', `Count the ${name} box: ${first}.`], data: { mode, items } };
  },
  View: ({ q: { data }, step }) => {
    const names = data.mode === 'size' ? ['Big', 'Small'] : ['Gold', 'Blue'];
    const [things, setThings] = useState<Thing[]>(() => spread(data.items.length, 6, 120, 60, 152, 105));
    useSteps(step, (now) => { if (now === 1) setThings((all) => { const used = [0, 0]; return all.map((one) => { const { kind } = data.items[one.id], n = used[kind]++; return { ...one, x: 85 + kind * 500 + n % 5 * 82, y: 290 + Math.floor(n / 5) * 90 }; }); }); });
    return <Sheet label="Things to sort into two boxes">
      {[0, 1].map((kind) => { const inside = things.filter((one) => one.y > 235 && (one.x < 500 ? 0 : 1) === kind).length; return <g key={kind}><rect x={20 + kind * 500} y={235} width={460} height={215} rx={24} fill={kind ? '#e3eef8' : '#fbf0d8'} stroke={LINE} strokeWidth={3} /><Words x={250 + kind * 500} y={485} size={30}>{`${names[kind]}: ${inside}`}</Words></g>; })}
      {things.map(({ id, x, y }) => { const { kind, shape } = data.items[id], r = data.mode === 'size' ? kind ? 19 : 41 : 32, fill = data.mode === 'size' ? CORAL : kind ? BLUE : GOLD;
        return <Movable key={id} x={x} y={y} label={`${names[kind]} shape`} onMove={(to) => setThings((all) => moveTo(all, id, to))}><circle r={Math.max(r, 34)} fill="transparent" />
          {shape === 0 ? <circle r={r} fill={fill} /> : shape === 1 ? <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={5} fill={fill} /> : <path d={`M0 ${-r} L${r} ${r * 0.8} L${-r} ${r * 0.8} Z`} fill={fill} strokeLinejoin="round" />}</Movable>; })}
    </Sheet>;
  },
});

const PATTERNS = [[0, 1], [0, 0, 1], [0, 1, 1], [0, 1, 2], [0, 1, 0, 2]];
const patterns = tool<{ row: string[]; unit: number }>({
  id: 'pattern', name: 'Patterns', category: 'numbers', grades: [0, 3],
  make: (grade, rng) => {
    const unit = PATTERNS[between(0, grade === 0 ? 0 : grade === 1 ? 3 : 4, rng)], pictures = sample(['🔴', '🔵', '🟡', '🟢', '⭐', '🌙', '🍎', '🌼'], 4, rng);
    const row = Array.from({ length: 8 }, (_, i) => pictures[unit[i % unit.length]]), answer = pictures[unit[8 % unit.length]];
    return { ask: 'What comes next?', answer, choices: choose(answer, pictures, rng), hint: 'Say the pattern aloud. Which part repeats?', steps: [`This part repeats: ${row.slice(0, unit.length).join(' ')}`, `So the next one is ${answer}`], data: { row, unit: unit.length } };
  },
  View: ({ q, step, shown }) => <Sheet label="A repeating pattern">
    {q.data.row.map((picture, i) => <g key={i}><rect x={24 + i * 106} y={190} width={96} height={110} rx={18} fill={step > 0 && Math.floor(i / q.data.unit) % 2 === 0 ? '#fbe8bd' : '#fff'} stroke={LINE} strokeWidth={2} /><g transform={`translate(${72 + i * 106} 247)`}><Picture size={58}>{picture}</Picture></g></g>)}
    <rect x={878} y={190} width={98} height={110} rx={18} fill="#fff" stroke={CORAL} strokeWidth={5} strokeDasharray="10 8" /><g transform="translate(927 247)">{shown || step > 1 ? <Picture size={58}>{q.answer}</Picture> : <Words x={0} y={0} size={54} colour={CORAL}>?</Words>}</g>
  </Sheet>,
});

const jumpsFor = (start: number, by: number): number[] => {
  const way = Math.sign(by), jumps: number[] = [];
  let at = start, left = Math.abs(by);
  while (left) { const toTen = way > 0 ? 10 - at % 10 : at % 10 || 10, jump = Math.min(left, toTen === 10 && left >= 10 ? Math.floor(left / 10) * 10 : toTen); jumps.push(jump * way); at += jump * way; left -= jump; }
  return jumps;
};
const line = tool<{ start: number; from: number; to: number; tick: number; jumps: number[] }>({
  id: 'line', name: 'Number line', category: 'numbers', grades: [1, 7],
  make: (grade, rng) => {
    if (grade >= 5 && rng() < 0.4) { // Below zero
      const start = between(1, 7, rng), by = between(start + 1, start + 8, rng), end = start - by;
      return { ask: `${start} − ${by} = ?`, answer: String(end), choices: choose(String(end), [String(-end), String(end - 1), String(end + 1), String(by)], rng), hint: 'Jump back to zero first, then keep going.', steps: [`Jump back ${start} to reach 0.`, `Jump back ${by - start} more to reach ${end}.`], data: { start, from: -10, to: 10, tick: 1, jumps: [-start, end] } };
    }
    if (grade >= 4 && rng() < 0.5) { // Skip counting
      const skip = [2, 3, 5, 10][between(0, 3, rng)], times = between(3, 6, rng);
      return { ask: `${times} jumps of ${skip}. Where do you land?`, answer: String(times * skip), hint: `Count in ${skip}s.`, steps: Array.from({ length: times }, (_, i) => `${i + 1} × ${skip} = ${(i + 1) * skip}`), data: { start: 0, from: 0, to: times * skip > 30 ? 60 : 30, tick: times * skip > 30 ? 10 : skip === 10 ? 5 : skip, jumps: Array(times).fill(skip) } };
    }
    const top = grade === 1 ? 10 : grade < 4 ? 20 : 100, add = rng() < 0.55, total = between(Math.ceil(top / 2), top, rng), part = between(1, Math.max(2, Math.floor(total / 2)), rng), start = add ? total - part : total;
    const jumps = jumpsFor(start, add ? part : -part);
    return { ask: `${start} ${add ? '+' : '−'} ${part} = ?`, answer: String(add ? total : total - part), hint: `Start at ${start} and jump ${add ? 'forward' : 'back'}.`,
      steps: jumps.map((jump, i) => `Jump ${jump > 0 ? 'forward' : 'back'} ${Math.abs(jump)} to ${start + jumps.slice(0, i + 1).reduce((sum, n) => sum + n, 0)}.`), data: { start, from: 0, to: top, tick: top === 100 ? 10 : 1, jumps } };
  },
  View: ({ q: { data }, step }) => {
    const [path, setPath] = useState<number[]>([]);
    const [held, setHeld] = useState<number | null>(null);
    useSteps(step, (now) => setPath(data.jumps.slice(0, now)));
    const { from, to, tick } = data, scale = 900 / (to - from), px = (n: number) => 50 + (n - from) * scale;
    const at = data.start + path.reduce((sum, n) => sum + n, 0);
    const go = (by: number) => { if (at + by >= from && at + by <= to) { setPath([...path, by]); say(at + by < 0 ? `minus ${inWords(-at - by)}` : inWords(at + by)); } };
    return <Sheet label={`Number line from ${from} to ${to}. The frog is on ${at}`}>
      <path d={`M30 330 H970 M955 318 L972 330 L955 342 M45 318 L28 330 L45 342`} stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
      {Array.from({ length: Math.round((to - from) / tick) + 1 }, (_, i) => from + i * tick).map((n) => <g key={n}><path d={`M${px(n)} 314 V346`} stroke={INK} strokeWidth={n === 0 ? 6 : 3} /><Words x={px(n)} y={372} size={to - from > 25 && tick < 5 ? 17 : 24}>{n < 0 ? `−${-n}` : n}</Words></g>)}
      {to === 100 && Array.from({ length: 101 }, (_, n) => <path key={n} d={`M${px(n)} ${n % 5 ? 324 : 318} V336`} stroke={INK} strokeWidth={1.5} />)}
      {path.map((jump, i) => { const a = data.start + path.slice(0, i).reduce((sum, n) => sum + n, 0), b = a + jump, high = 300 - Math.min(170, 40 + Math.abs(jump) * scale * 0.42), colour = [CORAL, BLUE, GREEN][i % 3];
        return <g key={i} className="ml-appear"><path d={`M${px(a)} 306 Q${(px(a) + px(b)) / 2} ${high * 2 - 306} ${px(b)} 306`} fill="none" stroke={colour} strokeWidth={5} /><Words x={(px(a) + px(b)) / 2} y={high - 20} size={26} colour={colour}>{jump > 0 ? `+${jump}` : `−${-jump}`}</Words></g>; })}
      <Movable x={held ?? px(at)} y={286} label={`Frog on ${at}`} onMove={(p) => setHeld(p.x)} onDrop={(p) => { setHeld(null); go(Math.max(from, Math.min(to, Math.round((p.x - 50) / scale + from))) - at); }}><circle r={36} fill="transparent" /><Picture size={52}>🐸</Picture></Movable>
      {(to > 20 ? [-10, -1, 1, 10] : [-1, 1]).map((by, i, all) => <SheetButton key={by} x={500 + (i - (all.length - 1) / 2) * 120} y={450} label={`Jump ${by > 0 ? 'forward' : 'back'} ${Math.abs(by)}`} onTap={() => go(by)}>{by > 0 ? `+${by}` : `−${-by}`}</SheetButton>)}
      <SheetButton x={900} y={450} w={140} onTap={() => setPath([])}>Start again</SheetButton>
    </Sheet>;
  },
});

const hundred = tool<{ lit: number[] }>({
  id: 'hundred', name: 'Hundred chart', category: 'numbers', grades: [2, 7],
  make: (grade, rng) => {
    if (grade >= 6 && rng() < 0.6) {
      const [a, b] = sample([2, 3, 4, 5, 6, 8, 9, 10], 2, rng), common = Array.from({ length: 100 }, (_, i) => i + 1).filter((n) => n % a === 0 && n % b === 0);
      return { ask: `What is the smallest number that is a multiple of both ${a} and ${b}?`, answer: String(common[0]), hint: `Colour the ${a}s. Then look for one that is also in the ${b}s.`, steps: [`Multiples of ${a}: ${[1, 2, 3, 4].map((n) => n * a).join(', ')} …`, `Multiples of ${b}: ${[1, 2, 3, 4].map((n) => n * b).join(', ')} …`, `The first one in both is ${common[0]}.`], data: { lit: common } };
    }
    if (grade >= 4) {
      const by = between(2, grade === 4 ? 5 : 9, rng), times = between(3, 9, rng);
      return { ask: `Count in ${by}s. What comes after ${by * times}?`, answer: String(by * times + by), hint: `Add ${by} to ${by * times}.`, steps: [`${[times - 2, times - 1, times].map((n) => n * by).join(', ')} …`, `${by * times} + ${by} = ${by * times + by}`], data: { lit: Array.from({ length: times + 1 }, (_, i) => (i + 1) * by) } };
    }
    const n = between(12, 88, rng), by = [1, -1, 10, -10][between(0, 3, rng)];
    return { ask: `What is ${Math.abs(by)} ${by > 0 ? 'more' : 'less'} than ${n}?`, answer: String(n + by), hint: Math.abs(by) === 10 ? `Ten ${by > 0 ? 'more is one row down' : 'less is one row up'}.` : `Look at the number just ${by > 0 ? 'after' : 'before'} ${n}.`, steps: [`Find ${n}.`, `Now go to ${n + by}.`], data: { lit: [n, n + by] } };
  },
  View: ({ q: { data }, step }) => {
    const [lit, setLit] = useState<number[]>([]);
    useSteps(step, (now) => setLit(data.lit.length === 2 ? data.lit.slice(0, now) : data.lit));
    return <Sheet label="Hundred chart">
      {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => { const on = lit.includes(n), x = 20 + (n - 1) % 10 * 74, y = 8 + Math.floor((n - 1) / 10) * 50; return <Tap key={n} label={String(n)} on={on} onTap={() => { setLit(on ? lit.filter((m) => m !== n) : [...lit, n]); say(inWords(n)); }}><rect x={x} y={y} width={70} height={46} rx={9} fill={on ? GOLD : '#fff'} stroke={LINE} strokeWidth={1.5} /><Words x={x + 35} y={y + 24} size={23}>{n}</Words></Tap>; })}
      <Words x={880} y={34} size={22}>Colour the</Words>
      {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((by, i) => <SheetButton key={by} x={830 + i % 2 * 104} y={85 + Math.floor(i / 2) * 60} w={92} label={`Colour the ${by}s`} onTap={() => setLit(Array.from({ length: Math.floor(100 / by) }, (_, k) => (k + 1) * by))}>{`${by}s`}</SheetButton>)}
      <SheetButton x={934} y={325} w={92} onTap={() => setLit([])}>Clear</SheetButton>
      <Words x={882} y={420} size={24}>{lit.length ? `${indian(lit.length)} coloured` : ''}</Words>
    </Sheet>;
  },
});

export const NUMBER_TOOLS = [counting, compare, sorting, patterns, line, hundred];
