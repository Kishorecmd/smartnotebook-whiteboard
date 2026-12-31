import { useState } from 'react';
import { playRattle, playTick } from '../games/feedback';
import { between, columnSteps, digitsOf, expanded, indian, inWords, PLACES, valueOf, type ColumnStep } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, moveTo, PALE, Sheet, SheetButton, Tap, tool, useSteps, Words, type Thing } from './kit';
import { Picture } from './pictures';

/* Ten frame */

const seatIn = (i: number, shift = 0) => ({ x: 78 + shift + i % 5 * 88 + (i >= 10 ? 484 : 0), y: 76 + Math.floor(i % 10 / 5) * 92 });
const tenFrame = tool<{ a: number; b: number }>({
  id: 'tenframe', name: 'Ten frame', category: 'arithmetic', grades: [1, 4],
  make: (grade, rng) => {
    if (grade < 3) { const a = between(1, 9, rng); return { ask: `${a} + ? = 10`, answer: String(10 - a), hint: 'How many spaces are empty?', steps: [`Fill the ${10 - a} empty spaces.`, `${a} + ${10 - a} = 10`], data: { a, b: 10 - a } }; }
    const a = between(6, 9, rng), b = between(11 - a, 9, rng), fill = 10 - a;
    return { ask: `${a} + ${b} = ?`, answer: String(a + b), hint: `How many more does ${a} need to make 10?`, steps: [`${a} + ${fill} = 10. Move ${fill} to fill the first frame.`, `${b} − ${fill} = ${b - fill}. That many are left over.`, `10 + ${b - fill} = ${a + b}`], data: { a, b } };
  },
  View: ({ q: { data: { a, b } }, step }) => {
    // Making ten needs one frame; going past ten needs two.
    const single = a + b === 10, seats = single ? 10 : 20, seat = (i: number) => seatIn(i, single ? 242 : 0);
    const [loose, setLoose] = useState<Thing[]>(() => Array.from({ length: b }, (_, id) => ({ id, x: 90 + id * 92, y: 390 })));
    const taken = (list: Thing[]) => list.map((one) => Array.from({ length: seats }, (_, i) => i).find((i) => Math.hypot(seat(i).x - one.x, seat(i).y - one.y) < 4));
    useSteps(step, (now) => { if (now > 2) return; const goal = now === 1 ? 10 - a : b; setLoose((all) => all.map((one, i) => i < goal ? { ...one, ...seat(a + i) } : one)); });
    const drop = (id: number, at: { x: number; y: number }) => setLoose((all) => {
      const used = taken(all.filter((one) => one.id !== id)), free = Array.from({ length: seats }, (_, i) => i).filter((i) => i >= a && !used.includes(i)).sort((m, n) => Math.hypot(seat(m).x - at.x, seat(m).y - at.y) - Math.hypot(seat(n).x - at.x, seat(n).y - at.y))[0];
      return moveTo(all, id, free !== undefined && Math.hypot(seat(free).x - at.x, seat(free).y - at.y) < 70 ? seat(free) : at);
    });
    const placed = taken(loose).filter((i) => i !== undefined), first = a + placed.filter((i) => i! < 10).length, second = placed.length + a - first;
    return <Sheet label={`Ten frames showing ${first} and ${second}`}>
      {(single ? [242] : [0, 484]).map((shift) => <g key={shift}>{Array.from({ length: 10 }, (_, i) => <rect key={i} x={34 + shift + i % 5 * 88} y={30 + Math.floor(i / 5) * 92} width={88} height={92} fill="#fff" stroke={INK} strokeWidth={4} />)}</g>)}
      <Words x={single ? 496 : 254} y={250} size={34} colour={first === 10 ? GREEN : INK}>{first}</Words>{!single && <><Words x={738} y={250} size={34}>{second}</Words><Words x={496} y={250} size={34}>+</Words></>}
      <rect x={34} y={320} width={932} height={140} rx={24} fill={PALE} />
      {Array.from({ length: a }, (_, i) => <circle key={i} cx={seat(i).x} cy={seat(i).y} r={33} fill={GREEN} />)}
      {loose.map(({ id, x, y }) => <Movable key={id} x={x} y={y} label={`Counter ${id + 1}`} onMove={(to) => setLoose((all) => moveTo(all, id, to))} onDrop={(at) => drop(id, at)}><circle r={42} fill="transparent" /><circle r={33} fill={GOLD} stroke="#c98a12" strokeWidth={3} /></Movable>)}
    </Sheet>;
  },
});

/* Base-ten blocks, shared by place value and column sums */

const COLOURS = [GOLD, BLUE, CORAL, GREEN];
function Block({ place }: { place: number }) {
  const fill = COLOURS[place];
  if (place === 0) return <rect x={-13} y={-13} width={26} height={26} rx={4} fill={fill} stroke={INK} strokeWidth={2} />;
  if (place === 1) return <g><rect x={-9} y={-75} width={18} height={150} rx={3} fill={fill} stroke={INK} strokeWidth={2} /><path d={Array.from({ length: 9 }, (_, i) => `M-9 ${-60 + i * 15} H9`).join(' ')} stroke={INK} strokeWidth={1} /></g>;
  const s = place === 2 ? 84 : 76, lines = Array.from({ length: 9 }, (_, i) => `M${-s / 2 + (i + 1) * s / 10} ${-s / 2} V${s / 2} M${-s / 2} ${-s / 2 + (i + 1) * s / 10} H${s / 2}`).join(' ');
  return <g>{place === 3 && <path d={`M${-s / 2} ${-s / 2} l16 -16 h${s} v${s} l-16 16 M${s / 2} ${-s / 2} l16 -16`} fill={fill} stroke={INK} strokeWidth={2} strokeLinejoin="round" />}<rect x={-s / 2} y={-s / 2} width={s} height={s} rx={3} fill={fill} stroke={INK} strokeWidth={2} /><path d={lines} stroke={INK} strokeWidth={0.7} opacity={0.6} /></g>;
}
/** Where block `i` of a pile sits inside its column. Tall piles close up so they stay inside. */
const spot = (place: number, i: number, wide: number, count: number) => {
  const close = (across: number, gap: number, room: number) => Math.min(gap, room / Math.max(1, Math.ceil(count / across) - 1));
  if (place === 0) { const across = Math.max(3, Math.floor((wide - 20) / 36)); return { x: 24 + i % across * 34, y: 90 + Math.floor(i / across) * 36 }; }
  if (place === 1) { const across = Math.max(5, Math.floor((wide - 14) / 25)); return { x: 20 + i % across * 24, y: 150 + Math.floor(i / across) * close(across, 162, 165) }; }
  const across = Math.max(1, Math.floor(wide / 100)); return { x: 54 + i % across * 98, y: 122 + Math.floor(i / across) * close(across, 54, 215) };
};

type BlocksProps = { counts: number[]; change: (counts: number[]) => void; right?: number; sums?: boolean };
/** Drag a block one column to the right to break it, or ten together to the left to join them. */
function Blocks({ counts, change, right = 1000, sums }: BlocksProps) {
  const [held, setHeld] = useState<{ place: number; i: number; x: number; y: number } | null>(null);
  const places = counts.length, wide = (right - 20) / places, left = (place: number) => 10 + (places - 1 - place) * wide;
  const swap = (from: number, to: number) => {
    const next = [...counts];
    if (to === from - 1) { next[from]--; next[to] += 10; } else if (to === from + 1 && counts[from] >= 10) { next[from] -= 10; next[to]++; } else return;
    playTick(); change(next);
  };
  const drop = (place: number, at: { x: number; y: number }) => {
    setHeld(null);
    if (at.y > 440 && !sums) { change(counts.map((n, i) => i === place ? n - 1 : n)); return; }
    swap(place, places - 1 - Math.max(0, Math.min(places - 1, Math.floor((at.x - 10) / wide))));
  };
  return <>
    {counts.map((count, place) => <g key={place}><rect x={left(place) + 3} y={6} width={wide - 6} height={sums ? 430 : 394} rx={18} fill={['#fdf3da', '#e5eff8', '#fbe7e2', '#e2f1e7'][place]} />
      <Words x={left(place) + wide / 2} y={34} size={24}>{PLACES[place]}</Words>
      {count >= 10 && place < places - 1 && <SheetButton x={left(place) + wide / 2} y={sums ? 406 : 370} w={Math.min(210, wide - 16)} label={`Join ten ${PLACES[place].toLowerCase()}`} on onTap={() => swap(place, place + 1)}>{wide > 200 ? 'Join ten' : 'Join 10'}</SheetButton>}
      {!sums && <><SheetButton x={left(place) + wide / 2 - 62} y={480} w={58} label={`Take away one from ${PLACES[place].toLowerCase()}`} onTap={() => { if (count) change(counts.map((n, i) => i === place ? n - 1 : n)); }}>−</SheetButton>
        <SheetButton x={left(place) + wide / 2 + 62} y={480} w={58} label={`Add one to ${PLACES[place].toLowerCase()}`} onTap={() => { if (count < 18) change(counts.map((n, i) => i === place ? n + 1 : n)); }}>+</SheetButton></>}
      <Words x={left(place) + wide / 2} y={480} size={38}>{count}</Words></g>)}
    {counts.flatMap((count, place) => Array.from({ length: count }, (_, i) => {
      const home = spot(place, i, wide, count), moving = held?.place === place && held.i === i;
      return <Movable key={`${place}-${i}`} x={moving ? held.x : left(place) + home.x} y={moving ? held.y : home.y} label={PLACES[place].toLowerCase().replace(/s$/, '') + ' block'} onMove={(to) => setHeld({ place, i, ...to })} onDrop={(at) => drop(place, at)}>{place === 0 && <rect x={-17} y={-18} width={34} height={36} fill="transparent" />}<Block place={place} /></Movable>;
    }))}
  </>;
}

const placeValue = tool<{ n: number }>({
  id: 'blocks', name: 'Place-value blocks', category: 'place', grades: [2, 7],
  make: (grade, rng) => {
    const n = between(grade === 2 ? 11 : grade === 3 ? 21 : grade === 4 ? 101 : 1001, grade === 2 ? 20 : grade === 3 ? 99 : grade === 4 ? 999 : 4999, rng), digits = digitsOf(n), place = between(0, digits.length - 1, rng);
    if (grade > 3 && rng() < 0.5 && digits[place]) return { ask: `In ${indian(n)}, what is the ${digits[place]} in the ${PLACES[place].toLowerCase()} worth?`, answer: String(digits[place] * 10 ** place), hint: `Look at the blocks in the ${PLACES[place].toLowerCase()} column.`, steps: [`There are ${digits[place]} in the ${PLACES[place].toLowerCase()}.`, `${digits[place]} × ${indian(10 ** place)} = ${indian(digits[place] * 10 ** place)}`], data: { n } };
    return { ask: 'What number do the blocks show?', answer: String(n), hint: 'Start with the biggest blocks.', steps: [digits.map((d, i) => `${d} ${PLACES[i].toLowerCase()}`).reverse().join(', '), `${expanded(n).map(indian).join(' + ')} = ${indian(n)}`, `We say ${inWords(n)}.`], data: { n } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [counts, setCounts] = useState(() => digitsOf(data.n)), value = valueOf(counts);
    return <Sheet label="Place-value blocks"><Blocks counts={counts} change={setCounts} />{(shown || step > 1 || value !== data.n) && <g><Words x={500} y={426} size={26} colour={GREEN}>{`${expanded(value).map(indian).join(' + ') || 0} = ${indian(value)}`}</Words></g>}</Sheet>;
  },
});

const columns = tool<{ a: number; b: number; op: '+' | '-'; plan: ColumnStep[] }>({
  id: 'columns', name: 'Add and take away', category: 'arithmetic', grades: [3, 6],
  make: (grade, rng) => {
    const op = rng() < 0.5 ? '+' : '-', top = grade === 3 ? 99 : grade === 4 ? 999 : 4999;
    let a: number, b: number;
    if (op === '+') { b = between(Math.ceil(top / 8), Math.floor(top / 2), rng); a = between(Math.ceil(top / 8), top - b, rng); } else { a = between(Math.ceil(top / 3), top, rng); b = between(Math.ceil(top / 9), a - 1, rng); }
    const plan = columnSteps(a, b, op);
    return { ask: `${indian(a)} ${op === '+' ? '+' : '−'} ${indian(b)} = ?`, answer: String(op === '+' ? a + b : a - b), hint: op === '+' ? 'Start with the ones. If you have ten or more, swap ten for one bigger block.' : 'Start with the ones. If there are not enough, break a bigger block.', steps: plan.map((one) => one.say), data: { a, b, op, plan } };
  },
  View: ({ q: { data: { a, b, op, plan } }, step, shown }) => {
    const places = String(op === '+' ? a + b : a).length;
    const [counts, setCounts] = useState(() => { const low = digitsOf(b, places); return digitsOf(a, places).map((digit, i) => op === '+' ? digit + low[i] : digit); });
    useSteps(step, (now) => { const next = plan[now - 1]; if (next) setCounts(next.counts); });
    const now = plan[Math.min(step, plan.length) - 1], written = shown ? digitsOf(op === '+' ? a + b : a - b, places) : now?.written ?? [], x = (place: number) => 950 - place * 52;
    return <Sheet label="Blocks beside the written sum"><Blocks counts={counts} change={setCounts} right={730} sums />
      <rect x={742} y={6} width={250} height={430} rx={18} fill="#fff" stroke={LINE} strokeWidth={2} />
      {digitsOf(a).map((digit, i) => { const mark = now?.marks[i], crossed = op === '-' && mark !== null && mark !== undefined; return <g key={i}><Words x={x(i)} y={130} size={46} colour={crossed ? '#a7b3ad' : INK}>{digit}</Words>{crossed && <path d={`M${x(i) - 16} 146 L${x(i) + 16} 112`} stroke={CORAL} strokeWidth={4} />}</g>; })}
      {now?.marks.map((mark, i) => mark !== null && <Words key={i} x={x(i)} y={74} size={28} colour={CORAL}>{mark}</Words>)}
      {digitsOf(b).map((digit, i) => <Words key={i} x={x(i)} y={200} size={46}>{digit}</Words>)}<Words x={x(places - 1) - 34} y={200} size={36}>{op === '+' ? '+' : '−'}</Words>
      <path d="M758 240 H978 M758 318 H978" stroke={INK} strokeWidth={4} />{written.map((digit, i) => (!shown || i < String(op === '+' ? a + b : a - b).length) && <Words key={i} x={x(i)} y={281} size={46} colour={GREEN}>{digit}</Words>)}
      <Words x={867} y={375} size={15} bold={false}>{op === '+' ? 'Both numbers are in the blocks' : 'The blocks show the top number'}</Words>
      <Words x={867} y={480} size={24}>{step >= plan.length || shown ? `${indian(a)} ${op === '+' ? '+' : '−'} ${indian(b)} = ${indian(op === '+' ? a + b : a - b)}` : ''}</Words>
    </Sheet>;
  },
});

/* Multiplying and sharing */

const arrays = tool<{ rows: number; across: number }>({
  id: 'arrays', name: 'Multiply with arrays', category: 'arithmetic', grades: [3, 7],
  make: (grade, rng) => {
    const rows = between(2, grade < 5 ? 5 : 8, rng), across = between(2, grade < 5 ? 5 : 10, rng), total = rows * across;
    if (grade >= 6 && rng() < 0.5) {
      const factors = Array.from({ length: total }, (_, i) => i + 1).filter((n) => total % n === 0);
      return { ask: `How many factors does ${total} have?`, answer: String(factors.length), hint: 'Look for every way to arrange them in equal rows.', steps: [`Try rows of 1, 2, 3 and so on. ${total} ÷ 1 = ${total} works.`, `The factors are ${factors.join(', ')}.`], data: { rows, across } };
    }
    return { ask: `${rows} × ${across} = ?`, answer: String(total), hint: `There are ${rows} rows with ${across} in each. Count in ${across}s.`, steps: Array.from({ length: rows }, (_, i) => `${i + 1} ${i ? 'rows' : 'row'}: ${Array(i + 1).fill(across).join(' + ')} = ${(i + 1) * across}`), data: { rows, across } };
  },
  View: ({ q, step }) => {
    const [size, setSize] = useState({ rows: q.data.rows, across: q.data.across }), [turned, setTurned] = useState(false), [moved, setMoved] = useState<Record<number, { x: number; y: number }>>({});
    const { rows, across } = size, gap = Math.min(76, 400 / Math.max(rows, 1), 640 / across), startX = 370 - (across - 1) * gap / 2, startY = 220 - (rows - 1) * gap / 2;
    const set = (next: Partial<typeof size>) => { setMoved({}); setSize({ rows: Math.max(1, Math.min(10, next.rows ?? rows)), across: Math.max(1, Math.min(10, next.across ?? across)) }); };
    return <Sheet label={`${rows} rows of ${across}`}>
      {Array.from({ length: rows }, (_, r) => <rect key={r} x={startX - gap * 0.55} y={startY + r * gap - gap * 0.46} width={across * gap + gap * 0.1} height={gap * 0.92} rx={16} fill={r < step && size.rows === q.data.rows ? '#fbe8bd' : PALE} />)}
      {Array.from({ length: rows * across }, (_, i) => { const at = moved[i] ?? { x: startX + i % across * gap, y: startY + Math.floor(i / across) * gap }; return <Movable key={i} {...at} label={`Apple ${i + 1}`} onMove={(to) => setMoved((all) => ({ ...all, [i]: to }))}><Picture size={gap * 0.72}>🍎</Picture></Movable>; })}
      <Words x={860} y={40} size={24}>Rows</Words><SheetButton x={815} y={86} w={64} label="Fewer rows" onTap={() => set({ rows: rows - 1 })}>−</SheetButton><SheetButton x={905} y={86} w={64} label="More rows" onTap={() => set({ rows: rows + 1 })}>+</SheetButton>
      <Words x={860} y={150} size={24}>In each row</Words><SheetButton x={815} y={196} w={64} label="Fewer in each row" onTap={() => set({ across: across - 1 })}>−</SheetButton><SheetButton x={905} y={196} w={64} label="More in each row" onTap={() => set({ across: across + 1 })}>+</SheetButton>
      <SheetButton x={860} y={280} w={154} onTap={() => { setTurned(!turned); set({ rows: across, across: rows }); }}>Turn it</SheetButton><SheetButton x={860} y={342} w={154} onTap={() => setMoved({})}>Tidy up</SheetButton>
      <Words x={370} y={470} size={34}>{turned || size.rows !== q.data.rows || size.across !== q.data.across ? `${rows} × ${across} = ${rows * across}` : `${rows} rows of ${across}`}</Words>
      {turned && <Words x={860} y={410} size={19} bold={false}>Turning keeps the total.</Words>}
    </Sheet>;
  },
});

const sharing = tool<{ total: number; groups: number }>({
  id: 'sharing', name: 'Share equally', category: 'arithmetic', grades: [2, 6],
  make: (grade, rng) => {
    const groups = between(2, grade === 2 ? 3 : 5, rng), each = between(2, grade === 2 ? 3 : 5, rng), left = grade > 4 ? between(0, groups - 1, rng) : 0, total = groups * each + left;
    return { ask: left ? `Share ${total} ladoos between ${groups} children. How many are left over?` : `Share ${total} ladoos between ${groups} children. How many does each child get?`, answer: String(left || each), hint: 'Give one to each child, then go round again.',
      steps: [...Array.from({ length: each }, (_, i) => `Round ${i + 1}: everyone has ${i + 1}.`), `${total} ÷ ${groups} = ${each}${left ? ` with ${left} left over` : ''}`], data: { total, groups } };
  },
  View: ({ q: { data: { total, groups } }, step }) => {
    const home = (i: number) => ({ x: 60 + i % 14 * 67, y: 50 + Math.floor(i / 14) * 62 }), centre = (g: number) => 1000 / groups * (g + 0.5);
    const [things, setThings] = useState<(Thing & { plate: number | null })[]>(() => Array.from({ length: total }, (_, id) => ({ id, plate: null, ...home(id) })));
    const settle = (list: typeof things) => { const used = Array(groups).fill(0); return list.map((one) => { if (one.plate === null) return one; const n = used[one.plate]++; return { ...one, x: centre(one.plate) + (n % 3 - 1) * 48, y: 300 + Math.floor(n / 3) * 46 }; }); };
    const deal = () => setThings((all) => { const free = all.filter((one) => one.plate === null); return free.length < groups ? all : settle(all.map((one) => { const i = free.indexOf(one); return i >= 0 && i < groups ? { ...one, plate: i } : one; })); });
    useSteps(step, (now) => { if (now <= Math.floor(total / groups)) deal(); });
    return <Sheet label={`${total} ladoos and ${groups} plates`}>
      {Array.from({ length: groups }, (_, g) => <g key={g}><ellipse cx={centre(g)} cy={345} rx={Math.min(120, 470 / groups)} ry={98} fill="#fff" stroke={BLUE} strokeWidth={6} /><g transform={`translate(${centre(g)} 215)`}><Picture size={44}>{['👧', '👦', '🧒', '👧🏾', '👦🏾'][g]}</Picture></g><Words x={centre(g)} y={478} size={34}>{things.filter((one) => one.plate === g).length}</Words></g>)}
      {things.map(({ id, x, y }) => <Movable key={id} x={x} y={y} label={`Ladoo ${id + 1}`} onMove={(to) => setThings((all) => moveTo(all, id, to))} onDrop={(at) => setThings((all) => settle(moveTo(all, id, at.y > 190 ? { plate: Math.min(groups - 1, Math.floor(at.x / (1000 / groups))) } : { ...at, plate: null })))}><circle r={25} fill="transparent" /><circle r={21} fill={GOLD} stroke="#c98a12" strokeWidth={3} /><circle cx={-6} cy={-6} r={4} fill="#fbe3a4" /></Movable>)}
      <SheetButton x={890} y={158} w={190} onTap={deal}>One each</SheetButton>
    </Sheet>;
  },
});

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const Die = ({ x, y, n }: { x: number; y: number; n: number }) => <g transform={`translate(${x} ${y})`}><rect x={-75} y={-75} width={150} height={150} rx={28} fill="#fff" stroke={INK} strokeWidth={5} />{PIPS[n].map((i) => <circle key={i} cx={(i % 3 - 1) * 42} cy={(Math.floor(i / 3) - 1) * 42} r={14} fill={CORAL} />)}</g>;
const dice = tool<{ a: number; b: number }>({
  id: 'dice', name: 'Dice sums', category: 'arithmetic', grades: [1, 7],
  make: (grade, rng) => {
    const a = between(1, 6, rng), b = between(1, 6, rng), data = { a, b };
    if (grade === 7 && rng() < 0.5) { const goal = between(2, 12, rng), ways = 6 - Math.abs(7 - goal); return { ask: `Two dice are rolled. How many of the 36 ways make ${goal}?`, answer: String(ways), hint: 'List them in order, starting with 1 on the first dice.', steps: [Array.from({ length: 6 }, (_, i) => i + 1).filter((n) => goal - n > 0 && goal - n < 7).map((n) => `${n}+${goal - n}`).join(', '), `${ways} out of 36 ways.`], data }; }
    const kind = grade < 3 ? 0 : grade < 4 ? between(0, 1, rng) : between(0, 2, rng), high = Math.max(a, b), low = Math.min(a, b);
    const [ask, answer, hint] = kind === 0 ? [`${a} + ${b} = ?`, a + b, `Start at ${high} and count on ${low}.`] : kind === 1 ? [`${high} − ${low} = ?`, high - low, `How many more dots does the bigger one have?`] : [`${a} × ${b} = ?`, a * b, `Think of ${a} rows of ${b}.`];
    return { ask, answer: String(answer), hint, steps: [`The dice show ${a} and ${b}.`, ask.replace('?', String(answer))], data };
  },
  View: ({ q: { data }, grade }) => {
    const [pair, setPair] = useState([data.a, data.b]), [tally, setTally] = useState<number[]>(() => Array(13).fill(0)), rolled = tally.reduce((sum, n) => sum + n, 0), most = Math.max(6, ...tally);
    const roll = (times: number) => { const next = [...tally]; let last = pair; for (let i = 0; i < times; i++) { last = [between(1, 6, Math.random), between(1, 6, Math.random)]; next[last[0] + last[1]]++; } playRattle(); setPair(last); setTally(next); };
    const wide = grade > 4;
    return <Sheet label={`Dice showing ${pair[0]} and ${pair[1]}`}>
      <Die x={wide ? 130 : 380} y={170} n={pair[0]} /><Die x={wide ? 310 : 620} y={170} n={pair[1]} />
      <SheetButton x={wide ? 220 : 500} y={330} w={180} onTap={() => roll(1)}>Roll the dice</SheetButton>{(pair[0] !== data.a || pair[1] !== data.b) && <Words x={wide ? 220 : 500} y={wide ? 462 : 400} size={30}>{`${pair[0]} + ${pair[1]} = ${pair[0] + pair[1]}`}</Words>}{wide && <SheetButton x={220} y={396} w={180} onTap={() => roll(50)}>Roll 50 times</SheetButton>}
      {wide && <>{Array.from({ length: 11 }, (_, i) => i + 2).map((n, i) => { const high = tally[n] / most * 360; return <g key={n}><rect x={436 + i * 50} y={420 - high} width={38} height={high} rx={6} fill={n === 7 ? CORAL : BLUE} />{tally[n] > 0 && <Words x={455 + i * 50} y={405 - high} size={19}>{tally[n]}</Words>}<Words x={455 + i * 50} y={446} size={24}>{n}</Words></g>; })}<path d="M426 422 H990" stroke={INK} strokeWidth={4} /><Words x={705} y={490} size={22} bold={false}>{rolled ? `Totals from ${indian(rolled)} ${rolled === 1 ? 'roll' : 'rolls'}` : 'Which total will come up most often?'}</Words></>}
    </Sheet>;
  },
});

/* Bigger numbers */

const abacus = tool<{ n: number }>({
  id: 'abacus', name: 'Abacus', category: 'place', grades: [2, 7],
  make: (grade, rng) => {
    const places = [2, 2, 2, 2, 3, 4, 6, 8][grade], n = between(10 ** (places - 1), 10 ** places - 1, rng), digits = digitsOf(n), place = between(1, places - 1, rng);
    if (grade > 4 && rng() < 0.5) return { ask: `Which digit is in the ${PLACES[place].toLowerCase()} place of ${indian(n)}?`, answer: String(digits[place]), hint: 'Count the places from the right: ones, tens, hundreds …', steps: [`Find the ${PLACES[place].toLowerCase()} rod.`, `It has ${digits[place]} beads.`], data: { n } };
    return { ask: 'What number does the abacus show?', answer: String(n), hint: 'Read the rods from left to right.', steps: [digits.map((d, i) => `${PLACES[i]}: ${d}`).reverse().join(', '), `${indian(n)}. We say ${inWords(n)}.`], data: { n } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [beads, setBeads] = useState(() => digitsOf(data.n)), places = beads.length, gap = 940 / places, x = (place: number) => 30 + (places - 1 - place + 0.5) * gap, value = valueOf(beads);
    const add = (place: number) => { const next = [...beads]; let at = place; next[at]++; while (next[at] > 9) { if (at === places - 1) return; next[at] = 0; next[++at]++; } playTick(); setBeads(next); };
    return <Sheet label="Abacus with a rod for each place">
      <rect x={14} y={398} width={972} height={30} rx={12} fill="#8a5a34" />
      {beads.map((count, place) => <g key={place}><rect x={x(place) - 5} y={66} width={10} height={334} rx={5} fill="#c9a27a" />
        <Tap label={`Add a bead to ${PLACES[place].toLowerCase()}`} onTap={() => add(place)}><rect x={x(place) - gap / 2} y={50} width={gap} height={350} fill="transparent" /></Tap>
        {Array.from({ length: count }, (_, i) => <Tap key={i} label={`Take a bead from ${PLACES[place].toLowerCase()}`} onTap={() => { playTick(); setBeads(beads.map((n, p) => p === place ? n - 1 : n)); }}><rect className="ml-appear" x={x(place) - Math.min(46, gap * 0.42)} y={366 - i * 35} width={Math.min(92, gap * 0.84)} height={33} rx={16} fill={[GOLD, BLUE, CORAL, GREEN][place % 4]} stroke={INK} strokeWidth={1.5} /></Tap>)}
        <Words x={x(place)} y={30} size={places > 6 ? 16 : 21}>{PLACES[place]}</Words><Words x={x(place)} y={455} size={32}>{shown || step > 0 || value !== data.n ? count : ''}</Words></g>)}
      <Words x={500} y={498} size={24} colour={GREEN}>{shown || step > 1 || value !== data.n ? `${indian(value)}  ·  ${inWords(value)}` : 'Tap a rod to add a bead. Tap a bead to take it off.'}</Words>
    </Sheet>;
  },
});

const cards = tool<{ n: number }>({
  id: 'cards', name: 'Number cards', category: 'place', grades: [3, 7],
  make: (grade, rng) => {
    const places = [2, 2, 2, 2, 3, 4, 5, 6][grade], n = between(10 ** (places - 1), 10 ** places - 1, rng), parts = expanded(n), hide = between(0, parts.length - 1, rng);
    if (grade > 3 && parts.length > 1 && rng() < 0.5) return { ask: `${indian(n)} = ${parts.map((part, i) => i === hide ? '?' : indian(part)).join(' + ')}`, answer: String(parts[hide]), hint: 'Which part of the number is missing?', steps: ['Slide the cards apart.', `The missing part is ${indian(parts[hide])}.`], data: { n } };
    return { ask: `${parts.map(indian).join(' + ')} = ?`, answer: String(n), hint: 'Slide the cards on top of each other, biggest at the back.', steps: ['Slide the cards together.', `${indian(n)}. We say ${inWords(n)}.`], data: { n } };
  },
  View: ({ q: { data, ask }, step }) => {
    const parts = expanded(data.n), digit = Math.min(88, 860 / String(data.n).length), whole = !ask.endsWith('= ?');
    const right = 500 + String(data.n).length * digit / 2, stacked = () => parts.map((_, id) => ({ id, x: right, y: 130 })), apart = () => parts.map((_, id) => ({ id, x: Math.min(960, Math.max(String(parts[id]).length * digit + 24, 330 + id * (600 / parts.length))), y: 100 + id * Math.min(96, 330 / Math.max(1, parts.length - 1)) }));
    const [things, setThings] = useState<Thing[]>(() => whole ? stacked() : apart());
    useSteps(step, (now) => { if (now === 1) setThings(whole ? apart() : stacked()); });
    return <Sheet label="Cards that slide together to make a number">
      {things.map(({ id, x, y }) => { const text = String(parts[id]); return <Movable key={id} x={x} y={y} label={`${text} card`} onMove={(to) => setThings((all) => moveTo(all, id, to))}><rect x={-text.length * digit - 8} y={-46} width={text.length * digit + 16} height={92} rx={12} fill={['#fbe7e2', '#e5eff8', '#fdf3da', '#e2f1e7', '#eee6f8', '#f3efe2'][id % 6]} stroke={INK} strokeWidth={3} />{text.split('').map((d, i) => <Words key={i} x={(i - text.length + 0.5) * digit} y={3} size={digit * 0.8}>{d}</Words>)}</Movable>; })}
      <SheetButton x={410} y={485} w={160} onTap={() => setThings(stacked())}>Together</SheetButton><SheetButton x={590} y={485} w={160} onTap={() => setThings(apart())}>Apart</SheetButton>
    </Sheet>;
  },
});

export const ARITHMETIC_TOOLS = [tenFrame, columns, arrays, sharing, dice];
export const PLACE_TOOLS = [placeValue, abacus, cards];
