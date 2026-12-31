import { useState } from 'react';
import { sample } from '../games/random';
import { between, choose } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, Sheet, SheetButton, sheetPoint, Tap, tool, useSteps, Words } from './kit';
import { Picture } from './pictures';

const TOPICS: [title: string, rows: [string, string][]][] = [['Favourite fruit', [['🥭', 'Mango'], ['🍌', 'Banana'], ['🍎', 'Apple'], ['🍇', 'Grapes'], ['🍉', 'Watermelon']]], ['How we come to school', [['🚌', 'Bus'], ['🚲', 'Cycle'], ['🚶', 'Walk'], ['🚗', 'Car'], ['🛺', 'Auto']]], ['Favourite pet', [['🐶', 'Dog'], ['🐱', 'Cat'], ['🐟', 'Fish'], ['🦜', 'Parrot'], ['🐰', 'Rabbit']]]];
const VIEWS = ['Tally', 'Pictures', 'Bars'];
const chart = tool<{ title: string; rows: [string, string][]; counts: number[]; view: number }>({
  id: 'chart', name: 'Tally, pictures and bars', category: 'data', grades: [2, 7],
  make: (grade, rng) => {
    const [title, all] = TOPICS[between(0, TOPICS.length - 1, rng)], rows = all.slice(0, grade < 4 ? 3 : 5), counts = rows.map(() => between(1, grade < 4 ? 8 : 12, rng)), view = between(0, 2, rng), [a, b] = sample(rows.map((_, i) => i), 2, rng).sort((m, n) => counts[n] - counts[m]), data = { title, rows, counts, view }, name = (i: number) => rows[i][1].toLowerCase();
    const kind = grade < 3 ? 0 : grade < 4 ? between(0, 1, rng) : between(1, 2, rng);
    if (kind === 1) return { ask: `How many more chose ${name(a)} than ${name(b)}?`, answer: String(counts[a] - counts[b]), hint: 'Find both numbers, then take away.', steps: [`${rows[a][1]}: ${counts[a]}. ${rows[b][1]}: ${counts[b]}.`, `${counts[a]} − ${counts[b]} = ${counts[a] - counts[b]}`], data };
    if (kind === 2) return { ask: 'How many children were asked altogether?', answer: String(counts.reduce((s, n) => s + n, 0)), hint: 'Add every row.', steps: [counts.join(' + '), `= ${counts.reduce((s, n) => s + n, 0)} children`], data };
    return { ask: `How many children chose ${name(a)}?`, answer: String(counts[a]), hint: `Look at the ${name(a)} row.`, steps: [`Find ${name(a)}.`, `${counts[a]} children chose it.`], data };
  },
  View: ({ q: { data }, step }) => {
    const [counts, setCounts] = useState(data.counts), [view, setView] = useState(data.view), high = 370 / data.rows.length, x = 230;
    const add = (i: number, by: number) => setCounts(counts.map((n, k) => k === i ? Math.max(0, Math.min(12, n + by)) : n));
    return <Sheet label={`${data.title}: ${data.rows.map(([, name], i) => `${name} ${counts[i]}`).join(', ')}`}>
      <Words x={24} y={32} at="start" size={28}>{data.title}</Words>{VIEWS.map((name, i) => <SheetButton key={name} x={710 + i * 116} y={32} w={108} on={i === view} onTap={() => setView(i)}>{name}</SheetButton>)}
      {data.rows.map(([picture, name], i) => { const y = 76 + i * high, mid = y + high / 2, n = counts[i]; return <g key={name}><rect x={16} y={y + 3} width={968} height={high - 6} rx={14} fill={i % 2 ? '#fff' : '#f3f7f0'} /><g transform={`translate(52 ${mid})`}><Picture size={40}>{picture}</Picture></g><Words x={84} y={mid} at="start" size={21}>{name}</Words>
        {view === 0 ? Array.from({ length: n }, (_, k) => { const group = Math.floor(k / 5), cross = k % 5 === 4, sx = x + group * 108 + (k % 5) * 19; return <path key={k} d={cross ? `M${x + group * 108 - 10} ${mid + 19} L${x + group * 108 + 68} ${mid - 19}` : `M${sx} ${mid - 21} V${mid + 21}`} stroke={INK} strokeWidth={6} strokeLinecap="round" />; })
          : view === 1 ? Array.from({ length: n }, (_, k) => <g key={k} transform={`translate(${x + 14 + k * 48} ${mid})`}><Picture size={Math.min(38, high * 0.6)}>{picture}</Picture></g>) : <rect className="ml-bar" x={x - 10} y={y + 12} width={n * 48} height={high - 24} rx={7} fill={[GOLD, BLUE, CORAL, GREEN, '#a07bd0'][i]} />}
        <SheetButton x={868} y={mid} w={50} label={`One less ${name}`} onTap={() => add(i, -1)}>−</SheetButton><SheetButton x={928} y={mid} w={50} label={`One more ${name}`} onTap={() => add(i, 1)}>+</SheetButton>{step > 0 && <Words x={826} y={mid} size={26} colour={CORAL}>{n}</Words>}</g>; })}
      {view === 2 && <g>{Array.from({ length: 13 }, (_, n) => <g key={n}><path d={`M${x - 10 + n * 48} 72 V450`} stroke={LINE} strokeWidth={n ? 1.5 : 4} /><Words x={x - 10 + n * 48} y={470} size={20}>{n}</Words></g>)}</g>}<Words x={500} y={501} size={19} bold={false}>Ask your own class and press + for each answer.</Words>
    </Sheet>;
  },
});

const plot = tool<{ x: number; y: number; low: number }>({
  id: 'plot', name: 'Coordinates', category: 'data', grades: [5, 7],
  make: (grade, rng) => {
    const low = grade === 7 && rng() < 0.6 ? -6 : 0, x = between(low, low ? 6 : 10, rng), y = between(low ? -5 : 0, low ? 5 : 10, rng), text = (a: number, b: number) => `(${a}, ${b})`.replace(/-/g, '−'), answer = text(x, y);
    return { ask: 'What are the coordinates of the star?', answer, choices: choose(answer, [text(y, x), text(x + 1, y), text(x, y - 1), text(-x, y), text(x + 1, y + 1)], rng), hint: 'Go along first, then up or down.', steps: [`Go along to ${x}.`.replace('-', '−'), `Go ${y < 0 ? 'down' : 'up'} to ${y}. The star is at ${answer}.`.replace(/-/g, '−')], data: { x, y, low } };
  },
  View: ({ q: { data }, step }) => {
    const { low } = data, span = low ? 12 : 10, size = low ? 38 : 43, left = 50, bottom = low ? 249 + 6 * size - 0 : 472, px = (n: number) => left + (n - low) * size, py = (n: number) => bottom - (n - (low ? -6 : 0)) * size;
    const [points, setPoints] = useState<{ x: number; y: number }[]>([]), [joined, setJoined] = useState(false);
    const put = (event: React.PointerEvent<SVGGElement>) => { const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY), x = Math.round((p.x - left) / size) + low, y = Math.round((bottom - p.y) / size) + (low ? -6 : 0); if (x < low || y < (low ? -6 : 0) || x > low + span || y > (low ? 6 : 10)) return; const at = points.findIndex((one) => one.x === x && one.y === y); setPoints(at >= 0 ? points.filter((_, i) => i !== at) : [...points, { x, y }].slice(-12)); };
    return <Sheet label="Coordinate grid">
      <g className="ml-tap" onPointerDown={(event) => { if (!event.button) put(event); }}><rect x={20} y={0} width={560} height={520} fill="transparent" />{Array.from({ length: span + 1 }, (_, i) => i + low).map((n) => <g key={n}><path d={`M${px(n)} ${py(low ? 6 : 10)} V${py(low ? -6 : 0)} M${px(low)} ${py(n)} H${px(low + span)}`} stroke={n ? LINE : INK} strokeWidth={n ? 1.5 : 5} /><Words x={px(n) - (low && !n ? 13 : 0)} y={py(0) + 20} size={18}>{n < 0 ? `−${-n}` : n}</Words>{n !== 0 && <Words x={px(0) - 18} y={py(n)} size={18}>{n < 0 ? `−${-n}` : n}</Words>}</g>)}
        {step > 0 && <path className="ml-draw" pathLength={1} d={`M${px(0)} ${py(0)} H${px(data.x)}${step > 1 ? ` V${py(data.y)}` : ''}`} fill="none" stroke={CORAL} strokeWidth={6} />}<g transform={`translate(${px(data.x)} ${py(data.y)})`}><Picture size={36}>⭐</Picture></g>
        {joined && points.length > 1 && <polyline points={points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')} fill="none" stroke={GREEN} strokeWidth={4} />}{points.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r={10} fill={BLUE} stroke="#fff" strokeWidth={3} />)}</g>
      <Words x={800} y={50} size={24}>Tap the grid to add points</Words>{points.map((p, i) => <Words key={i} x={715 + i % 2 * 170} y={100 + Math.floor(i / 2) * 42} size={25} colour={BLUE}>{`(${p.x}, ${p.y})`.replace(/-/g, '−')}</Words>)}
      <SheetButton x={720} y={410} w={150} on={joined} onTap={() => setJoined(!joined)}>Join them</SheetButton><SheetButton x={885} y={410} w={150} onTap={() => setPoints([])}>Clear</SheetButton>
    </Sheet>;
  },
});

const graph = tool<{ m: number; c: number; x: number }>({
  id: 'graph', name: 'Rule graphs', category: 'data', grades: [6, 7],
  make: (_grade, rng) => { const m = between(2, 4, rng), c = between(1, 5, rng), x = between(2, 5, rng), y = m * x + c; return { ask: `The rule is: multiply by ${m}, then add ${c}. What do you get for ${x}?`, answer: String(y), hint: `Work out ${m} × ${x} first.`, steps: [`${m} × ${x} = ${m * x}`, `${m * x} + ${c} = ${y}. Find it on the line.`], data: { m, c, x } }; },
  View: ({ q: { data }, step }) => {
    const [m, setM] = useState(data.m), [c, setC] = useState(data.c), [x, setX] = useState(data.x), px = (n: number) => 60 + n * 74, py = (n: number) => 468 - n * 17.6, y = m * x + c, open = step > 1 || m !== data.m || c !== data.c || x !== data.x, last = m ? Math.min(6, (25 - c) / m) : 6;
    useSteps(step, () => setX(data.x));
    return <Sheet label={`Graph of ${m} times a number, add ${c}`}>
      {Array.from({ length: 7 }, (_, n) => <g key={n}><path d={`M${px(n)} ${py(25)} V${py(0)}`} stroke={n ? LINE : INK} strokeWidth={n ? 1.5 : 5} /><Words x={px(n)} y={492} size={21}>{n}</Words></g>)}{Array.from({ length: 6 }, (_, i) => i * 5).map((n) => <g key={n}><path d={`M${px(0)} ${py(n)} H${px(6)}`} stroke={n ? LINE : INK} strokeWidth={n ? 1.5 : 5} /><Words x={36} y={py(n)} size={20}>{n}</Words></g>)}
      <path d={`M${px(0)} ${py(c)} L${px(last)} ${py(m * last + c)}`} stroke={BLUE} strokeWidth={6} strokeLinecap="round" />{Array.from({ length: 7 }, (_, n) => n).filter((n) => m * n + c <= 25).map((n) => <circle key={n} cx={px(n)} cy={py(m * n + c)} r={8} fill={BLUE} />)}
      {y <= 25 && <g>{open && <path d={`M${px(x)} ${py(0)} V${py(y)} H${px(0)}`} fill="none" stroke={CORAL} strokeWidth={4} strokeDasharray="9 7" />}<Movable x={px(x)} y={py(y)} label={`Point at ${x}`} quick onMove={(to) => { const n = Math.max(0, Math.min(6, Math.round((to.x - 60) / 74))); if (m * n + c <= 25) setX(n); }}><circle r={34} fill="transparent" /><circle r={15} fill={CORAL} stroke="#fff" strokeWidth={4} /></Movable></g>}
      {([['Multiply by', m, setM, 5], ['Then add', c, setC, 8]] as const).map(([name, value, set, max], i) => <g key={name}><Words x={655} y={50 + i * 70} size={24} at="start">{name}</Words><SheetButton x={838} y={50 + i * 70} w={52} label={`${name} less`} onTap={() => set(Math.max(0, value - 1))}>−</SheetButton><Words x={890} y={51 + i * 70} size={32}>{value}</Words><SheetButton x={942} y={50 + i * 70} w={52} label={`${name} more`} onTap={() => set(Math.min(max, value + 1))}>+</SheetButton></g>)}
      <Words x={700} y={200} size={22}>Number</Words><Words x={870} y={200} size={22}>Answer</Words>{Array.from({ length: 7 }, (_, n) => <Tap key={n} label={`Show ${n}`} on={n === x} onTap={() => { if (m * n + c <= 25) setX(n); }}><rect x={630} y={218 + n * 40} width={320} height={37} rx={9} fill={n === x ? '#fbe8bd' : '#fff'} stroke={LINE} /><Words x={700} y={237 + n * 40} size={23}>{n}</Words><Words x={870} y={237 + n * 40} size={23} colour={BLUE}>{n === data.x && !open ? '?' : m * n + c}</Words></Tap>)}
    </Sheet>;
  },
});

export const DATA_TOOLS = [chart, plot, graph];
