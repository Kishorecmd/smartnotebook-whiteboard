import { useState } from 'react';
import { playRight, playTryAgain } from '../games/feedback';
import { sample, type Rng } from '../games/random';
import { between, indian, type Grade, type Question } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Sheet, SheetButton, tool, useSteps, Words } from './kit';
import { Picture } from './pictures';

type Op = '+' | '−' | '×' | '÷';
/** One bar of the picture. A part marked "?" is what the story asks for. */
interface Bar { parts: { size: number; text: string; tone: 0 | 1 | 2 }[]; whole?: string; name?: string }
interface Story { bars: Bar[]; op: Op; sum: string; picture: string; show?: { count: number; gone?: number }[] }

const NAMES = ['Anu', 'Ravi', 'Meena', 'Arjun', 'Fatima', 'Joseph', 'Kavya', 'Imran'];
const THINGS: [string, string][] = [['🥭', 'mangoes'], ['🖍️', 'crayons'], ['🌼', 'flowers'], ['⭐', 'stickers'], ['🍪', 'biscuits'], ['🥥', 'coconuts']];
type Maker = (grade: Grade, rng: Rng, names: string[], thing: [string, string]) => Question<Story>;
const part = (size: number, tone: 0 | 1 | 2, text = indian(size)) => ({ size, tone, text });
const top = (grade: Grade) => [10, 10, 10, 20, 100, 1000, 5000, 9999][grade];

const join: Maker = (grade, rng, [who, other], [picture, name]) => {
  const total = between(Math.max(5, Math.floor(top(grade) / 4)), top(grade), rng), b = between(2, Math.floor(total / 2), rng), a = total - b;
  return { ask: `${who} has ${indian(a)} ${name}. ${other} gives ${who} ${indian(b)} more. How many ${name} does ${who} have now?`, answer: String(total), hint: 'Are there more now, or fewer?', steps: ['More are coming, so we add.', `${indian(a)} + ${indian(b)} = ${indian(total)}`], data: { bars: [{ parts: [part(a, 0), part(b, 1)], whole: '?' }], op: '+', sum: `${indian(a)} + ${indian(b)}`, picture, show: total <= 20 ? [{ count: a }, { count: b }] : undefined } };
};
const take: Maker = (grade, rng, [who], [picture, name]) => {
  const a = between(Math.max(5, Math.floor(top(grade) / 4)), top(grade), rng), b = between(2, a - 2, rng);
  return { ask: `${who} has ${indian(a)} ${name} and gives away ${indian(b)}. How many are left?`, answer: String(a - b), hint: 'Are there more now, or fewer?', steps: ['Some go away, so we take away.', `${indian(a)} − ${indian(b)} = ${indian(a - b)}`], data: { bars: [{ parts: [part(a - b, 0, '?'), part(b, 2)], whole: indian(a) }], op: '−', sum: `${indian(a)} − ${indian(b)}`, picture, show: a <= 20 ? [{ count: a, gone: b }] : undefined } };
};
const compare: Maker = (grade, rng, [who, other], [picture, name]) => {
  const a = between(Math.max(6, Math.floor(top(grade) / 4)), top(grade), rng), b = between(2, a - 2, rng);
  return { ask: `${who} has ${indian(a)} ${name}. ${other} has ${indian(b)}. How many more does ${who} have?`, answer: String(a - b), hint: 'Put the two bars side by side. How big is the gap?', steps: ['We want the difference, so we take away.', `${indian(a)} − ${indian(b)} = ${indian(a - b)}`], data: { bars: [{ name: who, parts: [part(a, 0)] }, { name: other, parts: [part(b, 1), { ...part(a - b, 2, '?') }] }], op: '−', sum: `${indian(a)} − ${indian(b)}`, picture } };
};
const groups: Maker = (grade, rng, _names, [picture, name]) => {
  const n = between(2, grade < 5 ? 5 : 9, rng), m = grade < 5 ? between(2, 5, rng) : grade === 5 ? between(3, 10, rng) : between(12, 60, rng);
  return { ask: `There are ${n} baskets with ${m} ${name} in each. How many ${name} are there altogether?`, answer: String(n * m), hint: 'Every basket has the same number.', steps: ['The groups are equal, so we multiply.', `${n} × ${m} = ${indian(n * m)}`], data: { bars: [{ parts: Array.from({ length: n }, () => part(m, 0)), whole: '?' }], op: '×', sum: `${n} × ${m}`, picture } };
};
const share: Maker = (grade, rng, _names, [picture, name]) => {
  const n = between(2, grade < 5 ? 5 : 9, rng), m = grade < 5 ? between(2, 5, rng) : grade === 5 ? between(3, 10, rng) : between(12, 60, rng);
  return { ask: `${indian(n * m)} ${name} are shared equally into ${n} baskets. How many go in each basket?`, answer: String(m), hint: 'Every basket must get the same number.', steps: ['We share equally, so we divide.', `${indian(n * m)} ÷ ${n} = ${m}`], data: { bars: [{ parts: Array.from({ length: n }, () => part(m, 1, '?')), whole: indian(n * m) }], op: '÷', sum: `${indian(n * m)} ÷ ${n}`, picture } };
};
const change: Maker = (_grade, rng, [who]) => {
  const n = between(2, 6, rng), price = between(3, 15, rng) * 5, cost = n * price, note = [50, 100, 200, 500].find((one) => one > cost)!;
  return { ask: `${who} buys ${n} notebooks for ₹${price} each and pays with ₹${note}. How much change does ${who} get?`, answer: String(note - cost), hint: 'There are two sums. What do the notebooks cost altogether?', steps: ['First find the cost. The prices are equal, so we multiply.', `${n} × ₹${price} = ₹${cost}`, `Then take it away from ₹${note}: ₹${note} − ₹${cost} = ₹${note - cost}`], data: { bars: [{ parts: [...Array.from({ length: n }, () => part(price, 0, `₹${price}`)), part(note - cost, 2, '?')], whole: `₹${note}` }], op: '×', sum: `₹${note} − ${n} × ₹${price}`, picture: '📒' } };
};
const plants: Maker = (_grade, rng) => {
  const rows = between(3, 9, rng), each = between(6, 25, rng), all = rows * each, lost = between(3, Math.floor(all / 2), rng);
  return { ask: `A school garden has ${rows} rows with ${each} plants in each. ${lost} plants are sold. How many are left?`, answer: String(all - lost), hint: 'There are two sums. How many plants were there at first?', steps: ['First find all the plants. The rows are equal, so we multiply.', `${rows} × ${each} = ${all}`, `Then take away the ones sold: ${all} − ${lost} = ${all - lost}`], data: { bars: [{ parts: [part(all - lost, 0, '?'), part(lost, 2)], whole: `${rows} × ${each}` }], op: '×', sum: `${rows} × ${each} − ${lost}`, picture: '🌱' } };
};

const TONES = [GOLD, '#8fc1e8', '#f0a091'];
const stories = tool<Story>({
  id: 'stories', name: 'Story sums', category: 'arithmetic', grades: [2, 7],
  make: (grade, rng) => {
    const kinds = grade === 2 ? [join, take] : grade === 3 ? [join, take, compare] : grade < 6 ? [join, take, compare, groups, share] : [take, compare, groups, share, change, plants];
    return kinds[between(0, kinds.length - 1, rng)](grade, rng, sample(NAMES, 2, rng), THINGS[between(0, THINGS.length - 1, rng)]) as Question<Story>;
  },
  View: ({ q: { data, answer, steps }, step, shown, grade }) => {
    const [op, setOp] = useState<Op | null>(null), given = shown || step >= steps.length, money = data.sum.includes('₹');
    useSteps(step, () => setOp(data.op));
    const label = (text: string) => text === '?' && given ? `${money ? '₹' : ''}${indian(Number(answer))}` : text, two = data.bars.length > 1, ops: Op[] = grade < 4 ? ['+', '−'] : ['+', '−', '×', '÷'], good = op === data.op;
    return <Sheet label="The story as a picture">
      {data.bars.map((bar, r) => { const from = two ? 170 : 40, room = 960 - from, sum = bar.parts.reduce((s, one) => s + one.size, 0), least = Math.min(80, room / bar.parts.length), raw = bar.parts.map((one) => Math.max(least, one.size / sum * room)), fit = room / raw.reduce((s, n) => s + n, 0), widths = raw.map((n) => n * fit), y = two ? 60 + r * 120 : 105;
        // The gap between two bars has to line up with the longer one.
        return <g key={r}>{bar.name && <Words x={150} y={y + 42} at="end" size={26}>{bar.name}</Words>}{bar.whole && <><path d={`M${from} 92 V74 H${from + room} V92`} fill="none" stroke={INK} strokeWidth={4} /><rect x={from + room / 2 - 110} y={50} width={220} height={48} rx={14} fill="#fff" /><Words x={from + room / 2} y={75} size={36} colour={bar.whole === '?' ? CORAL : INK}>{label(bar.whole)}</Words></>}
          {bar.parts.map((one, i) => { const x = from + widths.slice(0, i).reduce((s, w) => s + w, 0), gap = two && one.tone === 2; return <g key={i}><rect x={x} y={y} width={widths[i]} height={84} fill={gap ? 'none' : TONES[one.tone]} stroke={gap ? CORAL : INK} strokeWidth={gap ? 4 : 3} strokeDasharray={gap ? '10 8' : undefined} /><Words x={x + widths[i] / 2} y={y + 43} size={one.text === '?' ? 40 : 30} colour={one.text === '?' ? given ? GREEN : '#a8331d' : INK}>{label(one.text)}</Words></g>; })}</g>; })}
      {data.show ? data.show.map(({ count, gone = 0 }, r) => Array.from({ length: count }, (_, i) => { const before = r ? data.show![0].count : 0, k = before + i, x = 70 + k % 10 * 92 + (data.show!.length > 1 && r ? 14 : 0), y = 235 + Math.floor(k / 10) * 62; return <g key={`${r}-${i}`} transform={`translate(${x} ${y})`} opacity={i >= count - gone ? 0.45 : 1}><Picture size={46}>{data.picture}</Picture>{i >= count - gone && <path d="M-24 22 L24 -22" stroke={CORAL} strokeWidth={5} />}{r === 1 && <path d="M-24 29 H24" stroke={BLUE} strokeWidth={4} />}</g>; }))
        : !two && <g transform="translate(500 265)"><Picture size={84}>{data.picture}</Picture></g>}
      <Words x={40} y={388} at="start" size={24}>{money || data.sum.split(' ').length > 3 ? 'Which sum comes first?' : 'Which sum fits the story?'}</Words>
      {ops.map((one, i) => <SheetButton key={one} x={430 + i * 100} y={388} w={88} label={{ '+': 'Add', '−': 'Take away', '×': 'Multiply', '÷': 'Divide' }[one]} on={op === one && good} onTap={() => { setOp(one); if (one === data.op) playRight(); else playTryAgain(); }}>{one}</SheetButton>)}
      <rect x={40} y={428} width={920} height={76} rx={18} fill="#fff" stroke={LINE} strokeWidth={2} /><Words x={500} y={467} size={op && !good ? 24 : 36} colour={op && !good ? CORAL : GREEN}>{!op ? '' : !good ? 'Look at the bar again. Which part are we looking for?' : `${data.sum} = ${given ? label('?') : '?'}`}</Words>
    </Sheet>;
  },
});

export const STORY_TOOLS = [stories];
