import { useEffect, useRef, useState } from 'react';
import { playRight, playTryAgain, say } from '../games/feedback';
import { shuffle } from '../games/random';
import type { Point } from '../types';
import { between, indian, inWords } from './logic';
import { BLUE, CORAL, GOLD, GREEN, INK, LINE, Movable, moveTo, PALE, Sheet, SheetButton, sheetPoint, tool, useSteps, Words, type Thing } from './kit';

/** How each digit is written, in a box 200 wide and 300 high, in the order a child should draw it. */
const DIGITS: string[][] = [
  ['M150 52 C118 8 38 20 35 150 C32 288 165 292 168 150 C169 98 163 70 150 52'], ['M100 25 V275'], ['M40 88 C45 5 165 5 158 90 C152 150 72 210 38 272 H168'],
  ['M45 62 C70 5 165 20 150 90 C142 132 110 142 88 142 C125 142 172 160 162 215 C150 295 55 290 36 232'], ['M118 25 L32 190 H175', 'M135 110 V278'], ['M58 32 L48 138 C85 105 165 120 163 195 C160 290 60 290 36 240', 'M58 32 H158'],
  ['M145 28 C70 60 35 140 38 200 C42 295 165 290 162 205 C158 130 60 130 40 195'], ['M35 32 H165 L80 275'], ['M150 75 C140 10 50 15 52 80 C54 140 160 150 160 215 C158 295 40 290 42 215 C44 150 145 140 150 75'], ['M155 95 C150 20 45 20 45 95 C45 165 140 165 155 95 V275']];
const NEAR = 30, AHEAD = 72;

const trace = tool<{ n: number }>({
  id: 'trace', name: 'Trace numbers', category: 'numbers', grades: [0, 2],
  make: (grade, rng) => {
    const n = grade === 0 ? between(1, 9, rng) : between(1, grade === 1 ? 20 : 50, rng);
    return { ask: 'Trace the number with one finger. Which number is it?', answer: String(n), hint: n <= 20 ? 'Start at the green dot. You can count the balls too.' : 'Start at the green dot. Say the tens, then the ones.', steps: ['Watch how it is written.', `It is ${n}. We say ${inWords(n)}.`], data: { n } };
  },
  View: ({ q: { data: { n } }, step }) => {
    const digits = String(n).split('').map(Number), strokes = digits.flatMap((digit, k) => DIGITS[digit].map((d) => ({ d, shift: k * 205 }))), size = 1.5, left = 330 - digits.length * 205 * size / 2, up = 30;
    const [at, setAt] = useState({ stroke: 0, far: 0 }), paths = useRef<(SVGPathElement | null)[]>([]), finger = useRef<number | null>(null), frame = useRef(0), live = useRef(at);
    const [start, setStart] = useState<Point | null>(null), done = at.stroke >= strokes.length;
    const go = (next: typeof at) => { live.current = next; setAt(next); };
    useEffect(() => () => cancelAnimationFrame(frame.current), []);
    useEffect(() => { const p = paths.current[at.stroke]?.getPointAtLength(at.far); setStart(p ? { x: p.x, y: p.y } : null); }, [at]);
    /** Moves the ink along the line as far as the finger has followed it, never jumping ahead. */
    const follow = (x: number, y: number) => {
      const { stroke, far } = live.current, path = paths.current[stroke];
      if (!path) return;
      const p = { x: (x - left) / size - strokes[stroke].shift, y: (y - up) / size }, length = path.getTotalLength();
      let reach = far;
      for (let s = far; s <= Math.min(length, far + AHEAD); s += 6) { const q = path.getPointAtLength(s); if (Math.hypot(q.x - p.x, q.y - p.y) < NEAR) reach = s; }
      if (reach <= far) return;
      if (length - reach > 14) { go({ stroke, far: reach }); return; }
      finger.current = null; // Lift for the next stroke
      go({ stroke: stroke + 1, far: 0 });
      if (stroke + 1 === strokes.length) { playRight(); say(inWords(n)); }
    };
    useSteps(step, (now) => {
      cancelAnimationFrame(frame.current);
      if (now > 1) { go({ stroke: strokes.length, far: 0 }); return; }
      go({ stroke: 0, far: 0 });
      let before = performance.now();
      const tick = (time: number) => { const { stroke, far } = live.current, path = paths.current[stroke]; if (!path) return; const next = far + Math.min(100, Math.max(0, time - before)) * 0.22; before = time; go(next >= path.getTotalLength() ? { stroke: stroke + 1, far: 0 } : { stroke, far: next }); frame.current = requestAnimationFrame(tick); };
      frame.current = requestAnimationFrame(tick);
    });
    return <Sheet label="A number to trace">
      <g className="ml-tap" onPointerDown={(event) => { if (event.button || finger.current !== null || done) return; const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY); cancelAnimationFrame(frame.current); finger.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); follow(p.x, p.y); }}
        onPointerMove={(event) => { if (finger.current !== event.pointerId) return; const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY); follow(p.x, p.y); }} onPointerUp={() => { finger.current = null; }} onPointerCancel={() => { finger.current = null; }}>
        <rect x={10} y={8} width={640} height={504} rx={26} fill="#fff" stroke={LINE} strokeWidth={3} />
        <g transform={`translate(${left} ${up}) scale(${size})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {strokes.map(({ d, shift }, i) => <g key={i} transform={`translate(${shift} 0)`}><path d={d} stroke="#dfe9dc" strokeWidth={34} /><path d={d} stroke="#9fb3a2" strokeWidth={3} strokeDasharray="3 11" /></g>)}
          {strokes.map(({ d, shift }, i) => <path key={i} ref={(path) => { paths.current[i] = path; }} transform={`translate(${shift} 0)`} d={d} stroke={i < at.stroke || (i === at.stroke && at.far) ? BLUE : 'none'} strokeWidth={24} strokeDasharray={i === at.stroke ? `${at.far} 9999` : undefined} />)}
          {start && !done && <circle cx={start.x + strokes[at.stroke].shift} cy={start.y} r={15} fill={GREEN} stroke="#fff" strokeWidth={4} />}
        </g>
      </g>
      {n <= 20 && Array.from({ length: n }, (_, i) => <circle key={i} cx={705 + i % 5 * 61} cy={60 + Math.floor(i / 5) * 61} r={25} fill={[GOLD, CORAL][Math.floor(i / 5) % 2]} stroke={INK} strokeWidth={2} />)}
      {n > 20 && Array.from({ length: Math.ceil(n / 10) }, (_, r) => Array.from({ length: Math.min(10, n - r * 10) }, (_, i) => <circle key={`${r}-${i}`} cx={692 + i * 31} cy={50 + r * 40} r={13} fill={[GOLD, CORAL][r % 2]} stroke={INK} strokeWidth={1.5} />))}
      <Words x={827} y={360} size={30} colour={GREEN}>{done ? inWords(n) : ''}</Words><SheetButton x={827} y={440} w={220} onTap={() => { cancelAnimationFrame(frame.current); finger.current = null; go({ stroke: 0, far: 0 }); }}>Trace again</SheetButton>
    </Sheet>;
  },
});

const PLACE = ['first', 'second', 'third', 'fourth', 'fifth'];
const order = tool<{ list: number[]; up: boolean }>({
  id: 'order', name: 'Put in order', category: 'numbers', grades: [0, 7],
  make: (grade, rng) => {
    const count = grade === 0 ? 3 : grade < 4 ? 4 : 5, high = [10, 20, 50, 99, 999, 9999, 99_999, 999_999][grade], base = grade > 3 ? between(1, 8, rng) * (high + 1) / 10 : 0, picked = new Set<number>();
    while (picked.size < count) picked.add(grade > 3 ? base + between(1, (high + 1) / 5, rng) : between(1, high, rng)); // Close together, so older classes must compare every place
    const list = shuffle([...picked], rng), up = grade < 2 || rng() < 0.6, sorted = [...list].sort((a, b) => up ? a - b : b - a), at = grade === 0 ? 0 : between(0, count - 1, rng);
    return { ask: `Put them in order, ${up ? 'smallest' : 'biggest'} first. Which number comes ${PLACE[at]}?`, answer: String(sorted[at]), hint: grade > 3 ? 'Compare the biggest place first. If it is the same, look at the next one.' : `Which one is the ${up ? 'smallest' : 'biggest'}? Put it first.`, steps: [`In order: ${sorted.map(indian).join(up ? ' < ' : ' > ')}`, `The ${PLACE[at]} one is ${indian(sorted[at])}.`], data: { list, up } };
  },
  View: ({ q: { data: { list, up } }, step }) => {
    const count = list.length, gap = 960 / count, wide = Math.min(170, gap - 16), x = (i: number) => 20 + gap * (i + 0.5), sorted = [...list].sort((a, b) => up ? a - b : b - a);
    const [cards, setCards] = useState<(Thing & { slot: number | null })[]>(() => list.map((_, id) => ({ id, slot: null, x: x(id), y: 95 })));
    const drop = (id: number, at: Point) => {
      const mine = cards.find((one) => one.id === id)!, slot = at.y > 200 ? Math.max(0, Math.min(count - 1, Math.floor((at.x - 20) / gap))) : null, there = slot === null ? undefined : cards.find((one) => one.slot === slot && one.id !== id);
      const put = (one: typeof mine, to: number | null) => ({ ...one, slot: to, x: to === null ? x(one.id) : x(to), y: to === null ? 95 : 320 });
      const next = cards.map((one) => one.id === id ? put(one, slot) : one === there ? put(one, mine.slot) : one);
      setCards(next);
      if (next.every((one) => one.slot !== null)) { if (next.every((one) => sorted[one.slot!] === list[one.id])) playRight(); else playTryAgain(); }
    };
    useSteps(step, () => setCards(list.map((n, id) => ({ id, slot: sorted.indexOf(n), x: x(sorted.indexOf(n)), y: 320 }))));
    const full = cards.every((one) => one.slot !== null), right = full && cards.every((one) => sorted[one.slot!] === list[one.id]), size = Math.min(56, wide / indian(Math.max(...list)).length * 1.4);
    return <Sheet label={right ? 'The numbers are in order' : 'Numbers to put in order'}>
      {list.map((_, i) => <g key={i}><rect x={x(i) - wide / 2 - 5} y={245} width={wide + 10} height={150} rx={22} fill={PALE} stroke={LINE} strokeWidth={3} strokeDasharray="10 8" />{i < count - 1 && right && <Words x={x(i) + gap / 2} y={225} size={42} colour={CORAL}>{up ? '<' : '>'}</Words>}</g>)}
      <Words x={x(0)} y={422} size={22}>{up ? 'Smallest' : 'Biggest'}</Words><Words x={x(count - 1)} y={422} size={22}>{up ? 'Biggest' : 'Smallest'}</Words>
      {cards.map(({ id, slot, x: left, y }) => { const wrong = full && slot !== null && sorted[slot] !== list[id]; return <Movable key={id} x={left} y={y} label={`Card ${indian(list[id])}`} onMove={(to) => setCards((all) => moveTo(all, id, to))} onDrop={(to) => drop(id, to)}><rect x={-wide / 2} y={-62} width={wide} height={124} rx={18} fill={right ? '#d9eedd' : wrong ? '#fbe1db' : '#fff'} stroke={right ? GREEN : wrong ? CORAL : BLUE} strokeWidth={5} /><Words x={0} y={3} size={size}>{indian(list[id])}</Words></Movable>; })}
      <Words x={500} y={475} size={26} colour={right ? GREEN : CORAL}>{right ? 'In order!' : full ? 'Look at the red cards again.' : ''}</Words>
    </Sheet>;
  },
});

export const EARLY_TOOLS = [trace, order];
