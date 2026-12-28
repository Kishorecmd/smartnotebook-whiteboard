import { useState } from 'react';
import { between, choose, indian, roundTo } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, PALE, Sheet, SheetButton, sheetPoint, tool, useSteps, Words } from './kit';

const rounding = tool<{ n: number; to: number }>({
  id: 'rounding', name: 'Rounding', category: 'place', grades: [5, 7],
  make: (grade, rng) => {
    const to = grade === 5 ? 10 : [10, 100, 1000][between(0, grade === 6 ? 1 : 2, rng)], high = grade === 5 ? 999 : grade === 6 ? 9999 : 99_999;
    let n = between(Math.max(11, to), high, rng); if (n % to === 0) n += to * 0.3;
    if (rng() < 0.15) n = Math.floor(n / to) * to + to / 2;
    const low = Math.floor(n / to) * to, middle = low + to / 2, answer = roundTo(n, to);
    return { ask: `Round ${indian(n)} to the nearest ${indian(to)}.`, answer: String(answer), hint: `Which two ${indian(to)}s is it between? Which one is nearer?`, steps: [`${indian(n)} is between ${indian(low)} and ${indian(low + to)}.`, `Halfway is ${indian(middle)}.`, n === middle ? `It is exactly halfway, so it goes up to ${indian(answer)}.` : `${indian(n)} is ${n < middle ? 'less' : 'more'} than ${indian(middle)}, so it rolls ${n < middle ? 'down' : 'up'} to ${indian(answer)}.`], data: { n, to } };
  },
  View: ({ q: { data }, step }) => {
    const { to } = data, low = Math.floor(data.n / to) * to, [n, setN] = useState(data.n), [rest, setRest] = useState(false), [held, setHeld] = useState(false);
    useSteps(step, (now) => { if (now < 3) { setN(data.n); setRest(false); } else { setN(roundTo(data.n, to)); setRest(true); } });
    const x = (value: number) => 90 + (value - low) / to * 820, y = (value: number) => 330 - Math.sin((value - low) / to * Math.PI) * 190, hill = Array.from({ length: 61 }, (_, i) => low + i / 60 * to), changed = n !== data.n;
    return <Sheet label={`A hill from ${low} to ${low + to}. The ball is at ${n}`}>
      <path d={`M90 420 ${hill.map((value) => `L${x(value)} ${y(value) + 30}`).join(' ')} L910 420 Z`} fill="#d9eedd" stroke={GREEN} strokeWidth={5} strokeLinejoin="round" />
      {Array.from({ length: 11 }, (_, i) => low + i * to / 10).map((value, i) => <g key={i}><path d={`M${x(value)} 408 V${i % 5 ? 426 : 436}`} stroke={INK} strokeWidth={i % 5 ? 3 : 5} />{(i % 5 === 0 || to === 10) && <Words x={x(value)} y={456} size={i % 5 ? 19 : 28} colour={i === 5 ? CORAL : INK}>{i === 5 && !step && !changed ? '' : indian(value)}</Words>}</g>)}
      {(step > 1 || changed) && <><path d={`M${x(low + to / 2)} 170 V405`} stroke={CORAL} strokeWidth={4} strokeDasharray="10 8" /><Words x={x(low + to / 2)} y={385} size={20} colour={CORAL}>halfway</Words></>}
      <Movable x={x(n)} y={y(n)} quick={held} label={`Ball at ${indian(n)}`} onMove={(p) => { setHeld(true); setRest(false); setN(Math.round(low + Math.max(0, Math.min(1, (p.x - 90) / 820)) * to)); }} onDrop={() => setHeld(false)}><circle r={40} fill="transparent" /><circle r={29} fill={rest ? GREEN : GOLD} stroke={INK} strokeWidth={4} /></Movable>
      <rect x={390} y={12} width={220} height={62} rx={18} fill="#fff" stroke={LINE} strokeWidth={2} /><Words x={500} y={44} size={36} colour={rest ? GREEN : INK}>{indian(n)}</Words>
      <SheetButton x={150} y={42} w={190} on onTap={() => { setN(roundTo(n, to)); setRest(true); }}>Let it roll</SheetButton><SheetButton x={850} y={42} w={190} onTap={() => { setN(data.n); setRest(false); }}>Put it back</SheetButton>
      <Words x={500} y={498} size={20} bold={false}>Drag the ball along the hill, then let it roll.</Words>
    </Sheet>;
  },
});

const UNITS: { name: string; big: string; small: string; bigName: string; smallName: string; per: number }[] = [
  { name: 'm and cm', big: 'm', small: 'cm', bigName: 'metre', smallName: 'centimetres', per: 100 }, { name: 'kg and g', big: 'kg', small: 'g', bigName: 'kilogram', smallName: 'grams', per: 1000 }, { name: 'l and ml', big: 'l', small: 'ml', bigName: 'litre', smallName: 'millilitres', per: 1000 },
  { name: 'cm and mm', big: 'cm', small: 'mm', bigName: 'centimetre', smallName: 'millimetres', per: 10 }, { name: 'km and m', big: 'km', small: 'm', bigName: 'kilometre', smallName: 'metres', per: 1000 }, { name: 'h and min', big: 'h', small: 'min', bigName: 'hour', smallName: 'minutes', per: 60 }];
const units = tool<{ which: number; small: number }>({
  id: 'units', name: 'Change units', category: 'measure', grades: [4, 7],
  make: (grade, rng) => {
    const which = between(0, grade === 4 ? 1 : 5, rng), { big, small, per, bigName, smallName } = UNITS[which], whole = between(1, 9, rng), hint = `1 ${bigName} is ${indian(per)} ${smallName}.`, kind = grade === 4 ? 0 : between(0, grade > 5 && per !== 60 ? 3 : 2, rng);
    if (kind === 0) return { ask: `${whole} ${big} = ? ${small}`, answer: String(whole * per), hint, steps: [hint, `${whole} × ${indian(per)} = ${indian(whole * per)} ${small}`], data: { which, small: whole * per } };
    if (kind === 1) return { ask: `${indian(whole * per)} ${small} = ? ${big}`, answer: String(whole), hint, steps: [hint, `${indian(whole * per)} ÷ ${indian(per)} = ${whole} ${big}`], data: { which, small: whole * per } };
    const extra = per === 10 ? between(1, 9, rng) : per === 60 ? between(1, 11, rng) * 5 : between(1, 19, rng) * per / 20, sum = whole * per + extra;
    if (kind === 2) return { ask: `${whole} ${big} ${extra} ${small} = ? ${small}`, answer: String(sum), hint: `${hint} Change the ${big} first, then add the rest.`, steps: [`${whole} ${big} = ${indian(whole * per)} ${small}`, `${indian(whole * per)} + ${extra} = ${indian(sum)} ${small}`], data: { which, small: sum } };
    const text = String(sum / per), wrong = [sum / per * 10, sum / per / 10, whole + extra, sum * per].map((value) => String(Number(value.toPrecision(8))));
    return { ask: `${indian(sum)} ${small} = ? ${big}`, answer: text, choices: choose(text, wrong, rng), hint: `${hint} So divide by ${indian(per)}.`, steps: [`${indian(whole * per)} ${small} is ${whole} ${big}, and ${extra} ${small} is ${extra / per} ${big}.`, `${indian(sum)} ÷ ${indian(per)} = ${text} ${big}`], data: { which, small: sum } };
  },
  View: ({ q: { data, ask }, step, shown, grade }) => {
    const [which, setWhich] = useState(data.which), [small, setSmall] = useState(data.small), unit = UNITS[which], { per } = unit, moved = which !== data.which || small !== data.small, open = moved || shown || step > 1, max = 10, x = (value: number) => 50 + value / per / max * 900, by = per === 60 ? 5 : per / 20 < 1 ? 1 : per / 20;
    const asksSmall = ask.endsWith(unit.small), set = (event: React.PointerEvent<SVGGElement>) => { const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY); setSmall(Math.max(0, Math.min(max * per, Math.round((p.x - 50) / 900 * max * per / by) * by))); };
    const whole = Math.floor(small / per), rest = small % per, tidy = per === 60 || grade < 6 ? [whole || !rest ? `${whole} ${unit.big}` : '', rest ? `${rest} ${unit.small}` : ''].filter(Boolean).join(' ') : `${Number((small / per).toFixed(3))} ${unit.big}`;
    return <Sheet label={open ? `${tidy} is ${small} ${unit.small}` : 'Two scales side by side'}>
      {UNITS.slice(0, grade === 4 ? 2 : 6).map((one, i, all) => <SheetButton key={one.name} x={500 + (i - (all.length - 1) / 2) * 162} y={36} w={154} on={i === which} onTap={() => { setWhich(i); setSmall(3 * one.per); }}>{one.name}</SheetButton>)}
      <Words x={250} y={122} size={46} colour={BLUE}>{open || asksSmall ? tidy : `? ${unit.big}`}</Words><Words x={500} y={122} size={46}>=</Words><Words x={750} y={122} size={46} colour={CORAL}>{open || !asksSmall ? `${indian(small)} ${unit.small}` : `? ${unit.small}`}</Words>
      <g className="ml-tap" role="slider" tabIndex={0} aria-label="Amount" aria-valuemin={0} aria-valuemax={max * per} aria-valuenow={small} onPointerDown={(event) => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); set(event); }} onPointerMove={(event) => { if (event.buttons) set(event); }}
        onKeyDown={(event) => { const way = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (way) { event.preventDefault(); setSmall(Math.max(0, Math.min(max * per, small + way * by))); } }}>
        <rect x={20} y={180} width={960} height={250} fill="transparent" /><rect x={50} y={240} width={900} height={60} fill={PALE} stroke={INK} strokeWidth={3} /><rect x={50} y={310} width={900} height={60} fill="#fbe9e4" stroke={INK} strokeWidth={3} />
        <rect x={50} y={240} width={x(small) - 50} height={60} fill={BLUE} opacity={0.55} /><rect x={50} y={310} width={x(small) - 50} height={60} fill={CORAL} opacity={0.55} />
        {Array.from({ length: max + 1 }, (_, i) => <g key={i}><path d={`M${x(i * per)} 240 V300 M${x(i * per)} 310 V370`} stroke={INK} strokeWidth={2.5} /><Words x={x(i * per)} y={216} size={23} colour={BLUE}>{i}</Words><Words x={x(i * per)} y={394} size={20} colour={CORAL}>{indian(i * per)}</Words></g>)}
        <path d={`M${x(small)} 232 V378`} stroke={INK} strokeWidth={6} /><circle cx={x(small)} cy={305} r={19} fill={GOLD} stroke={INK} strokeWidth={4} />
      </g>
      <Words x={500} y={440} size={24} colour={GREEN}>{`1 ${unit.bigName} = ${indian(per)} ${unit.smallName}`}</Words><Words x={500} y={488} size={20} bold={false}>Slide to see both units change together.</Words>
    </Sheet>;
  },
});

export const CONVERT_TOOLS = [rounding, units];
