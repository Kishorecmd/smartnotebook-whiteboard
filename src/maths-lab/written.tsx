import { useState } from 'react';
import { say } from '../games/feedback';
import { between, digitsOf, expanded, indian, inWords, longDivide, longMultiply, type DivideStep, type TimesStep } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, PALE, Sheet, SheetButton, Tap, tool, useSteps, Words } from './kit';

const TABLES: Record<number, number[]> = { 4: [2, 3, 4, 5, 10], 5: [2, 3, 4, 5, 6, 7, 8, 9, 10], 6: [3, 4, 6, 7, 8, 9, 11, 12], 7: [6, 7, 8, 9, 11, 12] };
const tables = tool<{ a: number; b: number }>({
  id: 'tables', name: 'Times tables', category: 'arithmetic', grades: [4, 7],
  make: (grade, rng) => {
    const list = TABLES[grade], a = list[between(0, list.length - 1, rng)], b = between(2, 10, rng), total = a * b, data = { a, b };
    if (grade > 4 && rng() < 0.4) return { ask: `${a} × ? = ${total}`, answer: String(b), hint: `Say the ${a} times table until you reach ${total}.`, steps: [`Count in ${a}s: ${Array.from({ length: b }, (_, i) => (i + 1) * a).join(', ')}.`, `That is ${b} jumps, so ${a} × ${b} = ${total}.`], data };
    return { ask: `${a} × ${b} = ?`, answer: String(total), hint: b > 5 ? `Start from ${a} × 5 = ${a * 5}.` : `Count in ${a}s.`,
      steps: b > 5 ? [`${a} × 5 = ${a * 5}`, `${a} × ${b - 5} = ${a * (b - 5)}`, `${a * 5} + ${a * (b - 5)} = ${total}`] : [`Count in ${a}s: ${Array.from({ length: b }, (_, i) => (i + 1) * a).join(', ')}.`, `${a} × ${b} = ${total}`], data };
  },
  View: ({ q, step, shown }) => {
    // A missing number is found by opening rows, so none of them may point to it.
    const { a, b } = q.data, missing = q.ask.includes('× ?'), [table, setTable] = useState(a), [open, setOpen] = useState<number[]>(() => missing ? [] : Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => n !== b)), [row, setRow] = useState(missing ? 1 : b), given = shown || step >= q.steps.length;
    const secret = (n: number) => !missing && table === a && n === b && !given && !open.includes(b);
    const pick = (n: number) => { setRow(n); setOpen(open.includes(n) ? open.filter((m) => m !== n) : [...open, n]); if (!open.includes(n)) say(`${inWords(table)} times ${inWords(n)} is ${inWords(table * n)}`); };
    return <Sheet label={`${table} times table`}>
      {Array.from({ length: 11 }, (_, i) => i + 2).map((n, i) => <SheetButton key={n} x={56 + i * 88.5} y={34} w={80} label={`${n} times table`} on={n === table} onTap={() => { setTable(n); setOpen(n === a ? missing ? [] : open.filter((m) => m !== b) : Array.from({ length: 10 }, (_, k) => k + 1)); }}>{String(n)}</SheetButton>)}
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n, i) => { const x = 16 + Math.floor(i / 5) * 292, y = 74 + i % 5 * 74, on = n === row, hide = secret(n) || !open.includes(n) && !(table === a && n === b && given); return <Tap key={n} label={`${table} times ${n}`} on={on} onTap={() => pick(n)}><rect x={x} y={y} width={284} height={68} rx={16} fill={on ? '#fbe8bd' : '#fff'} stroke={LINE} strokeWidth={2} /><Words x={x + 20} y={y + 35} at="start" size={31}>{`${table} × ${n} = ${hide ? '?' : table * n}`}</Words></Tap>; })}
      <g>{Array.from({ length: row * table }, (_, i) => { const gap = Math.min(30, 370 / Math.max(table, 1), 330 / row); return <circle key={i} cx={790 - (table - 1) * gap / 2 + i % table * gap} cy={250 - (row - 1) * gap / 2 + Math.floor(i / table) * gap} r={gap * 0.38} fill={Math.floor(i / table) < 5 ? GOLD : BLUE} />; })}</g>
      <Words x={790} y={450} size={22}>{secret(row) ? `Rows of ${table}` : `${row} ${row === 1 ? 'row' : 'rows'} of ${table}`}</Words>
      <SheetButton x={100} y={483} w={168} onTap={() => setOpen(Array.from({ length: 10 }, (_, i) => i + 1))}>Show all</SheetButton><SheetButton x={282} y={483} w={168} onTap={() => setOpen([])}>Hide all</SheetButton><SheetButton x={476} y={483} w={190} onTap={() => say(Array.from({ length: 10 }, (_, i) => `${table} times ${i + 1} is ${table * (i + 1)}`).join('. '))}>Say the table</SheetButton>
    </Sheet>;
  },
});

const times = tool<{ a: number; b: number; plan: TimesStep[] }>({
  id: 'longtimes', name: 'Long multiplication', category: 'arithmetic', grades: [5, 7],
  make: (grade, rng) => {
    const a = grade === 7 ? between(112, 989, rng) : between(12, 98, rng), b = grade === 5 ? between(3, 9, rng) : between(1, 9, rng) * 10 + between(1, 9, rng), plan = longMultiply(a, b);
    return { ask: `${a} × ${b} = ?`, answer: String(a * b), hint: b < 10 ? 'Multiply the ones first, then the tens.' : 'Multiply by the ones, then by the tens. Then add the two rows.', steps: plan.map((one) => one.say), data: { a, b, plan } };
  },
  View: ({ q: { data: { a, b, plan } }, step, shown }) => {
    const now = shown ? plan[plan.length - 1] : plan[step - 1], [seen, setSeen] = useState<string[]>([]), x = (place: number) => 948 - place * 54, wide = expanded(a), high = expanded(b), two = high.length > 1;
    // Small parts keep enough room for their label.
    const share = (parts: number[], room: number) => { const raw = parts.map((n) => 0.6 + n / Math.max(...parts)), sum = raw.reduce((s, n) => s + n, 0); return raw.map((n) => n / sum * room); };
    const across = share(wide, 480), down = share(high, two ? 330 : 190), row = (digits: number[], y: number, colour: string) => digits.map((digit, i) => <Words key={i} x={x(i)} y={y} size={44} colour={colour}>{digit}</Words>);
    return <Sheet label={`${a} times ${b}, in parts and written down`}>
      {wide.map((n, i) => <Words key={i} x={110 + across.slice(0, i).reduce((s, w) => s + w, 0) + across[i] / 2} y={36} size={28}>{n}</Words>)}
      {high.map((m, r) => { const y = 64 + down.slice(0, r).reduce((s, h) => s + h, 0); return <g key={r}><Words x={62} y={y + down[r] / 2} size={28}>{m}</Words>{wide.map((n, i) => { const left = 110 + across.slice(0, i).reduce((s, w) => s + w, 0), key = `${r},${i}`, open = shown || step >= plan.length || seen.includes(key); return <Tap key={i} label={`${n} times ${m}`} on={open} onTap={() => setSeen(open ? seen.filter((one) => one !== key) : [...seen, key])}><rect x={left} y={y} width={across[i]} height={down[r]} fill={[['#fbe8bd', '#dcebf7', '#fbe0da'], ['#e2f1e7', '#eee6f8', '#f3efe2']][r][i]} stroke={INK} strokeWidth={3} /><Words x={left + across[i] / 2} y={y + down[r] / 2 - (open ? 14 : 0)} size={22}>{`${n} × ${m}`}</Words>{open && <Words x={left + across[i] / 2} y={y + down[r] / 2 + 20} size={26} colour={GREEN}>{indian(n * m)}</Words>}</Tap>; })}</g>; })}
      <Words x={350} y={two ? 430 : 300} size={20} bold={false}>Tap each part to work it out, then add the parts.</Words>
      <rect x={640} y={10} width={350} height={496} rx={20} fill="#fff" stroke={LINE} strokeWidth={2} />
      {now?.carry && <Words x={x(now.carry.place)} y={44} size={27} colour={CORAL}>{now.carry.n}</Words>}{row(digitsOf(a), 92, INK)}{row(digitsOf(b), 152, INK)}<Words x={x(Math.max(String(a).length, 2)) - 4} y={152} size={38}>×</Words>
      <path d="M668 186 H976" stroke={INK} strokeWidth={4} />{now?.rows.map((digits, r) => <g key={r}>{row(digits, 226 + r * 60, two ? BLUE : GREEN)}</g>)}{two && now?.total && <g><Words x={680} y={286} size={36}>+</Words><path d="M668 320 H976" stroke={INK} strokeWidth={4} />{row(digitsOf(a * b), 360, GREEN)}<path d="M668 396 H976" stroke={INK} strokeWidth={4} /></g>}
      <Words x={815} y={460} size={20} bold={false}>{step || shown ? '' : 'Press Next step to write it.'}</Words>
    </Sheet>;
  },
});

const divide = tool<{ n: number; by: number; plan: DivideStep[] }>({
  id: 'longdivide', name: 'Long division', category: 'arithmetic', grades: [5, 7],
  make: (grade, rng) => {
    const by = grade === 7 && rng() < 0.5 ? between(11, 25, rng) : between(2, 9, rng), top = grade === 5 ? 99 : grade === 6 || by > 9 ? 999 : 9999, rest = rng() < 0.4 ? between(1, by - 1, rng) : 0;
    const n = between(Math.ceil((top + 1) / 10 / by) + 1, Math.floor((top - rest) / by), rng) * by + rest, plan = longDivide(n, by);
    return { ask: rest ? `${indian(n)} ÷ ${by}. How much is left over?` : `${indian(n)} ÷ ${by} = ?`, answer: String(rest || n / by), hint: 'Divide, multiply, take away, bring down. Then start again.', steps: [...plan.map((one) => one.say), `${indian(n)} ÷ ${by} = ${indian(Math.floor(n / by))}${rest ? ` with ${rest} left over` : ''}`], data: { n, by, plan } };
  },
  View: ({ q: { data: { n, by, plan } }, step, shown }) => {
    const now = shown ? plan[plan.length - 1] : plan[Math.min(step, plan.length) - 1], digits = String(n).split(''), left = 610, x = (col: number) => left + col * 62, [open, setOpen] = useState<number[]>([]);
    // The table row that matters is the one whose number has just been taken away.
    const last = now?.top.filter((one) => one !== null).slice(-1)[0];
    useSteps(step, () => setOpen(Array.from({ length: 9 }, (_, i) => i + 1)));
    return <Sheet label={`${n} divided by ${by}, written down`}>
      <rect x={16} y={10} width={330} height={500} rx={20} fill={PALE} /><Words x={181} y={38} size={24}>{`The ${by} times table`}</Words>
      {Array.from({ length: 9 }, (_, i) => i + 1).map((m, i) => { const on = open.includes(m); return <Tap key={m} label={`${by} times ${m}`} on={on} onTap={() => setOpen(on ? open.filter((k) => k !== m) : [...open, m])}><rect x={32} y={62 + i * 49} width={298} height={45} rx={12} fill={m === last ? GOLD : '#fff'} stroke={LINE} strokeWidth={2} /><Words x={181} y={85 + i * 49} size={26}>{`${by} × ${m} = ${on ? by * m : '?'}`}</Words></Tap>; })}
      <path d={`M${left - 36} 134 V78 H${x(digits.length - 1) + 40}`} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" /><Words x={left - 52} y={108} at="end" size={42}>{by}</Words>
      {digits.map((digit, i) => <Words key={i} x={x(i)} y={108} size={42}>{digit}</Words>)}{now?.top.map((digit, i) => digit !== null && <Words key={i} x={x(i)} y={46} size={42} colour={GREEN}>{digit}</Words>)}
      {now?.lines.map(({ n: value, col, take }, i) => { const text = String(value), y = 156 + i * 45; return <g key={i} className="ml-appear">{text.split('').map((digit, k) => <Words key={k} x={x(col - text.length + 1 + k)} y={y} size={37} colour={take ? CORAL : INK}>{digit}</Words>)}{take && <><Words x={x(col - text.length) + 18} y={y} size={32} colour={CORAL}>−</Words><path d={`M${x(col - text.length + 1) - 26} ${y + 22} H${x(col) + 28}`} stroke={INK} strokeWidth={3} /></>}</g>; })}
      {!now && <Words x={690} y={260} size={20} bold={false}>Press Next step to write it.</Words>}
    </Sheet>;
  },
});

export const WRITTEN_TOOLS = [tables, times, divide];
