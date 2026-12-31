import { useState } from 'react';
import { useClassroomWeather } from './weather';
import { playRight, playTryAgain } from '../games/feedback';
import { sample } from '../games/random';
import { between, CASH, cashFor, choose, clockText, DAYS, MONTHS, timeInWords } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, PALE, Sheet, SheetButton, sheetPoint, Tap, tool, useSteps, Words, type Thing } from './kit';
import { Picture } from './pictures';

/* Balance */

const LOADS: [picture: string, name: string, grams: number][] = [['🥭', 'mango', 300], ['🍌', 'banana', 150], ['📕', 'book', 450], ['✏️', 'pencil', 50], ['🍍', 'pineapple', 900], ['🥥', 'coconut', 700], ['🍎', 'apple', 200], ['⚽', 'ball', 400]];
const WEIGHTS = [500, 200, 200, 100, 50];
const balance = tool<{ a: number; b: number | null }>({
  id: 'balance', name: 'Balance scale', category: 'measure', grades: [0, 5],
  make: (grade, rng) => {
    const [a, b] = sample(LOADS.map((_, i) => i), 2, rng), one = LOADS[a], two = LOADS[b];
    if (grade < 4) { const heavy = one[2] > two[2] ? one : two; return { ask: 'Which one is heavier?', answer: heavy[1], choices: [one[1], two[1]], hint: 'The heavier side goes down.', steps: ['Look at which pan is lower.', `The ${heavy[1]} is heavier.`], data: { a, b } }; }
    return { ask: `How many grams does the ${one[1]} weigh?`, answer: String(one[2]), hint: 'Put weights on the empty pan until both sides are level.', steps: [`Try ${cashFor(one[2] / 10).map((n) => n * 10).join(' + ')} grams.`, `Now it is level: ${one[2]} g.`], data: { a, b: null } };
  },
  View: ({ q: { data }, step }) => {
    const [things, setThings] = useState<(Thing & { on: boolean })[]>(() => WEIGHTS.map((_, id) => ({ id, on: false, x: 130 + id * 120, y: 470 })));
    const settle = (list: typeof things) => { let n = 0; return list.map((one) => one.on ? { ...one, x: 700 + (n % 3) * 62, y: -58 * Math.floor(n++ / 3) } : { ...one, x: 130 + one.id * 120, y: 470 }); };
    const placed = settle(things), left = LOADS[data.a][2], right = data.b !== null ? LOADS[data.b][2] : placed.filter((one) => one.on).reduce((s, one) => s + WEIGHTS[one.id], 0), tilt = Math.max(-13, Math.min(13, (right - left) / 28)), end = (side: number) => 145 + Math.sin(tilt * side * Math.PI / 180) * 260;
    const [held, setHeld] = useState<Thing | null>(null);
    useSteps(step, () => { if (data.b !== null) return; let need = left; setThings((all) => settle(all.map((one) => { const on = need >= WEIGHTS[one.id]; if (on) need -= WEIGHTS[one.id]; return { ...one, on }; }))); });
    const Pan = ({ x, y }: { x: number; y: number }) => <g className="ml-swing" style={{ transform: `translate(${x}px, ${y}px)` }}><path d="M0 0 L-105 150 M0 0 L105 150" stroke={INK} strokeWidth={3} /><path d="M-118 150 H118 Q90 196 0 196 Q-90 196 -118 150 Z" fill={GOLD} stroke={INK} strokeWidth={4} /></g>;
    return <Sheet label={right === left ? 'The scale is level' : `The ${right > left ? 'right' : 'left'} side is lower`}>
      <path d="M500 130 V395 M390 400 H610" stroke={INK} strokeWidth={16} strokeLinecap="round" /><g className="ml-swing" style={{ transform: `translate(500px, 145px) rotate(${tilt}deg)` }}><path d="M-262 0 H262" stroke={INK} strokeWidth={12} strokeLinecap="round" /></g><circle cx={500} cy={140} r={17} fill={CORAL} />
      <Pan x={240} y={end(-1)} /><Pan x={760} y={end(1)} />
      <g className="ml-swing" style={{ transform: `translate(240px, ${end(-1) + 106}px)` }}><Picture size={92}>{LOADS[data.a][0]}</Picture></g>
      {data.b !== null ? <g className="ml-swing" style={{ transform: `translate(760px, ${end(1) + 106}px)` }}><Picture size={92}>{LOADS[data.b][0]}</Picture></g> : <>
        {placed.map((one) => { const at = held?.id === one.id ? held : one.on ? { x: one.x, y: end(1) + 122 + one.y } : one; return <Movable key={one.id} x={at.x} y={at.y} label={`${WEIGHTS[one.id]} gram weight`} onMove={(to) => setHeld({ id: one.id, ...to })} onDrop={(to) => { setHeld(null); setThings((all) => settle(all.map((t) => t.id === one.id ? { ...t, on: to.x > 600 && to.y < 425 } : t))); }} onTap={() => setThings((all) => settle(all.map((t) => t.id === one.id ? { ...t, on: !t.on } : t)))}><rect x={-29} y={-25} width={58} height={50} rx={9} fill={BLUE} stroke={INK} strokeWidth={3} /><Words x={0} y={1} size={20} colour="#fff">{WEIGHTS[one.id]}</Words></Movable>; })}
        <Words x={860} y={470} size={26}>{right === left ? 'Level!' : `${right} g`}</Words></>}
    </Sheet>;
  },
});

/* Jug and thermometer share a level that slides */

function Level({ x, w, top, bottom, value, max, by, colour, change, label }: { x: number; w: number; top: number; bottom: number; value: number; max: number; by: number; colour: string; change: (value: number) => void; label: string }) {
  const y = bottom - (bottom - top) * value / max, set = (event: React.PointerEvent<SVGGElement>) => { const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY); change(Math.max(0, Math.min(max, Math.round((bottom - p.y) / (bottom - top) * max / by) * by))); };
  return <g className="ml-tap" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); set(event); }} onPointerMove={(event) => { if (event.buttons) set(event); }}
    onKeyDown={(event) => { const way = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0; if (way) { event.preventDefault(); change(Math.max(0, Math.min(max, value + way * by))); } }}>
    <rect x={x - 24} y={top - 14} width={w + 48} height={bottom - top + 28} fill="transparent" /><rect x={x} y={y} width={w} height={bottom - y} fill={colour} /><path d={`M${x} ${y} h${w}`} stroke={INK} strokeWidth={3} /></g>;
}
const jug = tool<{ ml: number; max: number; by: number }>({
  id: 'jug', name: 'Measuring jug', category: 'measure', grades: [3, 7],
  make: (grade, rng) => {
    const max = grade < 5 ? 1000 : 2000, by = grade < 5 ? 100 : 50, ml = between(2, max / by - 1, rng) * by, litres = ml / 1000;
    if (grade > 5 && rng() < 0.5) return { ask: `The jug holds ${ml} ml. How many litres is that?`, answer: String(litres), hint: '1 litre is 1000 ml.', steps: ['Divide by 1000.', `${ml} ml = ${litres} litres`], data: { ml, max, by } };
    return { ask: 'How many millilitres of water are in the jug?', answer: String(ml), hint: `Each small line is ${by} ml.`, steps: ['Read the line level with the top of the water.', `There are ${ml} ml.`], data: { ml, max, by } };
  },
  View: ({ q: { data: { ml, max, by } }, step, shown }) => {
    const [level, setLevel] = useState(ml), y = (n: number) => 460 - 400 * n / max, open = shown || step > 1 || level !== ml;
    return <Sheet label="Measuring jug">
      <Level x={204} w={272} top={60} bottom={460} value={level} max={max} by={by} colour="#9dd0ee" change={setLevel} label="Water in millilitres" />
      <path d="M200 40 V440 Q200 464 224 464 H456 Q480 464 480 440 V40 M480 120 C590 120 590 330 480 330" fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
      {Array.from({ length: max / by }, (_, i) => (i + 1) * by).map((n) => { const big = n % (max / 10) === 0, half = n % (max / 2) === 0; return <g key={n} pointerEvents="none"><path d={`M204 ${y(n)} h${half ? 72 : big ? 52 : 30}`} stroke={INK} strokeWidth={big ? 4 : 2} />{(max === 1000 ? n % 200 === 0 : n % 200 === 0) && <Words x={286} y={y(n)} at="start" size={22}>{n % 1000 === 0 ? `${n / 1000} litre${n > 1000 ? 's' : ''}` : n}</Words>}</g>; })}
      <Words x={775} y={60} size={26}>Pour in or out</Words>{[-250, -100, 100, 250].filter((n) => n % by === 0 || by === 50).map((n, i, all) => <SheetButton key={n} x={775 + (i - (all.length - 1) / 2) * 104} y={120} w={96} label={`${n > 0 ? 'Pour in' : 'Pour out'} ${Math.abs(n)} millilitres`} onTap={() => setLevel(Math.max(0, Math.min(max, level + n)))}>{n > 0 ? `+${n}` : `−${-n}`}</SheetButton>)}
      <Words x={775} y={230} size={44} colour={BLUE}>{open ? `${level} ml` : ''}</Words><Words x={775} y={285} size={30} colour={GREEN}>{open ? `${level / 1000} litres` : ''}</Words><Words x={775} y={370} size={20} bold={false}>You can also slide the water up and down.</Words>
    </Sheet>;
  },
});
const thermometer = tool<{ t: number; by: number }>({
  id: 'thermometer', name: 'Thermometer', category: 'measure', grades: [1, 6],
  make: (grade, rng) => {
    if (grade < 3) { const hot = rng() < 0.5; return { ask: 'Is this hot or cold?', answer: hot ? 'Hot' : 'Cold', choices: ['Hot', 'Cold'], hint: 'The red line climbs when it is hot.', steps: ['Look how high the red line is.', hot ? 'It is high, so it is hot.' : 'It is low, so it is cold.'], data: { t: hot ? between(35, 42, rng) : between(2, 10, rng), by: 1 } }; }
    const by = grade < 5 ? 5 : 1, t = between(1, Math.floor(48 / by), rng) * by; return { ask: 'What temperature does it show, in °C?', answer: String(t), hint: by === 5 ? 'Each number is 10 more. The line between is 5.' : 'Find the nearest number below, then count up.', steps: ['Read the line level with the top of the red.', `It is ${t}°C.`], data: { t, by } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [t, setT] = useState(data.t), weather = useClassroomWeather(), y = (n: number) => 410 - n * 7.2, open = shown || step > 1 || t !== data.t;
    return <Sheet label="Thermometer">
      <rect x={270} y={22} width={60} height={400} rx={30} fill="#fff" stroke={INK} strokeWidth={6} /><circle cx={300} cy={440} r={52} fill={CORAL} stroke={INK} strokeWidth={6} />
      <Level x={284} w={32} top={50} bottom={410} value={t} max={50} by={data.by} colour={CORAL} change={setT} label="Temperature in degrees Celsius" />
      {Array.from({ length: 51 }, (_, n) => <path key={n} d={`M338 ${y(n)} h${n % 10 === 0 ? 36 : n % 5 === 0 ? 24 : 13}`} stroke={INK} strokeWidth={n % 5 ? 1.5 : 4} />)}{[0, 10, 20, 30, 40, 50].map((n) => <Words key={n} x={386} y={y(n)} at="start" size={25}>{n}</Words>)}
      <Words x={720} y={120} size={58} colour={CORAL}>{open ? `${t}°C` : ''}</Words><g transform="translate(720 230)"><Picture size={92}>{t > 32 ? '☀️' : t > 18 ? '🌤️' : t > 8 ? '🧥' : '❄️'}</Picture></g><Words x={720} y={315} size={25}>{open ? t > 32 ? 'Hot' : t > 18 ? 'Warm' : t > 8 ? 'Cool' : 'Cold' : ''}</Words>
      {weather !== null ? <SheetButton x={720} y={410} w={330} onTap={() => setT(Math.max(0, Math.min(50, Math.round(weather))))}>{`Show outside now: ${Math.round(weather)}°C`}</SheetButton> : <Words x={720} y={410} size={20} bold={false}>Slide the red line up and down.</Words>}
    </Sheet>;
  },
});

const LONG: [string, number, string][] = [['pencil', 7, GOLD], ['crayon', 5, CORAL], ['ribbon', 11, '#c56fb1'], ['stick', 9, '#9a6b3f'], ['straw', 13, BLUE], ['leaf', 6, GREEN]];
const tape = tool<{ which: number; cm: number; from: number; half: boolean }>({
  id: 'tape', name: 'Measure length', category: 'measure', grades: [2, 6],
  make: (grade, rng) => {
    const which = between(0, LONG.length - 1, rng), half = grade > 4 && rng() < 0.5, cm = LONG[which][1] + (half ? 0.5 : 0), from = grade > 3 ? between(1, 5, rng) : 0;
    return { ask: `How long is the ${LONG[which][0]}, in cm?`, answer: String(cm), hint: from ? 'It does not start at 0. Slide it to 0, or count the spaces.' : 'Start at 0 and read the number at the other end.', steps: [from ? 'Slide it so it starts at 0.' : 'It starts at 0.', `It ends at ${cm}, so it is ${cm} cm long.`], data: { which, cm, from, half } };
  },
  View: ({ q: { data }, step }) => {
    const cm = 48, at = (n: number) => 52 + n * cm, [x, setX] = useState(at(data.from)), [rows, setRows] = useState<number[]>([]), [name, , colour] = LONG[data.which];
    useSteps(step, () => setX(at(0)));
    return <Sheet label={`A ${name} on a ruler`}>
      <rect x={30} y={240} width={940} height={110} rx={10} fill="#fbe8bd" stroke={INK} strokeWidth={4} />{Array.from({ length: 181 }, (_, i) => <path key={i} d={`M${at(i / 10)} 242 v${i % 10 === 0 ? 40 : i % 5 === 0 ? 27 : 14}`} stroke={INK} strokeWidth={i % 10 ? 1.3 : 3} />)}{Array.from({ length: 19 }, (_, i) => <Words key={i} x={at(i)} y={305} size={24}>{i}</Words>)}<Words x={930} y={335} size={17} bold={false}>cm</Words>
      <Movable x={x} y={200} label={name} quick onMove={(to) => setX(Math.max(at(0), Math.min(at(18 - data.cm), to.x)))} onDrop={(to) => setX(at(Math.round(Math.max(0, Math.min(18 - data.cm, (to.x - 52) / cm)))))}><rect y={-34} width={data.cm * cm} height={64} rx={name === 'leaf' ? 32 : 12} fill={colour} stroke={INK} strokeWidth={4} />{name === 'pencil' && <path d={`M${data.cm * cm - 44} -34 L${data.cm * cm} -2 L${data.cm * cm - 44} 30 Z`} fill="#f7e3c3" stroke={INK} strokeWidth={4} />}<Words x={data.cm * cm / 2} y={-1} size={24}>{name}</Words></Movable>
      <Words x={215} y={60} size={22}>Measure with cubes</Words>{rows.map((_, i) => <rect key={i} className="ml-appear" x={at(i)} y={104} width={cm} height={44} rx={6} fill={BLUE} stroke="#fff" strokeWidth={2} />)}<SheetButton x={400} y={60} w={100} onTap={() => setRows(rows.length < 18 ? [...rows, 1] : rows)}>Add 1</SheetButton><SheetButton x={510} y={60} w={100} onTap={() => setRows([])}>Clear</SheetButton><Words x={620} y={61} size={26}>{rows.length ? `${rows.length} cubes` : ''}</Words>
      <Words x={500} y={420} size={21} bold={false}>{`Slide the ${name} along the ruler.`}</Words>
    </Sheet>;
  },
});

/* Clock and calendar */

const clock = tool<{ start: number; lasts: number }>({
  id: 'clock', name: 'Teaching clock', category: 'everyday', grades: [2, 7],
  make: (grade, rng) => {
    const by = grade < 4 ? 30 : grade < 5 ? 15 : 5, start = between(1, 11, rng) * 60 + between(0, 60 / (grade === 2 ? 60 : by) - 1, rng) * (grade === 2 ? 60 : by);
    if (grade > 4 && rng() < 0.6) { const lasts = between(3, 14, rng) * 5, end = start + lasts, toHour = 60 - start % 60, steps = lasts > toHour ? [`${toHour} minutes takes us to ${clockText(start + toHour)}.`, `${lasts - toHour} more minutes: ${clockText(end)}.`] : [`Count on ${lasts} minutes from ${clockText(start)}.`, `It finishes at ${clockText(end)}.`]; return { ask: `A lesson starts at ${clockText(start)} and lasts ${lasts} minutes. When does it finish?`, answer: clockText(end), choices: choose(clockText(end), [end + 10, end - 10, end + 60, end - 5, end + 5].map(clockText), rng), hint: 'Jump to the next hour first.', steps, data: { start, lasts } }; }
    const minute = start % 60; return { ask: 'What time is it?', answer: clockText(start), choices: choose(clockText(start), [start + 60, start - 60, start + 30, (Math.floor(minute / 5) || 12) * 60 + Math.floor(start / 60) * 5 % 60, start + 5].map(clockText), rng), hint: 'The short hand shows the hour. The long hand shows the minutes.', steps: [`The long hand shows ${minute} minutes.`, `It is ${clockText(start)}. We say ${timeInWords(start)}.`], data: { start, lasts: 0 } };
  },
  View: ({ q: { data }, step, shown, grade }) => {
    const [time, setTime] = useState(data.start), by = grade < 4 ? 5 : 1, open = shown || step > 1 || time !== data.start;
    useSteps(step, (now) => { if (data.lasts) { const hour = 60 - data.start % 60; setTime(now === 1 && data.lasts > hour ? data.start + hour : data.start + data.lasts); } });
    const drag = (long: boolean) => (p: { x: number; y: number }) => { const angle = (Math.atan2(p.y - 255, p.x - 290) * 180 / Math.PI + 450) % 360; setTime((now) => { const old = ((now % 720) + 720) % 720; if (!long) return Math.floor(angle / 30) * 60 + old % 60; const minute = Math.round(angle / 6 / by) * by % 60, was = old % 60; return (old - was + minute + (was > 45 && minute < 15 ? 60 : was < 15 && minute > 45 ? -60 : 0) + 720) % 720; }); };
    const tip = (angle: number, r: number) => ({ x: 290 + Math.sin(angle * Math.PI / 180) * r, y: 255 - Math.cos(angle * Math.PI / 180) * r }), hour = tip(time / 2, 118), minute = tip(time % 60 * 6, 182);
    return <Sheet label={open ? `Clock showing ${clockText(time)}` : 'A clock'}>
      <circle cx={290} cy={255} r={238} fill="#fff" stroke={INK} strokeWidth={10} />{Array.from({ length: 60 }, (_, i) => { const a = tip(i * 6, 226), b = tip(i * 6, i % 5 ? 216 : 206); return <path key={i} d={`M${a.x} ${a.y} L${b.x} ${b.y}`} stroke={INK} strokeWidth={i % 5 ? 2 : 6} />; })}{Array.from({ length: 12 }, (_, i) => { const p = tip((i + 1) * 30, 176); return <Words key={i} x={p.x} y={p.y} size={34}>{i + 1}</Words>; })}
      <path d={`M290 255 L${hour.x} ${hour.y}`} stroke={CORAL} strokeWidth={15} strokeLinecap="round" /><path d={`M290 255 L${minute.x} ${minute.y}`} stroke={BLUE} strokeWidth={9} strokeLinecap="round" /><circle cx={290} cy={255} r={13} fill={INK} />
      <Movable quick {...hour} label="Hour hand" onMove={drag(false)}><circle r={30} fill={CORAL} opacity={0.25} /></Movable><Movable quick {...minute} label="Minute hand" onMove={drag(true)}><circle r={30} fill={BLUE} opacity={0.25} /></Movable>
      <Words x={775} y={95} size={78} colour={GREEN}>{open ? clockText(time) : '?'}</Words><Words x={775} y={165} size={24}>{open ? timeInWords(time) : ''}</Words>
      {[5, 15, 30, 60].map((n, i) => <SheetButton key={n} x={685 + i % 2 * 180} y={245 + Math.floor(i / 2) * 60} w={168} onTap={() => setTime(time + n)}>{n === 60 ? '+1 hour' : `+${n} minutes`}</SheetButton>)}<SheetButton x={775} y={375} w={260} onTap={() => { const now = new Date(); setTime((now.getHours() * 60 + now.getMinutes()) % 720); }}>Show the time now</SheetButton><Words x={775} y={450} size={20} bold={false}>Drag the round ends of the hands.</Words>
    </Sheet>;
  },
});

const calendar = tool<{ year: number; month: number; lit: number[] }>({
  id: 'calendar', name: 'Calendar', category: 'everyday', grades: [2, 6],
  make: (grade, rng) => {
    const now = new Date(), year = now.getFullYear(), month = now.getMonth(), size = new Date(year, month + 1, 0).getDate(), day = (n: number) => DAYS[new Date(year, month, n).getDay()], kind = grade < 4 ? 0 : between(0, 2, rng);
    if (kind === 1) { const from = between(1, size - 14, rng), by = between(3, 13, rng); return { ask: `How many days is it from ${from} ${MONTHS[month]} to ${from + by} ${MONTHS[month]}?`, answer: String(by), hint: 'Do not count the first day.', steps: [`Start on ${from} and jump.`, `${from + by} − ${from} = ${by} days`], data: { year, month, lit: [from, from + by] } }; }
    if (kind === 2) { const which = between(0, 6, rng), dates = Array.from({ length: size }, (_, i) => i + 1).filter((n) => new Date(year, month, n).getDay() === which); return { ask: `How many ${DAYS[which]}s are there in ${MONTHS[month]}?`, answer: String(dates.length), hint: `Look down the ${DAYS[which]} column.`, steps: [`${DAYS[which]}s: ${dates.join(', ')}`, `There are ${dates.length}.`], data: { year, month, lit: dates } }; }
    const n = between(1, size, rng), answer = day(n); return { ask: `What day of the week is ${n} ${MONTHS[month]}?`, answer, choices: choose(answer, DAYS, rng), hint: `Find ${n}, then look at the top of the column.`, steps: [`Find ${n}.`, `It is a ${answer}.`], data: { year, month, lit: [n] } };
  },
  View: ({ q: { data }, step }) => {
    const [at, setAt] = useState({ year: data.year, month: data.month }), [lit, setLit] = useState<number[]>([]), today = new Date(), first = new Date(at.year, at.month, 1).getDay(), size = new Date(at.year, at.month + 1, 0).getDate();
    useSteps(step, () => { setAt({ year: data.year, month: data.month }); setLit(data.lit); });
    const go = (by: number) => { const next = new Date(at.year, at.month + by, 1); setAt({ year: next.getFullYear(), month: next.getMonth() }); setLit([]); };
    return <Sheet label={`${MONTHS[at.month]} ${at.year}`}>
      <SheetButton x={80} y={34} w={120} label="Month before" onTap={() => go(-1)}>Before</SheetButton><Words x={500} y={34} size={36}>{`${MONTHS[at.month]} ${at.year}`}</Words><SheetButton x={920} y={34} w={120} label="Next month" onTap={() => go(1)}>Next</SheetButton>
      {DAYS.map((name, i) => <Words key={name} x={90 + i * 136.5} y={88} size={21} colour={i ? INK : CORAL}>{name}</Words>)}
      {Array.from({ length: size }, (_, i) => i + 1).map((n) => { const k = first + n - 1, x = 24 + k % 7 * 136.5, y = 108 + Math.floor(k / 7) * 67, on = lit.includes(n), isToday = n === today.getDate() && at.month === today.getMonth() && at.year === today.getFullYear(); return <Tap key={n} label={`${n} ${MONTHS[at.month]}${isToday ? ', today' : ''}`} on={on} onTap={() => setLit(on ? lit.filter((m) => m !== n) : [...lit, n])}><rect x={x} y={y} width={131} height={62} rx={11} fill={on ? GOLD : '#fff'} stroke={isToday ? GREEN : LINE} strokeWidth={isToday ? 6 : 2} /><Words x={x + 65} y={y + (isToday ? 25 : 32)} size={28}>{n}</Words>{isToday && <Words x={x + 65} y={y + 48} size={14} colour={GREEN}>today</Words>}</Tap>; })}
    </Sheet>;
  },
});

/* Classroom shop */

const SHOP: [picture: string, name: string, price: number][] = [['✏️', 'Pencil', 5], ['📕', 'Notebook', 25], ['🍎', 'Apple', 15], ['🧃', 'Juice', 20], ['🧽', 'Eraser', 3], ['📏', 'Ruler', 10], ['🍌', 'Banana', 8], ['🎨', 'Paints', 45], ['⚽', 'Ball', 60], ['🥭', 'Mango', 30]];
const total = (basket: number[]) => basket.reduce((sum, i) => sum + SHOP[i][2], 0);
const Cash = ({ value }: { value: number }) => value >= 10 && value !== 10 ? <g><rect x={-46} y={-24} width={92} height={48} rx={6} fill={{ 20: '#d8e27a', 50: '#7fd0e0', 100: '#c5a7e0', 200: '#f7c35c', 500: '#c9c5b5' }[value]} stroke={INK} strokeWidth={2.5} /><Words x={0} y={1} size={22}>{`₹${value}`}</Words></g>
  : <g><circle r={27} fill={value === 10 ? '#e7c26a' : '#d5dadd'} stroke={INK} strokeWidth={2.5} />{value === 10 && <circle r={18} fill="#dfe3e5" />}<Words x={0} y={1} size={18}>{`₹${value}`}</Words></g>;
const shop = tool<{ basket: number[]; note: number }>({
  id: 'shop', name: 'Classroom shop', category: 'everyday', grades: [2, 7],
  make: (grade, rng) => {
    const cheap = SHOP.map((_, i) => i).filter((i) => SHOP[i][2] <= (grade < 3 ? 10 : grade === 3 ? 30 : 60)), basket = sample(cheap, grade < 3 ? 2 : grade < 5 ? 2 : 3, rng), sum = total(basket), names = basket.map((i) => `${SHOP[i][1]} ₹${SHOP[i][2]}`), listed = names.join(' + ');
    if (grade > 3 && rng() < 0.5) { const note = [50, 100, 200, 500].find((n) => n > sum)!; return { ask: `You buy ${names.join(' and ')}. You pay with ₹${note}. How much change do you get?`, answer: String(note - sum), hint: 'First find the total. Then count up to what you paid.', steps: [`${listed} = ₹${sum}`, `₹${note} − ₹${sum} = ₹${note - sum}`, `The change could be ${cashFor(note - sum).map((n) => `₹${n}`).join(' + ')}.`], data: { basket, note } }; }
    return { ask: `You buy ${names.join(' and ')}. How much is that altogether?`, answer: String(sum), hint: 'Add the biggest price first.', steps: [`${[...basket].sort((a, b) => SHOP[b][2] - SHOP[a][2]).map((i) => SHOP[i][2]).join(' + ')} = ${sum}`, `You could pay with ${cashFor(sum).map((n) => `₹${n}`).join(' + ')}.`], data: { basket, note: 0 } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [basket, setBasket] = useState(data.basket), [paid, setPaid] = useState<number[]>(data.note ? [data.note] : []), [done, setDone] = useState(false), sum = total(basket), given = paid.reduce((s, n) => s + n, 0), own = basket !== data.basket, open = own || shown || step > 0 || done;
    useSteps(step, (now) => { if (now > 1 && !data.note) setPaid(cashFor(total(data.basket))); if (now > 1 && data.note) setDone(true); });
    const buy = (i: number) => { if (basket.length < 8) { setDone(false); setBasket([...basket, i]); } }, change = given - sum;
    return <Sheet label="Shop with a basket and Indian money">
      {SHOP.map(([picture, name, price], i) => <Tap key={name} label={`Buy ${name}, ${price} rupees`} onTap={() => buy(i)}><rect x={16 + i % 5 * 122} y={12 + Math.floor(i / 5) * 118} width={116} height={112} rx={16} fill="#fff" stroke={LINE} strokeWidth={2} /><g transform={`translate(${74 + i % 5 * 122} ${52 + Math.floor(i / 5) * 118})`}><Picture size={48}>{picture}</Picture></g><Words x={74 + i % 5 * 122} y={106 + Math.floor(i / 5) * 118} size={22} colour={GREEN}>{`₹${price}`}</Words></Tap>)}
      <rect x={16} y={262} width={604} height={104} rx={18} fill="#fbe8bd" /><Words x={36} y={284} size={18} at="start">Basket: tap to put back</Words>{basket.map((item, i) => <Tap key={i} label={`Put back ${SHOP[item][1]}`} onTap={() => { setDone(false); setBasket(basket.filter((_, k) => k !== i)); }}><circle cx={62 + i * 72} cy={328} r={32} fill="transparent" /><g transform={`translate(${62 + i * 72} 330)`}><Picture size={46}>{SHOP[item][0]}</Picture></g></Tap>)}
      <rect x={636} y={12} width={350} height={354} rx={20} fill="#fff" stroke={LINE} strokeWidth={2} /><Words x={660} y={46} size={26} at="start">Total</Words><Words x={962} y={46} size={34} at="end" colour={CORAL}>{open ? `₹${sum}` : '?'}</Words><Words x={660} y={96} size={26} at="start">You pay</Words><Words x={962} y={96} size={34} at="end" colour={BLUE}>{`₹${given}`}</Words>
      {paid.slice(-9).map((value, i) => <Tap key={i} label={`Take back ${value} rupees`} onTap={() => { setDone(false); setPaid(paid.filter((_, k) => k !== paid.length - paid.slice(-9).length + i)); }}><g transform={`translate(${704 + i % 3 * 108} ${152 + Math.floor(i / 3) * 56})`}><Cash value={value} /></g></Tap>)}
      <SheetButton x={730} y={334} w={150} on onTap={() => { setDone(true); if (change >= 0) playRight(); else playTryAgain(); }}>Pay</SheetButton><Words x={898} y={334} size={change < 0 ? 18 : 23} colour={GREEN}>{!done ? '' : change < 0 ? `₹${-change} more needed` : change ? `Change ₹${change}` : 'Exact money!'}</Words>
      <rect x={16} y={382} width={970} height={128} rx={18} fill={PALE} /><Words x={36} y={404} size={18} at="start">Your money: tap to pay</Words>{[...CASH].reverse().map((value, i) => <Tap key={value} label={`Pay ${value} rupees`} onTap={() => { if (paid.length < 9) { setDone(false); setPaid([...paid, value]); } }}><circle cx={72 + i * 107} cy={458} r={48} fill="transparent" /><g transform={`translate(${72 + i * 107} 458)`}><Cash value={value} /></g></Tap>)}
      {done && change > 0 && <Words x={960} y={404} size={18} at="end" colour={GREEN}>{`Change: ${cashFor(change).map((n) => `₹${n}`).join(' + ')}`}</Words>}
    </Sheet>;
  },
});

export const MEASURE_TOOLS = [balance, jug, thermometer, tape];
export const EVERYDAY_TOOLS = [shop, clock, calendar];
