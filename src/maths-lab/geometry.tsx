import { useEffect, useRef, useState } from 'react';
import type { Point } from '../types';
import { areaAndPerimeter, between, choose, cubeNet, cuboid, SOLIDS, triangleFacts, triangleWith, turn, type Solid, type Vec } from './logic';
import { BLUE, CORAL, GOLD, GREEN, H, INK, LINE, Movable, PALE, Sheet, SheetButton, sheetPoint, Tap, tool, useSteps, Words } from './kit';

const poly = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');
const regular = (n: number, r = 160, spin = -90): Point[] => Array.from({ length: n }, (_, i) => { const a = (spin + i * 360 / n) * Math.PI / 180; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; });
/** Corners round the middle, and the slope in degrees of every line of symmetry. */
const SHAPES: { name: string; corners: Point[]; lines: number[] }[] = [
  { name: 'Circle', corners: [], lines: [] }, { name: 'Triangle', corners: regular(3), lines: [90, 30, 150] }, { name: 'Square', corners: regular(4, 170, -45), lines: [0, 45, 90, 135] },
  { name: 'Rectangle', corners: [{ x: -190, y: -105 }, { x: 190, y: -105 }, { x: 190, y: 105 }, { x: -190, y: 105 }], lines: [0, 90] }, { name: 'Pentagon', corners: regular(5), lines: [90, 18, 54, 126, 162] }, { name: 'Hexagon', corners: regular(6), lines: [0, 30, 60, 90, 120, 150] },
  { name: 'Rhombus', corners: [{ x: 0, y: -170 }, { x: 115, y: 0 }, { x: 0, y: 170 }, { x: -115, y: 0 }], lines: [0, 90] }, { name: 'Trapezium', corners: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 185, y: 100 }, { x: -185, y: 100 }], lines: [90] }, { name: 'Parallelogram', corners: [{ x: -110, y: -95 }, { x: 190, y: -95 }, { x: 110, y: 95 }, { x: -190, y: 95 }], lines: [] },
];
const shapes = tool<{ which: number; asks: number }>({
  id: 'shapes', name: 'Shapes and symmetry', category: 'geometry', grades: [0, 6],
  make: (grade, rng) => {
    const pool = grade < 2 ? 4 : grade < 4 ? 6 : 9, asks = grade < 2 ? 0 : grade < 4 ? between(0, 1, rng) : between(1, 2, rng), which = between(asks ? 1 : 0, pool - 1, rng), { name, corners, lines } = SHAPES[which];
    if (asks === 0) return { ask: 'What is this shape called?', answer: name, choices: choose(name, SHAPES.slice(0, pool).map((one) => one.name), rng), hint: corners.length ? `Count the sides. There are ${corners.length}.` : 'It has no corners.', steps: [corners.length ? `It has ${corners.length} sides and ${corners.length} corners.` : 'It is round, with no corners.', `It is a ${name.toLowerCase()}.`], data: { which, asks } };
    if (asks === 1) return { ask: 'How many corners does it have?', answer: String(corners.length), hint: 'Touch each corner once.', steps: ['Mark each corner.', `There are ${corners.length} corners and ${corners.length} sides.`], data: { which, asks } };
    return { ask: 'How many lines of symmetry does it have?', answer: String(lines.length), hint: 'Where could you fold it so both halves match?', steps: ['Look for each fold line.', lines.length ? `There ${lines.length === 1 ? 'is 1 line' : `are ${lines.length} lines`} of symmetry.` : 'No fold makes the two halves match, so there are none.'], data: { which, asks } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [which, setWhich] = useState(data.which), [spin, setSpin] = useState(0), [fold, setFold] = useState<number | null>(null), { name, corners, lines } = SHAPES[which], other = which !== data.which;
    const [see, setSee] = useState({ corners: false, lines: false }), showCorners = see.corners || (step > 0 && data.asks < 2), showLines = see.lines || (step > 0 && data.asks === 2) || (shown && data.asks === 2);
    const half = (angle: number) => { const a = angle * Math.PI / 180; return `${Math.cos(a) * 400},${Math.sin(a) * 400} ${-Math.cos(a) * 400},${-Math.sin(a) * 400} ${-Math.cos(a) * 400 - Math.sin(a) * 400},${-Math.sin(a) * 400 + Math.cos(a) * 400} ${Math.cos(a) * 400 - Math.sin(a) * 400},${Math.sin(a) * 400 + Math.cos(a) * 400}`; };
    return <Sheet label={other || shown ? name : 'A shape'}>
      <defs>{fold !== null && <clipPath id="ml-half"><polygon points={half(fold)} /></clipPath>}</defs>
      <g transform={`translate(330 215) rotate(${spin})`}>
        {corners.length ? <polygon points={poly(corners)} fill="#dcebf7" stroke={BLUE} strokeWidth={7} strokeLinejoin="round" /> : <circle r={165} fill="#dcebf7" stroke={BLUE} strokeWidth={7} />}
        {fold !== null && <g clipPath="url(#ml-half)">{corners.length ? <polygon points={poly(corners)} fill={GOLD} opacity={0.75} /> : <circle r={165} fill={GOLD} opacity={0.75} />}</g>}
        {showLines && lines.map((angle) => <Tap key={angle} label="Fold here" on={fold === angle} onTap={() => setFold(fold === angle ? null : angle)}><g transform={`rotate(${angle})`}><path d="M-205 0 H205" stroke="transparent" strokeWidth={34} /><path d="M-205 0 H205" stroke={CORAL} strokeWidth={5} strokeDasharray="14 9" /></g></Tap>)}
        {showCorners && corners.map((p, i) => <g key={i}><circle cx={p.x} cy={p.y} r={19} fill={CORAL} /><g transform={`translate(${p.x} ${p.y}) rotate(${-spin})`}><Words x={0} y={1} size={20} colour="#fff">{i + 1}</Words></g></g>)}
      </g>
      <Words x={330} y={470} size={30}>{other || shown || (step > 1 && data.asks === 0) ? name : ''}</Words>
      {SHAPES.map((one, i) => <SheetButton key={one.name} x={680 + i % 2 * 180} y={40 + Math.floor(i / 2) * 58} w={168} on={i === which && other} onTap={() => { setWhich(i); setFold(null); }}>{one.name}</SheetButton>)}
      <SheetButton x={860} y={272} w={168} onTap={() => setSpin(spin + 30)}>Turn</SheetButton><SheetButton x={680} y={360} w={168} on={showCorners} onTap={() => setSee({ ...see, corners: !see.corners })}>Corners</SheetButton><SheetButton x={860} y={360} w={168} on={showLines} onTap={() => { setSee({ ...see, lines: !see.lines }); setFold(null); }}>Fold lines</SheetButton>
      {showLines && <Words x={770} y={430} size={20} bold={false}>{lines.length ? 'Tap a line to see the matching halves.' : corners.length ? 'This shape has no fold line.' : 'Every line through the middle works.'}</Words>}
    </Sheet>;
  },
});

const UNIT = 40; // One centimetre on the sheet
const arc = (at: Point, p: Point, q: Point, r: number) => {
  const a = Math.atan2(p.y - at.y, p.x - at.x), b = Math.atan2(q.y - at.y, q.x - at.x), sweep = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI > 0 ? 1 : 0;
  return `M${at.x} ${at.y} L${at.x + Math.cos(a) * r} ${at.y + Math.sin(a) * r} A${r} ${r} 0 0 ${sweep} ${at.x + Math.cos(b) * r} ${at.y + Math.sin(b) * r} Z`;
};
const pie = (from: number, by: number, r: number) => { const p = (deg: number) => `${Math.cos(deg * Math.PI / 180) * r} ${-Math.sin(deg * Math.PI / 180) * r}`; return `M0 0 L${p(from)} A${r} ${r} 0 0 0 ${p(from + by)} Z`; };
const triangle = tool<{ a: number; b: number; c: number }>({
  id: 'triangle', name: 'Triangle angles', category: 'geometry', grades: [6, 7],
  make: (_grade, rng) => {
    const a = between(7, 16, rng) * 5, b = between(7, Math.min(16, 29 - a / 5), rng) * 5, c = 180 - a - b;
    return { ask: `Two angles are ${a}° and ${b}°. What is the third angle?`, answer: String(c), hint: 'The three angles of a triangle add up to 180°.', steps: [`${a} + ${b} = ${a + b}`, `180 − ${a + b} = ${c}, so the third angle is ${c}°.`], data: { a, b, c } };
  },
  View: ({ q: { data }, step, shown }) => {
    const base = 400, [points, setPoints] = useState<[Point, Point, Point]>(() => { const start = triangleWith(data.a, data.b, base, { x: 90, y: 440 }), high = 440 - start[2].y, fit = Math.min(1, 380 / high), wide = Math.max(start[1].x, start[2].x) - 90; return triangleWith(data.a, data.b, base * Math.min(fit, 560 / wide), { x: 90, y: 440 }); });
    const [moved, setMoved] = useState(false), facts = triangleFacts(points, UNIT), open = moved || shown || step > 1, colours = [GOLD, BLUE, CORAL];
    return <Sheet label="Triangle with three movable corners">
      <polygon points={poly(points)} fill={PALE} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      {facts && points.map((p, i) => <path key={i} d={arc(p, points[(i + 1) % 3], points[(i + 2) % 3], 48)} fill={colours[i]} opacity={0.85} />)}
      {facts && points.map((p, i) => { const mid = { x: points.reduce((s, q) => s + q.x, 0) / 3, y: points.reduce((s, q) => s + q.y, 0) / 3 }, away = Math.hypot(mid.x - p.x, mid.y - p.y) || 1, a = points[(i + 1) % 3], b = points[(i + 2) % 3];
        return <g key={i}><Words x={p.x + (mid.x - p.x) / away * 78} y={p.y + (mid.y - p.y) / away * 78} size={24}>{moved || i < 2 || open ? `${facts.angles[i]}°` : '?'}</Words>{moved && <Words x={(a.x + b.x) / 2 + ((a.x + b.x) / 2 - mid.x) * 0.22} y={(a.y + b.y) / 2 + ((a.y + b.y) / 2 - mid.y) * 0.22} size={20} colour="#55706a">{`${facts.sides[i]} cm`}</Words>}</g>; })}
      {points.map((p, i) => <Movable key={i} x={p.x} y={p.y} quick label={`Corner ${'ABC'[i]}`} onMove={(to) => { setMoved(true); setPoints((all) => all.map((one, k) => k === i ? { x: Math.min(650, to.x), y: Math.min(480, to.y) } : one) as typeof points); }}><circle r={32} fill="transparent" /><circle r={15} fill="#fff" stroke={INK} strokeWidth={5} /></Movable>)}
      {facts ? <><Words x={830} y={36} size={22}>Put the angles side by side</Words>
        <g transform="translate(830 190)">{facts.angles.map((angle, i) => i < 2 || open ? <path key={i} d={pie(facts.angles.slice(0, i).reduce((s, n) => s + n, 0), angle, 125)} fill={colours[i]} stroke="#fff" strokeWidth={3} /> : null)}<path d="M-140 0 H140" stroke={INK} strokeWidth={5} /></g>
        <Words x={830} y={232} size={24}>{open ? `${facts.angles.join('° + ')}° = 180°` : `${facts.angles[0]}° + ${facts.angles[1]}° + ? = 180°`}</Words>
        {moved ? <><Words x={830} y={310} size={24}>{`Around the edge: ${facts.perimeter} cm`}</Words><Words x={830} y={350} size={24}>{`Area: ${facts.area} cm²`}</Words></> : <Words x={830} y={330} size={20} bold={false}>Drag a corner to change the triangle.</Words>}</>
        : <Words x={830} y={200} size={22}>Pull the corners apart.</Words>}
    </Sheet>;
  },
});

const area = tool<{ rows: number; across: number; asks: 'area' | 'perimeter' }>({
  id: 'area', name: 'Area and perimeter', category: 'geometry', grades: [5, 7],
  make: (_grade, rng) => {
    const rows = between(2, 6, rng), across = between(3, 9, rng), asks = rng() < 0.5 ? 'area' : 'perimeter', answer = asks === 'area' ? rows * across : 2 * (rows + across);
    return { ask: asks === 'area' ? `A rectangle is ${across} cm long and ${rows} cm wide. What is its area in cm²?` : `A rectangle is ${across} cm long and ${rows} cm wide. How far is it all the way round, in cm?`, answer: String(answer), hint: asks === 'area' ? 'Count the squares inside: rows times columns.' : 'Walk round the outside edge.', steps: asks === 'area' ? [`${rows} rows with ${across} squares in each.`, `${across} × ${rows} = ${answer} cm²`] : [`${across} + ${rows} + ${across} + ${rows}`, `= ${answer} cm`], data: { rows, across, asks } };
  },
  View: ({ q: { data }, step, shown }) => {
    const start = () => new Set(Array.from({ length: data.rows * data.across }, (_, i) => `${1 + Math.floor(i / data.across)},${1 + i % data.across}`));
    const [cells, setCells] = useState(start), [touched, setTouched] = useState(false), paint = useRef<{ id: number; on: boolean } | null>(null), size = 52, facts = areaAndPerimeter(cells), open = touched || shown || step > 1;
    const cellAt = (event: React.PointerEvent<SVGGElement>) => { const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY), row = Math.floor((p.y - 20) / size), column = Math.floor((p.x - 20) / size); return row >= 0 && row < 9 && column >= 0 && column < 12 ? `${row},${column}` : null; };
    const put = (cell: string | null, on: boolean) => { if (!cell) return; setTouched(true); setCells((all) => { if (all.has(cell) === on) return all; const next = new Set(all); if (on) next.add(cell); else next.delete(cell); return next; }); };
    return <Sheet label={`${facts.area} squares coloured`}>
      <g className="ml-tap" onPointerDown={(event) => { if (event.button || paint.current) return; const cell = cellAt(event); paint.current = { id: event.pointerId, on: !(cell && cells.has(cell)) }; event.currentTarget.setPointerCapture(event.pointerId); put(cell, paint.current.on); }}
        onPointerMove={(event) => { if (paint.current?.id === event.pointerId) put(cellAt(event), paint.current.on); }} onPointerUp={() => { paint.current = null; }} onPointerCancel={() => { paint.current = null; }}>
        {Array.from({ length: 108 }, (_, i) => { const row = Math.floor(i / 12), column = i % 12, on = cells.has(`${row},${column}`); return <rect key={i} x={20 + column * size} y={20 + row * size} width={size} height={size} fill={on ? '#a9d8b8' : '#fff'} stroke={LINE} strokeWidth={1.5} />; })}
        {[...cells].flatMap((cell) => { const [r, c] = cell.split(',').map(Number), x = 20 + c * size, y = 20 + r * size; return [[r - 1, c, `M${x} ${y} h${size}`], [r + 1, c, `M${x} ${y + size} h${size}`], [r, c - 1, `M${x} ${y} v${size}`], [r, c + 1, `M${x + size} ${y} v${size}`]].filter(([m, n]) => !cells.has(`${m},${n}`)).map(([m, n, d]) => <path key={`${cell}-${m}-${n}`} d={String(d)} stroke={CORAL} strokeWidth={7} strokeLinecap="round" />); })}
      </g>
      <Words x={820} y={70} size={24}>Area</Words><Words x={820} y={116} size={38} colour={GREEN}>{open || (step && data.asks === 'area') ? `${facts.area} cm²` : '?'}</Words><Words x={820} y={200} size={24}>Perimeter</Words><Words x={820} y={246} size={38} colour={CORAL}>{open ? `${facts.perimeter} cm` : '?'}</Words>
      <SheetButton x={820} y={345} w={190} onTap={() => { setTouched(true); setCells(new Set()); }}>Clear the grid</SheetButton><SheetButton x={820} y={407} w={190} onTap={() => { setTouched(false); setCells(start()); }}>Put it back</SheetButton><Words x={820} y={470} size={19} bold={false}>Draw over squares to colour them.</Words>
    </Sheet>;
  },
});

/* Solids that turn */

const project = ([x, y, z]: Vec, across: number, up: number, zoom: number, at: Point): Point & { z: number } => { const [a, b, c] = turn([x, y, z], across, up), near = 6 / (6 - c * 0.55); return { x: at.x + a * zoom * near, y: at.y - b * zoom * near, z: c }; };
/** Turning by dragging anywhere on the picture. */
function useTurn(first: [number, number]) {
  const [view, setView] = useState(first), hold = useRef<{ id: number; x: number; y: number } | null>(null);
  return { view, setView, on: {
    onPointerDown: (event: React.PointerEvent<SVGGElement>) => { if (!event.button && !hold.current) { hold.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); } },
    onPointerMove: (event: React.PointerEvent<SVGGElement>) => { const from = hold.current; if (from?.id !== event.pointerId) return; const dx = event.clientX - from.x, dy = event.clientY - from.y; hold.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; setView(([a, b]) => [a + dx / 110, Math.max(-1.5, Math.min(1.5, b + dy / 110))]); },
    onPointerUp: () => { hold.current = null; }, onPointerCancel: () => { hold.current = null; },
  } };
}
const shade = (hex: string, by: number) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by))).toString(16).padStart(2, '0')).join('')}`;
function Faces({ faces, colours, labels, clear }: { faces: (Point & { z: number })[][]; colours: string[]; labels?: string[]; clear?: boolean }) {
  return <>{faces.map((points, i) => ({ points, i, z: points.reduce((s, p) => s + p.z, 0) / points.length })).sort((a, b) => a.z - b.z).map(({ points, i, z }) => <g key={i}><polygon points={poly(points)} fill={shade(colours[i % colours.length], 0.86 + Math.max(-1, Math.min(1, z)) * 0.14)} fillOpacity={clear ? 0.45 : 0.96} stroke={INK} strokeWidth={3} strokeLinejoin="round" />{labels && (!clear || z > 0 || colours[i] !== '#dcebf7') && <Words x={points.reduce((s, p) => s + p.x, 0) / points.length} y={points.reduce((s, p) => s + p.y, 0) / points.length} size={34}>{labels[i]}</Words>}</g>)}</>;
}
/** The lines that mark unit cubes on the outside of a box. */
const cubeLines = (w: number, h: number, d: number): [Vec, Vec][] => {
  const lines: [Vec, Vec][] = [], x = w / 2, y = h / 2, z = d / 2;
  for (let i = 1; i < w; i++) for (const s of [-1, 1]) lines.push([[i - x, s * y, -z], [i - x, s * y, z]], [[i - x, -y, s * z], [i - x, y, s * z]]);
  for (let i = 1; i < h; i++) for (const s of [-1, 1]) lines.push([[s * x, i - y, -z], [s * x, i - y, z]], [[-x, i - y, s * z], [x, i - y, s * z]]);
  for (let i = 1; i < d; i++) for (const s of [-1, 1]) lines.push([[-x, s * y, i - z], [x, s * y, i - z]], [[s * x, -y, i - z], [s * x, y, i - z]]);
  return lines;
};
const solids = tool<{ which: number }>({
  id: 'solids', name: '3D shapes', category: 'geometry', grades: [2, 7],
  make: (grade, rng) => {
    const which = between(0, grade < 4 ? 3 : 7, rng), { name, flat, edges, corners, note } = SOLIDS[which], kind = grade < 4 ? 0 : between(0, 2, rng);
    if (kind === 0) return { ask: 'What is this 3D shape called?', answer: name, choices: choose(name, SOLIDS.map((one) => one.name), rng), hint: 'Turn it round and look at its flat faces.', steps: [`It has ${flat} flat ${flat === 1 ? 'face' : 'faces'}${note ? ` ${note}` : ''}.`, `It is a ${name.toLowerCase()}.`], data: { which } };
    const [ask, answer] = kind === 1 ? ['How many flat faces does it have?', flat] : ['How many corners does it have?', corners];
    return { ask, answer: String(answer), hint: 'Turn it so you can see the back and underneath.', steps: ['Turn on “See through” and count carefully.', `Flat faces: ${flat}${note ? ` ${note}` : ''}. Edges: ${edges}. Corners: ${corners}.`], data: { which } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [which, setWhich] = useState(data.which), [clear, setClear] = useState(false), { view, setView, on } = useTurn([0.6, 0.42]), solid: Solid = SOLIDS[which], open = shown || step > 1 || which !== data.which;
    useSteps(step, () => setClear(true));
    const spots = solid.points.map((p) => project(p, view[0], view[1], 136, { x: 320, y: 235 }));
    return <Sheet label={open ? solid.name : 'A solid shape. Drag to turn it.'}>
      <g className="ml-turn" {...on}><rect x={0} y={0} width={640} height={H} fill="transparent" /><Faces faces={solid.faces.map((face) => face.map((i) => spots[i]))} colours={[GOLD, BLUE, CORAL, GREEN]} clear={clear} /></g>
      <Words x={320} y={490} size={22} bold={false}>Drag to turn it</Words>
      {SOLIDS.map((one, i) => <SheetButton key={one.name} x={715 + i % 2 * 188} y={36 + Math.floor(i / 2) * 58} w={182} on={i === which && open} onTap={() => setWhich(i)}>{one.name}</SheetButton>)}
      <SheetButton x={715} y={290} w={182} on={clear} onTap={() => setClear(!clear)}>See through</SheetButton><SheetButton x={903} y={290} w={182} onTap={() => setView([0.6, 0.42])}>Turn back</SheetButton>
      {open && <><Words x={810} y={362} size={25}>{`Flat faces: ${solid.flat}`}</Words>{solid.note && <Words x={810} y={390} size={18} bold={false}>{solid.note}</Words>}<Words x={810} y={420} size={25}>{`Edges: ${solid.edges}`}</Words><Words x={810} y={460} size={25}>{`Corners: ${solid.corners}`}</Words></>}
    </Sheet>;
  },
});

const volume = tool<{ size: Vec }>({
  id: 'volume', name: 'Volume with cubes', category: 'geometry', grades: [7, 7],
  make: (_grade, rng) => {
    const size: Vec = [between(2, 5, rng), between(2, 4, rng), between(2, 4, rng)], [w, h, d] = size;
    return { ask: `A box is ${w} cm long, ${d} cm wide and ${h} cm high. What is its volume in cm³?`, answer: String(w * h * d), hint: 'How many 1 cm cubes are in the bottom layer?', steps: [`Bottom layer: ${w} × ${d} = ${w * d} cubes.`, `${h} layers: ${w * d} × ${h} = ${w * h * d} cm³`], data: { size } };
  },
  View: ({ q: { data }, step }) => {
    const [size, setSize] = useState(data.size), [layers, setLayers] = useState(data.size[1]), { view, on } = useTurn([0.6, 0.5]), [w, h, d] = size;
    useSteps(step, (now) => setLayers(now === 1 ? 1 : h));
    const zoom = 330 / Math.max(3, Math.hypot(w, h, d)), shift = (layers - h) / 2, lift = ([x, y, z]: Vec): Vec => [x, y + shift, z], box = cuboid(w, layers, d), at = (p: Vec) => project([p[0] / 1, p[1], p[2]].map((n) => n * 0.45) as Vec, view[0], view[1], zoom / 0.45, { x: 320, y: 240 }), faces = box.faces.map((face) => face.map((i) => at(lift(box.points[i]))));
    const middle = (points: Vec[]) => points.reduce((s, p) => s + turn(lift(p), view[0], view[1])[2], 0);
    const set = (i: number, by: number) => { const next = size.map((n, k) => k === i ? Math.max(1, Math.min(6, n + by)) : n) as Vec; setSize(next); setLayers(next[1]); };
    return <Sheet label={`Box of ${w} by ${d} by ${h} cubes`}>
      <g className="ml-turn" {...on}><rect x={0} y={0} width={640} height={H} fill="transparent" /><Faces faces={faces} colours={[GOLD, GOLD, BLUE, CORAL, BLUE, CORAL]} />
        {cubeLines(w, layers, d).filter(([a, b]) => { // Only on the faces turned towards us
          const same = [0, 1, 2].filter((k) => a[k] === b[k] && Math.abs(Math.abs(a[k]) - [w, layers, d][k] / 2) < 0.01); return same.some((k) => turn([0, 0, 0].map((_, n) => n === k ? Math.sign(a[k]) : 0) as Vec, view[0], view[1])[2] > 0.02) || middle([a, b]) > 1e9; }).map(([a, b], i) => { const p = at(lift(a)), q = at(lift(b)); return <path key={i} d={`M${p.x} ${p.y} L${q.x} ${q.y}`} stroke={INK} strokeWidth={2} />; })}</g>
      {(['Length', 'Height', 'Width'] as const).map((name, i) => <g key={name}><Words x={720} y={70 + i * 80} size={25}>{name}</Words><SheetButton x={815} y={70 + i * 80} w={56} label={`Less ${name.toLowerCase()}`} onTap={() => set(i, -1)}>−</SheetButton><Words x={872} y={71 + i * 80} size={32}>{size[i]}</Words><SheetButton x={930} y={70 + i * 80} w={56} label={`More ${name.toLowerCase()}`} onTap={() => set(i, 1)}>+</SheetButton></g>)}
      <SheetButton x={742} y={330} w={170} onTap={() => setLayers(Math.max(1, layers - 1))}>Take a layer</SheetButton><SheetButton x={920} y={330} w={150} onTap={() => setLayers(Math.min(h, layers + 1))}>Add a layer</SheetButton>
      <Words x={825} y={410} size={26} colour={GREEN}>{step > 1 || size !== data.size || layers !== h ? `${w} × ${d} × ${layers} = ${w * d * layers} cubes` : ''}</Words><Words x={320} y={495} size={20} bold={false}>Drag to turn it</Words>
    </Sheet>;
  },
});

const OPPOSITE: Record<string, string> = { A: 'F', F: 'A', B: 'D', D: 'B', C: 'E', E: 'C' };
const net = tool<{ face: string }>({
  id: 'net', name: 'Unfold a cube', category: 'geometry', grades: [5, 7],
  make: (_grade, rng) => {
    const face = 'ABCDEF'[between(0, 5, rng)], answer = OPPOSITE[face];
    return { ask: `When the cube is folded, which face is opposite ${face}?`, answer, choices: choose(answer, ['A', 'B', 'C', 'D', 'E', 'F'].filter((one) => one !== face), rng), hint: 'Opposite faces never touch. In a straight line, skip one.', steps: ['Fold it slowly and watch.', `${face} and ${answer} end up opposite each other.`], data: { face } };
  },
  View: ({ q: { data }, step }) => {
    const [open, setOpen] = useState(1), { view, setView, on } = useTurn([0.35, 0.95]), frame = useRef(0);
    useEffect(() => () => cancelAnimationFrame(frame.current), []);
    const go = (goal: number) => { cancelAnimationFrame(frame.current); const from = open, start = performance.now(); const tick = (now: number) => { const t = Math.min(1, (now - start) / 1600); setOpen(from + (goal - from) * t); if (t < 1) frame.current = requestAnimationFrame(tick); }; frame.current = requestAnimationFrame(tick); };
    useSteps(step, () => go(step > 1 ? 0 : 0.3));
    const squares = cubeNet(open);
    return <Sheet label="A cube that folds and unfolds">
      <g className="ml-turn" {...on}><rect x={0} y={0} width={700} height={H} fill="transparent" /><Faces clear={open < 0.5} faces={squares.map(({ points }) => points.map(([x, y, z]) => project([x, y - (1 - open) * 0.5, z + open * 0.5], view[0], view[1], 130, { x: 350, y: 250 })))} labels={squares.map(({ name }) => name)} colours={squares.map(({ name }) => name === data.face ? CORAL : step > 1 && name === OPPOSITE[data.face] ? GREEN : '#dcebf7')} /></g>
      <SheetButton x={850} y={90} w={200} onTap={() => go(0)}>Fold it up</SheetButton><SheetButton x={850} y={155} w={200} onTap={() => go(1)}>Unfold it</SheetButton><SheetButton x={850} y={220} w={200} onTap={() => setView([0.35, 0.95])}>Turn back</SheetButton>
      <foreignObject x={740} y={270} width={220} height={60}><input className="ml-slide" type="range" min={0} max={100} value={Math.round((1 - open) * 100)} aria-label="How far it is folded" onChange={(event) => { cancelAnimationFrame(frame.current); setOpen(1 - Number(event.target.value) / 100); }} /></foreignObject>
      <Words x={850} y={350} size={20} bold={false}>Slide to fold. Drag to turn.</Words>
    </Sheet>;
  },
});

/* Compass and ruler work, one line at a time */

type Mark = { d: string; colour: string; faint?: boolean };
const circle = (at: Point, r: number) => `M${at.x + r} ${at.y} A${r} ${r} 0 1 1 ${at.x - r} ${at.y} A${r} ${r} 0 1 1 ${at.x + r} ${at.y}`;
const segment = (a: Point, b: Point) => `M${a.x} ${a.y} L${b.x} ${b.y}`;
const BUILDS: { name: string; steps: string[]; draw: (a: Point, b: Point) => Mark[] }[] = [
  { name: 'Circle', steps: ['Put the compass point on A and open it to B.', 'Turn it all the way round.', 'The diameter goes right across, through A. It is twice the radius.'], draw: (a, b) => { const r = Math.hypot(b.x - a.x, b.y - a.y); return [{ d: segment(a, b), colour: BLUE }, { d: circle(a, r), colour: INK }, { d: segment(b, { x: a.x * 2 - b.x, y: a.y * 2 - b.y }), colour: CORAL }]; } },
  { name: 'Perpendicular bisector', steps: ['Join A and B.', 'Open the compass to more than half of AB. Draw arcs from A.', 'Keep it the same and draw arcs from B.', 'Join where the arcs cross. It cuts AB in half at 90°.'], draw: (a, b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = d * 0.68, u = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, high = Math.sqrt(r * r - d * d / 4), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ways = [1, -1].map((s) => ({ x: m.x - u.y * high * s, y: m.y + u.x * high * s }));
    const arcs = (from: Point) => ways.map((p) => { const t = Math.atan2(p.y - from.y, p.x - from.x), at = (o: number) => `${from.x + Math.cos(t + o) * r} ${from.y + Math.sin(t + o) * r}`; return `M${at(-0.35)} A${r} ${r} 0 0 1 ${at(0.35)}`; }).join(' ');
    const far = ways.map((p, i) => ({ x: p.x - u.y * 34 * (i ? -1 : 1), y: p.y + u.x * 34 * (i ? -1 : 1) })), c = 20;
    return [{ d: segment(a, b), colour: INK }, { d: arcs(a), colour: BLUE }, { d: arcs(b), colour: GREEN }, { d: `${segment(far[0], far[1])} M${m.x + u.x * c} ${m.y + u.y * c} l${-u.y * c} ${u.x * c} l${-u.x * c} ${-u.y * c}`, colour: CORAL }];
  } },
  { name: 'Equal-sided triangle', steps: ['Join A and B.', 'Open the compass to AB. Draw a circle from A.', 'Draw the same circle from B.', 'Join A and B to the point where they cross. All three sides are equal.'], draw: (a, b) => { const r = Math.hypot(b.x - a.x, b.y - a.y), t = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 3, c = { x: a.x + Math.cos(t) * r, y: a.y + Math.sin(t) * r }; return [{ d: segment(a, b), colour: INK }, { d: circle(a, r), colour: BLUE, faint: true }, { d: circle(b, r), colour: GREEN, faint: true }, { d: `${segment(a, c)} L${b.x} ${b.y}`, colour: CORAL }]; } },
];
const constructions = tool<{ which: number }>({
  id: 'construct', name: 'Compass constructions', category: 'geometry', grades: [6, 7],
  make: (_grade, rng) => {
    const which = between(0, 2, rng), n = between(2, 9, rng) * (which === 1 ? 2 : 1);
    const [ask, answer] = which === 0 ? [`The radius of a circle is ${n} cm. What is its diameter in cm?`, n * 2] : which === 1 ? [`AB is ${n} cm. How far from A does the bisector cross it, in cm?`, n / 2] : [`Each side of an equal-sided triangle is ${n} cm. How far is it all the way round, in cm?`, n * 3];
    return { ask, answer: String(answer), hint: 'Press Next step to build it.', steps: BUILDS[which].steps, data: { which } };
  },
  View: ({ q: { data }, step }) => {
    const [which, setWhich] = useState(data.which), [own, setOwn] = useState(0), [a, setA] = useState<Point>({ x: 270, y: 270 }), [b, setB] = useState<Point>({ x: 440, y: 270 }), build = BUILDS[which], upTo = which === data.which ? Math.max(step, own) : own, marks = build.draw(a, b);
    return <Sheet label={`${build.name}, step ${upTo}`}>
      {marks.slice(0, upTo).map(({ d, colour, faint }, i) => <path key={`${which}-${i}`} className="ml-draw" d={d} pathLength={1} fill="none" stroke={colour} strokeWidth={faint ? 3 : 5} strokeLinecap="round" />)}
      {([['A', a, setA], ['B', b, setB]] as const).map(([name, p, set]) => <Movable key={name} x={p.x} y={p.y} quick label={`Point ${name}`} onMove={(to) => set({ x: Math.min(620, to.x), y: to.y })}><circle r={32} fill="transparent" /><circle r={9} fill={INK} /><Words x={name === 'A' ? -22 : 22} y={24} size={26}>{name}</Words></Movable>)}
      {BUILDS.map((one, i) => <SheetButton key={one.name} x={830} y={36 + i * 58} w={300} on={i === which} onTap={() => { setWhich(i); setOwn(0); }}>{one.name}</SheetButton>)}
      <SheetButton x={755} y={235} w={150} onTap={() => setOwn(Math.max(0, upTo - 1))}>Step back</SheetButton><SheetButton x={905} y={235} w={150} on onTap={() => setOwn(Math.min(marks.length, upTo + 1))}>Next line</SheetButton>
      <foreignObject x={680} y={275} width={300} height={170}><p className="ml-note">{upTo ? `${upTo}. ${build.steps[upTo - 1]}` : 'Press Next line to begin. You can drag A and B.'}</p></foreignObject>
      <Words x={830} y={475} size={22}>{`On this page, AB = ${(Math.hypot(a.x - b.x, a.y - b.y) / UNIT).toFixed(1)} cm`}</Words>
    </Sheet>;
  },
});

const kindOf = (degrees: number) => degrees < 90 ? 'Acute' : degrees === 90 ? 'Right' : degrees < 180 ? 'Obtuse' : 'Straight';
const angles = tool<{ degrees: number; asks: 'size' | 'kind' }>({
  id: 'angles', name: 'Angles and protractor', category: 'geometry', grades: [5, 7],
  make: (grade, rng) => {
    const asks = grade === 5 || rng() < 0.3 ? 'kind' : 'size', degrees = rng() < 0.15 ? 90 : between(3, 34, rng) * 5;
    if (asks === 'kind') return { ask: 'What kind of angle is this?', answer: kindOf(degrees), choices: ['Acute', 'Right', 'Obtuse', 'Straight'], hint: 'Compare it with a square corner, which is 90°.', steps: [`It opens to ${degrees}°.`, degrees === 90 ? 'Exactly 90° is a right angle.' : `${degrees}° is ${degrees < 90 ? 'less' : 'more'} than 90°, so it is ${kindOf(degrees).toLowerCase()}.`], data: { degrees, asks } };
    return { ask: 'How many degrees is this angle?', answer: String(degrees), hint: 'Start from the 0 on the right and count round.', steps: ['Put the centre on the corner and line up the bottom arm with 0.', `The other arm points to ${degrees}°.`], data: { degrees, asks } };
  },
  View: ({ q: { data }, step, shown }) => {
    const [degrees, setDegrees] = useState(data.degrees), frame = useRef(0), open = shown || step > 1 || degrees !== data.degrees || (step > 0 && data.asks === 'kind');
    useEffect(() => () => cancelAnimationFrame(frame.current), []);
    const sweep = (goal: number) => { cancelAnimationFrame(frame.current); const start = performance.now(), time = 500 + goal * 14, tick = (now: number) => { const t = Math.min(1, Math.max(0, (now - start) / time)); setDegrees(Math.round(goal * t)); if (t < 1) frame.current = requestAnimationFrame(tick); }; frame.current = requestAnimationFrame(tick); };
    useSteps(step, (now) => { if (now === 1) sweep(data.degrees); });
    const at = (deg: number, r: number) => ({ x: 350 + Math.cos(deg * Math.PI / 180) * r, y: 420 - Math.sin(deg * Math.PI / 180) * r }), tip = at(degrees, 335);
    return <Sheet label={open ? `An angle of ${degrees} degrees` : 'An angle on a protractor'}>
      <path d="M50 420 A300 300 0 0 1 650 420 Z" fill="#e5f1fa" stroke={BLUE} strokeWidth={4} /><path d="M190 420 A160 160 0 0 1 510 420" fill="none" stroke={BLUE} strokeWidth={1.5} />
      {Array.from({ length: 181 }, (_, d) => { const a = at(d, 300), b = at(d, d % 10 === 0 ? 276 : d % 5 === 0 ? 284 : 291); return <path key={d} d={`M${a.x} ${a.y} L${b.x} ${b.y}`} stroke={INK} strokeWidth={d % 10 ? 1 : 3} />; })}{Array.from({ length: 19 }, (_, i) => { const p = at(i * 10, 254); return <Words key={i} x={p.x} y={p.y} size={18}>{i * 10}</Words>; })}
      <g transform="translate(350 420)"><path d={pie(0, degrees, 95)} fill={GOLD} opacity={0.75} /></g><path d={`M690 420 H350 L${tip.x} ${tip.y}`} fill="none" stroke={CORAL} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />{degrees === 90 && <path d="M350 385 H385 V420" fill="none" stroke={INK} strokeWidth={4} />}
      <Movable {...tip} quick label={`Arm at ${degrees} degrees`} onMove={(p) => { cancelAnimationFrame(frame.current); const a = Math.atan2(420 - p.y, p.x - 350) * 180 / Math.PI; setDegrees(Math.round(a < 0 ? a < -90 ? 180 : 0 : a)); }}><circle r={36} fill="transparent" /><circle r={18} fill={CORAL} stroke="#fff" strokeWidth={4} /></Movable>
      <Words x={350} y={478} size={21} bold={false}>Drag the arm to open and close the angle.</Words>
      <Words x={845} y={70} size={56} colour={CORAL}>{open ? `${degrees}°` : '?'}</Words><Words x={845} y={130} size={26}>{open ? `${kindOf(degrees)} angle` : ''}</Words>
      {[30, 45, 60, 90, 120, 180].map((n, i) => <SheetButton key={n} x={785 + i % 2 * 120} y={210 + Math.floor(i / 2) * 60} w={108} label={`Open to ${n} degrees`} onTap={() => sweep(n)}>{`${n}°`}</SheetButton>)}
    </Sheet>;
  },
});

export const GEOMETRY_TOOLS = [shapes, angles, triangle, area, solids, volume, net, constructions];
