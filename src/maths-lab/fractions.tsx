import { useState } from 'react';
import { between, choose, commonParts, fractionText, simplest, type Fraction } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, PALE, Sheet, SheetButton, Tap, tool, useSteps, Words } from './kit';

const Written = ({ x, y, of: [top, bottom], size = 44, colour = INK }: { x: number; y: number; of: Fraction; size?: number; colour?: string }) => <g><Words x={x} y={y - size * 0.62} size={size} colour={colour}>{top}</Words><path d={`M${x - size * 0.5} ${y} H${x + size * 0.5}`} stroke={colour} strokeWidth={size * 0.09} /><Words x={x} y={y + size * 0.66} size={size} colour={colour}>{bottom}</Words></g>;
const wedge = (i: number, parts: number, r: number) => {
  if (parts === 1) return `M0 ${-r} A${r} ${r} 0 1 1 -0.01 ${-r} Z`;
  const p = (k: number) => { const a = k / parts * Math.PI * 2 - Math.PI / 2; return `${Math.cos(a) * r} ${Math.sin(a) * r}`; };
  return `M0 0 L${p(i)} A${r} ${r} 0 ${parts === 1 ? 1 : 0} 1 ${p(i + 1)} Z`;
};
const parts = (rng: () => number, grade: number) => between(2, grade < 5 ? 4 : 8, rng);

const SHAPES = ['Pizza', 'Cake', 'Chocolate'];
const pieces = tool<{ kind: number; of: Fraction }>({
  id: 'pieces', name: 'Pizza, cake, chocolate', category: 'fractions', grades: [3, 6],
  make: (grade, rng) => {
    const bottom = parts(rng, grade), top = between(1, bottom - 1, rng), kind = between(0, 2, rng), name = SHAPES[kind].toLowerCase(), answer = fractionText([top, bottom]);
    return { ask: `${top} of ${bottom} equal pieces of ${name} ${top === 1 ? 'is' : 'are'} on the plate. What fraction is that?`, answer, choices: choose(answer, [`${bottom - top}/${bottom}`, `${bottom}/${top}`, `${top}/${bottom + 1}`, `${top}/${bottom - top + 1}`, `1/${bottom + 1}`].filter((f) => f !== answer), rng),
      hint: 'The bottom number is how many equal pieces the whole has.', steps: [`The whole has ${bottom} equal pieces, so the bottom number is ${bottom}.`, `${top} on the plate, so the top number is ${top}.`], data: { kind, of: [top, bottom] } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [kind, setKind] = useState(data.kind), [cut, setCut] = useState(data.of[1]);
    const homes = (n: number, taken: number) => Array.from({ length: n }, (_, i) => ({ x: i < taken ? 730 : 230, y: 215 }));
    const [at, setAt] = useState(() => homes(data.of[1], data.of[0])), taken = at.filter((one) => one.x > 480).length, changed = cut !== data.of[1] || taken !== data.of[0];
    const recut = (n: number) => { setCut(n); setAt(homes(n, 0)); };
    return <Sheet label={`${cut} equal pieces, ${taken} on the plate`}>
      <circle cx={230} cy={215} r={182} fill="none" stroke={LINE} strokeWidth={3} strokeDasharray="9 9" /><circle cx={730} cy={215} r={196} fill="#fff" stroke={BLUE} strokeWidth={7} />
      {at.map((spot, i) => <Movable key={`${cut}-${i}`} x={spot.x} y={spot.y} label={`Piece ${i + 1} of ${cut}`} onMove={(to) => setAt((all) => all.map((one, k) => k === i ? to : one))} onDrop={(to) => { const angle = (i + 0.5) / cut * Math.PI * 2 - Math.PI / 2, middle = to.x + (kind < 2 ? Math.cos(angle) * 90 : 0); setAt((all) => all.map((one, k) => k === i ? { x: middle > 480 ? 730 : 230, y: 215 } : one)); }}
        onTap={() => setAt((all) => all.map((one, k) => k === i ? { x: one.x > 480 ? 230 : 730, y: 215 } : one))}>
        {kind < 2 ? <><path d={wedge(i, cut, 172)} fill={kind ? '#f7c6d0' : '#f4c155'} stroke={kind ? '#b3546c' : '#b4682a'} strokeWidth={5} strokeLinejoin="round" />{(() => { const a = (i + 0.5) / cut * Math.PI * 2 - Math.PI / 2; return <><circle cx={Math.cos(a) * 112} cy={Math.sin(a) * 112} r={15} fill={kind ? '#d6324f' : '#c8432f'} />{!kind && cut < 7 && <circle cx={Math.cos(a) * 60} cy={Math.sin(a) * 60} r={10} fill="#4d8a4a" />}</>; })()}</>
          : <rect x={-160 + i * 320 / cut} y={-85} width={320 / cut} height={170} rx={7} fill="#7a4a2b" stroke="#4e2c17" strokeWidth={5} />}
      </Movable>)}
      <Words x={480} y={60} size={20} bold={false}>Drag or tap</Words>
      {SHAPES.map((name, i) => <SheetButton key={name} x={95 + i * 132} y={470} w={124} on={kind === i} onTap={() => setKind(i)}>{name}</SheetButton>)}
      <Words x={505} y={470} size={22}>Cut into</Words><SheetButton x={585} y={470} w={52} label="Fewer pieces" onTap={() => cut > 1 && recut(cut - 1)}>−</SheetButton><Words x={637} y={471} size={30}>{cut}</Words><SheetButton x={689} y={470} w={52} label="More pieces" onTap={() => cut < 12 && recut(cut + 1)}>+</SheetButton>
      {(shown || step > 0 || changed) && <Written x={960} y={215} of={[shown || step > 1 || changed ? taken : 0, cut]} size={46} colour={GREEN} />}
    </Sheet>;
  },
});

const wall = tool<{ of: Fraction; into: number }>({
  id: 'wall', name: 'Fraction wall', category: 'fractions', grades: [4, 7],
  make: (grade, rng) => {
    const pairs: [number, number][] = grade < 5 ? [[2, 4], [2, 6], [2, 8], [3, 6], [4, 8]] : [[2, 6], [2, 10], [3, 6], [3, 9], [4, 8], [5, 10], [4, 12], [6, 12], [3, 12], [2, 12]], [bottom, into] = pairs[between(0, pairs.length - 1, rng)], top = between(1, bottom - 1, rng), times = into / bottom;
    return { ask: `${top}/${bottom} = ?/${into}`, answer: String(top * times), hint: `How many 1/${into} bricks are as long as ${top}/${bottom}?`, steps: [`Colour ${top}/${bottom}.`, `Each 1/${bottom} is ${times} bricks of 1/${into}.`, `${top} × ${times} = ${top * times}, so ${top}/${bottom} = ${top * times}/${into}`], data: { of: [top, bottom], into } };
  },
  View: ({ q: { data }, step }) => {
    const rows = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12], [lit, setLit] = useState<Record<number, number>>({});
    useSteps(step, (now) => { if (now === 1) setLit({ [data.of[1]]: data.of[0] }); else setLit((all) => ({ ...all, [data.into]: data.of[0] * data.into / data.of[1] })); });
    const longest = Object.entries(lit).reduce((most, [n, k]) => Math.max(most, k / Number(n)), 0);
    return <Sheet label="Fraction wall">
      {rows.map((n, r) => Array.from({ length: n }, (_, i) => { const on = i < (lit[n] ?? 0), x = 30 + i * 940 / n, y = 14 + r * 45; return <Tap key={`${n}-${i}`} label={`${i + 1} of ${n}`} on={on} onTap={() => setLit({ ...lit, [n]: lit[n] === i + 1 ? i : i + 1 })}><rect x={x} y={y} width={940 / n} height={43} rx={6} fill={on ? [GOLD, BLUE, CORAL, GREEN][r % 4] : '#fff'} stroke={INK} strokeWidth={2} /><Words x={x + 470 / n} y={y + 23} size={19} colour={on && r % 4 ? '#fff' : INK}>{n === 1 ? '1 whole' : `1/${n}`}</Words></Tap>; }))}
      {longest > 0 && <path d={`M${30 + longest * 940} 6 V470`} stroke={CORAL} strokeWidth={4} strokeDasharray="10 7" />}
      <Words x={440} y={493} size={24} colour={GREEN}>{Object.entries(lit).filter(([, k]) => k).map(([n, k]) => `${k}/${n}`).join(Object.entries(lit).filter(([, k]) => k).every(([n, k]) => k / Number(n) === longest) ? '  =  ' : '   and   ')}</Words><SheetButton x={920} y={492} w={100} onTap={() => setLit({})}>Clear</SheetButton>
    </Sheet>;
  },
});

const joining = tool<{ a: Fraction; b: Fraction; common: number; plus: boolean }>({
  id: 'joining', name: 'Add and take away fractions', category: 'fractions', grades: [5, 7],
  make: (grade, rng) => {
    let a: Fraction, b: Fraction; const plus = rng() < 0.6;
    do { const d = between(2, 8, rng), e = grade === 5 ? d : [2, 3, 4, 5, 6, 8][between(0, 5, rng)]; a = [between(1, d - 1, rng), d]; b = [between(1, e - 1, rng), e]; } while (commonParts(a[1], b[1]) > 24 || a[0] / a[1] + b[0] / b[1] > 1 || (!plus && a[0] / a[1] <= b[0] / b[1]) || (grade > 5 && a[1] === b[1]));
    const common = commonParts(a[1], b[1]), top = a[0] * common / a[1], low = b[0] * common / b[1], total = plus ? top + low : top - low, best = simplest([total, common]), answer = fractionText(best), sign = plus ? '+' : '−';
    return { ask: `${fractionText(a)} ${sign} ${fractionText(b)} = ?`, answer, choices: choose(answer, [`${plus ? a[0] + b[0] : Math.abs(a[0] - b[0]) || 1}/${a[1] + b[1]}`, fractionText(simplest([Math.min(common, total + 1), common])), fractionText(simplest([Math.max(1, total - 1), common])), `${total}/${common + 1}`], rng),
      hint: a[1] === b[1] ? 'The pieces are the same size, so just count them.' : `Cut both into pieces of the same size. Try 1/${common}.`,
      steps: [a[1] === b[1] ? `Both are in pieces of 1/${common}.` : `${fractionText(a)} = ${top}/${common} and ${fractionText(b)} = ${low}/${common}`, `${top}/${common} ${sign} ${low}/${common} = ${total}/${common}`, ...(best[1] !== common ? [`In its simplest form that is ${answer}.`] : [])], data: { a, b, common, plus } };
  },
  View: ({ q: { data: { a, b, common, plus } }, step, shown }) => {
    const top = a[0] * common / a[1], low = b[0] * common / b[1], cut = step > 0 || shown, done = step > 1 || shown;
    const Bar = ({ y, n, d, colour, name }: { y: number; n: number; d: number; colour: string; name: Fraction }) => <g>{Array.from({ length: d }, (_, i) => <rect key={i} x={170 + i * 780 / d} y={y} width={780 / d} height={86} fill={i < n ? colour : '#fff'} stroke={INK} strokeWidth={3} />)}<Written x={90} y={y + 43} of={name} size={36} /></g>;
    return <Sheet label="Fraction bars">
      <Bar y={20} n={cut ? top : a[0]} d={cut ? common : a[1]} colour={GOLD} name={cut ? [top, common] : a} /><Words x={90} y={138} size={40} colour={CORAL}>{plus ? '+' : '−'}</Words><Bar y={165} n={cut ? low : b[0]} d={cut ? common : b[1]} colour={BLUE} name={cut ? [low, common] : b} />
      {done && <g className="ml-appear"><path d="M30 290 H970" stroke={INK} strokeWidth={4} />{Array.from({ length: common }, (_, i) => { const kept = plus ? i < top + low : i < top - low, gone = !plus && i >= top - low && i < top; return <g key={i}><rect x={170 + i * 780 / common} y={330} width={780 / common} height={86} fill={kept ? plus && i >= top ? BLUE : GOLD : '#fff'} stroke={INK} strokeWidth={3} />{gone && <path d={`M${176 + i * 780 / common} 336 L${164 + (i + 1) * 780 / common} 410`} stroke={CORAL} strokeWidth={5} />}</g>; })}<Written x={90} y={373} of={[plus ? top + low : top - low, common]} size={36} colour={GREEN} /></g>}
      <rect x={170} y={460} width={780} height={12} rx={6} fill={PALE} /><Words x={560} y={496} size={20} bold={false}>Each bar is one whole.</Words>
    </Sheet>;
  },
});

const percent = tool<{ n: number }>({
  id: 'percent', name: 'Decimals and percentages', category: 'fractions', grades: [6, 7],
  make: (grade, rng) => {
    const n = between(1, 19, rng) * (rng() < 0.5 ? 5 : 1), wanted = grade === 6 ? 0 : between(0, 1, rng);
    return wanted ? { ask: `${n} of the 100 squares are coloured. What percentage is that?`, answer: String(n), hint: 'Per cent means out of 100.', steps: [`${n} out of 100 is ${n}/100.`, `${n}/100 = ${n}%`], data: { n } }
      : { ask: `${n} of the 100 squares are coloured. Write that as a decimal.`, answer: String(n / 100), hint: 'Each full column is one tenth. Each small square is one hundredth.', steps: [`${Math.floor(n / 10)} tenths and ${n % 10} hundredths.`, `${n}/100 = ${(n / 100).toFixed(2)}`], data: { n } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [n, setN] = useState(data.n), open = shown || step > 1 || n !== data.n, best = simplest([n, 100]);
    return <Sheet label={`${n} of 100 squares coloured`}>
      {Array.from({ length: 100 }, (_, i) => <Tap key={i} label={`Colour ${i + 1}`} on={i < n} onTap={() => setN(n === i + 1 ? i : i + 1)}><rect x={30 + Math.floor(i / 10) * 46} y={20 + i % 10 * 46} width={46} height={46} fill={i < n ? GREEN : '#fff'} stroke={INK} strokeWidth={1.5} /></Tap>)}
      <rect x={30} y={20} width={460} height={460} fill="none" stroke={INK} strokeWidth={4} />
      <Words x={740} y={50} size={24}>Fraction</Words><Words x={740} y={94} size={40} colour={GREEN}>{open || step ? `${n}/100${best[1] !== 100 && n ? ` = ${fractionText(best)}` : ''}` : '?'}</Words>
      <Words x={740} y={185} size={24}>Decimal</Words><Words x={740} y={229} size={40} colour={BLUE}>{open ? (n / 100).toFixed(2) : '?'}</Words>
      <Words x={740} y={320} size={24}>Percentage</Words><Words x={740} y={364} size={40} colour={CORAL}>{open ? `${n}%` : '?'}</Words>
      {[10, 25, 50, 75].map((value, i) => <SheetButton key={value} x={590 + i * 100} y={450} w={90} onTap={() => setN(value)}>{`${value}%`}</SheetButton>)}
    </Sheet>;
  },
});

export const FRACTION_TOOLS = [pieces, wall, joining, percent];
