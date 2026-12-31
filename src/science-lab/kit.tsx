import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { playRight, playTryAgain, say } from '../games/feedback';
import { seeded, shuffle } from '../games/random';
import type { Point } from '../types';
import type { Grade } from '../maths-lab/logic';
import { CORAL, GOLD, GREEN, INK, LINE, Movable, moveTo, PALE, Picture, Sheet, SheetButton, sheetPoint, Words } from '../maths-lab/kit';
import { clamp, type Reading } from './logic';
import type { Task } from './tasks';
import { MemoryContext, useKept, usePaused, useSettings, useSteps } from './memory';

export type Group = 'plants' | 'animals' | 'body' | 'space' | 'weather' | 'materials' | 'forces' | 'energy' | 'environment' | 'measure' | 'experiment';
export interface ViewProps {
  /** Seconds the model has been playing. */
  t: number;
  /** How many of the model's stages have been shown. */
  stage: number;
  labels: boolean; grade: Grade; pace: number;
  /** Tells the lab what "Record" should write down. */
  read: (reading: Reading | null) => void;
  /** The lab's own Play button, for models that also show one in the picture. */
  playing?: boolean; play?: () => void;
}
/** A question: what to ask, the answer, wrong choices, the reason, and the youngest class it suits. */
export type Ask = [ask: string, answer: string, wrong: string[], why: string, from?: Grade];
export interface Model {
  id: string; name: string; group: Group; grades: [Grade, Grade];
  /** Mitu's opening question. */
  ask: string;
  stages: string[];
  /** Something moves, so Play and Slow make sense. */
  moves?: boolean;
  /** Playing also walks through the stages. */
  auto?: boolean;
  /** The names are the answers, so they start hidden. */
  puzzle?: boolean;
  quiz: Ask[]; View: ComponentType<ViewProps>;
  /** Checks and challenges with hints, reasons and another try. */
  tasks?: Task[];
}

export const SKY = '#d8ecf7', SOIL = '#8a5f3c', LEAF = '#4f9d55', WATER = '#5aa9dc', SUN = '#f7c640', SKIN = '#c98f63';

/** `more` is what the numbers alone do not show. With no numbers yet, there is nothing to record. */
export function useReading(read: ViewProps['read'], at: string, values: Record<string, number | null>, unit: string, more: Pick<Reading, 'looks' | 'note'> = {}) {
  const text = Object.keys(values).length ? JSON.stringify({ at, values, unit, ...more }) : 'null';
  const memory = useContext(MemoryContext)?.memory;
  useEffect(() => { const now = JSON.parse(text) as Reading | null; if (memory) memory.reading = now; read(now); return () => read(null); }, [read, text, memory]);
}
/** A list of names for a report. */
export const named = (list: string[]) => list.length ? list.join(', ') : 'Nothing yet';
const QUIET = '(prefers-reduced-motion: reduce)';
const watchQuiet = (tell: () => void) => { const media = globalThis.matchMedia?.(QUIET); media?.addEventListener('change', tell); return () => media?.removeEventListener('change', tell); };
export const lessMotion = () => globalThis.matchMedia?.(QUIET).matches ?? false;
/** The model's clock. When the device asks for less motion it moves in still steps, once a second. */
export const useCalm = (t: number) => useSyncExternalStore(watchQuiet, lessMotion, () => false) ? Math.floor(t) : t;
/** Calls `act` once for every whole beat of the model's clock. */
export function useBeat(t: number, seconds: number, act: () => void) {
  const beat = Math.floor(t / seconds), last = useRef(beat), latest = useRef(act);
  useEffect(() => { latest.current = act; });
  useEffect(() => { if (beat > last.current) latest.current(); last.current = beat; }, [beat]);
}
/** A short event, such as a ball falling, that runs from 0 to 1 when started. It waits while the model is out of sight. */
export function useRun(pace: number, done?: () => void): { part: number | null; start: (seconds: number) => void; stop: () => void } {
  const [run, setRun] = useKept<{ part: number; seconds: number; go: number } | null>('run', null), paused = usePaused(), latest = useRef({ pace, done, run });
  useEffect(() => { latest.current = { pace, done, run }; });
  const going = !!run && run.part < 1 && !paused, go = run?.go;
  useEffect(() => {
    if (!going) return;
    const { part, seconds } = latest.current.run!;
    let frame = 0, gone = part * seconds, before = performance.now();
    const tick = (now: number) => { gone += Math.min(120, Math.max(0, now - before)) / 1000 * latest.current.pace; before = now; const next = Math.min(1, gone / seconds); setRun((old) => old && { ...old, part: next }); if (next < 1) frame = requestAnimationFrame(tick); else latest.current.done?.(); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [going, go, setRun]);
  const start = useCallback((seconds: number) => setRun((old) => ({ part: 0, seconds, go: (old?.go ?? 0) + 1 })), [setRun]), stop = useCallback(() => setRun(null), [setRun]);
  return { part: run?.part ?? null, start, stop };
}

/** A label with a line to the thing it names. */
export const Tag = ({ x, y, tx, ty, show = true, children }: { x: number; y: number; tx: number; ty: number; show?: boolean; children: string }) => {
  if (!show) return null;
  const w = children.length * 12.6 + 26;
  return <g className="ml-appear" pointerEvents="none"><path d={`M${x} ${y} L${tx} ${ty}`} stroke="#fff" strokeWidth={6} opacity={0.75} /><path d={`M${x} ${y} L${tx} ${ty}`} stroke={INK} strokeWidth={2.5} /><circle cx={tx} cy={ty} r={5.5} fill={INK} stroke="#fff" strokeWidth={1.5} /><rect x={x - w / 2} y={y - 19} width={w} height={38} rx={12} fill="#fff" stroke={INK} strokeWidth={2} /><Words x={x} y={y + 1} size={22}>{children}</Words></g>;
};
export const Pick = <T extends string | number>({ x, y, w, options, value, onPick, name }: { x: number; y: number; w: number; options: [T, string][]; value: T; onPick: (to: T) => void; name?: string }) => <>{options.map(([id, text], i) => <SheetButton key={id} x={x + (i - (options.length - 1) / 2) * (w + 8)} y={y} w={w} label={name ? `${name}: ${text}` : text} on={id === value} onTap={() => onPick(id)}>{text}</SheetButton>)}</>;
/** A slider drawn on the sheet. */
export const Slide = ({ x, y, w, min, max, by = 1, value, onSlide, label, left, right }: { x: number; y: number; w: number; min: number; max: number; by?: number; value: number; onSlide: (to: number) => void; label: string; left?: string; right?: string }) => {
  const set = (event: React.PointerEvent<SVGGElement>) => { const p = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY); onSlide(clamp(min + Math.round((p.x - x) / w * (max - min) / by) * by, min, max)); }, at = x + (value - min) / (max - min) * w;
  return <g className="ml-tap" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} onPointerDown={(event) => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); set(event); }} onPointerMove={(event) => { if (event.buttons) set(event); }}
    onKeyDown={(event) => { const way = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (way) { event.preventDefault(); onSlide(clamp(value + way * by, min, max)); } }}>
    <rect x={x - 26} y={y - 28} width={w + 52} height={56} fill="transparent" /><rect x={x} y={y - 6} width={w} height={12} rx={6} fill={LINE} /><rect x={x} y={y - 6} width={at - x} height={12} rx={6} fill={GREEN} /><circle cx={at} cy={y} r={20} fill={GOLD} stroke={INK} strokeWidth={3} />
    {left && <Words x={x - 34} y={y} at="end" size={20}>{left}</Words>}{right && <Words x={x + w + 34} y={y} at="start" size={20}>{right}</Words>}
  </g>;
};
/** A place under the picture for the same buttons at full size, when the picture itself is small. */
export const BelowContext = createContext<HTMLElement | null>(null);
export interface DockButton { x: number; y: number; w: number; text: string; label?: string; /** Clearer words where there is no picture around the button. */ alone?: string; on?: boolean; act: () => void }
export const picks = <T extends string | number>(x: number, y: number, w: number, options: [T, string][], value: T, act: (to: T) => void, name?: string): DockButton[] => options.map(([id, text], i) => ({ x: x + (i - (options.length - 1) / 2) * (w + 8), y, w, text, label: name ? `${name}: ${text}` : text, on: id === value, act: () => act(id) }));
/** A model's controls. Phones and upright tablets show them under the picture, big enough for fingers, with `say` in words that can be read there. */
export function Dock({ say: line, buttons = [], slides = [] }: { say: string; buttons?: DockButton[]; slides?: Parameters<typeof Slide>[0][] }) {
  const below = useContext(BelowContext);
  return <><g className="sl-on-sheet">{buttons.map((one) => <SheetButton key={one.label ?? one.text} x={one.x} y={one.y} w={one.w} label={one.label} on={one.on} onTap={one.act}>{one.text}</SheetButton>)}{slides.map((one) => <Slide key={one.label} {...one} />)}</g>
    {below && createPortal(<><p>{line}</p>{slides.map((one) => <label key={one.label}><span>{one.label}</span><input type="range" min={one.min} max={one.max} step={one.by ?? 1} value={one.value} onChange={(event) => one.onSlide(Number(event.target.value))} /></label>)}<div>{buttons.map((one) => <button key={one.label ?? one.text} type="button" aria-label={one.label} aria-pressed={one.on} onClick={one.act}>{one.alone ?? one.text}</button>)}</div></>, below)}</>;
}
/** A part of the picture that turns when it is dragged and zooms with two fingers, a wheel, or plus and minus. */
export function Turner({ label, onTurn, onZoom, children }: { label: string; onTurn: (across: number, down: number) => void; onZoom: (by: number) => void; children: ReactNode }) {
  const area = useRef<SVGGElement>(null), held = useRef(new Map<number, Point>()), moved = useRef(false), latest = useRef(onZoom);
  useEffect(() => { latest.current = onZoom; });
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => { event.preventDefault(); latest.current(event.deltaY < 0 ? 1.12 : 1 / 1.12); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const at = (event: React.PointerEvent<SVGGElement>) => sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY), lift = (event: React.PointerEvent) => { held.current.delete(event.pointerId); };
  return <g ref={area} className="ml-turn sl-turn" role="group" tabIndex={0} aria-label={label}
    onPointerDown={(event) => { if (event.button) return; if (!held.current.size) moved.current = false; held.current.set(event.pointerId, at(event)); if (held.current.size > 1) { moved.current = true; for (const id of held.current.keys()) event.currentTarget.setPointerCapture(id); } }}
    onPointerMove={(event) => {
      const before = held.current.get(event.pointerId);
      if (!before) return;
      if (!event.buttons) { lift(event); return; }
      const now = at(event), other = [...held.current].find(([id]) => id !== event.pointerId)?.[1];
      if (other) onZoom(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(20, Math.hypot(before.x - other.x, before.y - other.y)));
      else { if (!moved.current && Math.hypot(now.x - before.x, now.y - before.y) < 8) return; if (!moved.current) { moved.current = true; event.currentTarget.setPointerCapture(event.pointerId); } onTurn(now.x - before.x, now.y - before.y); }
      held.current.set(event.pointerId, now);
    }} onPointerUp={lift} onPointerCancel={lift}
    onClickCapture={(event) => { if (moved.current) { event.stopPropagation(); moved.current = false; } }}
    onKeyDown={(event) => { const way = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[event.key]; if (way) { event.preventDefault(); onTurn(way[0], way[1]); } else if (event.key === '+' || event.key === '=') onZoom(1.25); else if (event.key === '-') onZoom(0.8); }}>{children}</g>;
}
export const Sun = ({ x, y, r = 40 }: { x: number; y: number; r?: number }) => <g>{Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5; return <path key={i} d={`M${x + Math.cos(a) * r * 1.2} ${y + Math.sin(a) * r * 1.2} L${x + Math.cos(a) * r * 1.6} ${y + Math.sin(a) * r * 1.6}`} stroke={SUN} strokeWidth={r / 7} strokeLinecap="round" />; })}<circle cx={x} cy={y} r={r} fill={SUN} /></g>;
export const Cloud = ({ x, y, size = 1, dark }: { x: number; y: number; size?: number; dark?: boolean }) => <g transform={`translate(${x} ${y}) scale(${size})`} fill={dark ? '#8d9dab' : '#fff'} stroke={dark ? '#6f8090' : '#bcd0dc'} strokeWidth={2}><path d="M-62 26 C-92 26 -92 -10 -62 -10 C-60 -42 -14 -50 0 -28 C20 -46 58 -34 56 -6 C86 -6 86 26 58 26 Z" /></g>;

/* Sort into groups */
export interface Sortable { name: string; pic: string | ReactNode; bin: number; why: string }
const pictureOf = (pic: string | ReactNode, size: number) => typeof pic === 'string' ? <Picture size={size}>{pic}</Picture> : <g transform={`scale(${size / 60})`}>{pic}</g>;
/** A name under a picture, on two lines when it is long. */
const Caption = ({ w, children }: { w: number; children: string }) => {
  const words = children.split(' '), cut = children.length * 17 * 0.56 > w && words.length > 1 ? words.map((_, i) => i).slice(1).sort((a, b) => Math.max(words.slice(0, a).join(' ').length, words.slice(a).join(' ').length) - Math.max(words.slice(0, b).join(' ').length, words.slice(b).join(' ').length))[0] : 0, lines = cut ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [children], size = Math.min(17, w / Math.max(...lines.map((one) => one.length)) / 0.56);
  return <>{lines.map((one, i) => <Words key={one} x={0} y={lines.length > 1 ? 19 + i * 17 : 32} size={size}>{one}</Words>)}</>;
};
/** Children drag each picture to where it belongs. Each step of the lab places one with its reason. */
export function Sorter({ stage, bins, things }: { stage: number; bins: { name: string; pic?: string; fill: string }[]; things: Sortable[] }) {
  const n = things.length, gap = 960 / n, home = (id: number) => ({ x: 20 + gap * (id + 0.5), y: 430 }), wide = 960 / bins.length, card = Math.min(124, gap - 8, wide / 2 - 10), fit = Math.floor((wide - 8) / (card + 4));
  const [list, setList] = useKept('list', () => things.map((_, id) => ({ id, done: false, ...home(id) }))), [word, setWord] = useKept<{ text: string; good: boolean } | null>('word', null);
  const seat = (id: number) => { const same = things.map((one, i) => ({ bin: one.bin, i })).filter((one) => one.bin === things[id].bin), k = same.findIndex((one) => one.i === id), across = Math.min(fit, same.length); return { x: 20 + wide * (things[id].bin + 0.5) + (k % across - (across - 1) / 2) * (card + 4), y: 135 + Math.floor(k / across) * 101, done: true }; };
  const place = (id: number) => { setList((all) => moveTo(all, id, seat(id))); setWord({ text: things[id].why, good: true }); };
  const drop = (id: number, at: Point) => {
    const bin = at.y < 345 ? clamp(Math.floor((at.x - 20) / wide), 0, bins.length - 1) : -1;
    if (bin === things[id].bin) { place(id); playRight(); return; }
    setList((all) => moveTo(all, id, { ...home(id), done: false }));
    if (bin >= 0) { setWord({ text: `Not there. Think about the ${things[id].name.toLowerCase()} again.`, good: false }); playTryAgain(); }
  };
  useSteps(stage, (k) => { if (k <= n) place(k - 1); });
  useSettings({ Sorted: `${list.filter((one) => one.done).length} of ${n}` });
  return <Sheet label="Pictures to sort">
    {bins.map((bin, i) => <g key={bin.name}><rect x={24 + wide * i} y={12} width={wide - 8} height={330} rx={22} fill={bin.fill} stroke={LINE} strokeWidth={2} /><Words x={20 + wide * (i + 0.5)} y={48} size={Math.min(26, wide / (bin.name.length + 4) / 0.58)}>{bin.pic ? `${bin.pic} ${bin.name}` : bin.name}</Words></g>)}
    <Words x={500} y={366} size={22} colour={word?.good === false ? CORAL : GREEN}>{word?.text ?? 'Drag each picture to where it belongs.'}</Words>
    {list.map(({ id, x, y, done }) => <Movable key={id} x={x} y={y} label={things[id].name} onMove={(to) => setList((all) => moveTo(all, id, to))} onDrop={(to) => drop(id, to)} onTap={() => say(things[id].name)}><rect x={-card / 2} y={-44} width={card} height={94} rx={16} fill="#fff" stroke={done ? GREEN : LINE} strokeWidth={done ? 4 : 2} /><g transform="translate(0 -17)">{pictureOf(things[id].pic, 42)}</g><Caption w={card - 10}>{things[id].name}</Caption></Movable>)}
  </Sheet>;
}

/* Put in order */
export interface Orderable { name: string; pic: string | ReactNode; say: string; tap?: string }
export function Orderer({ stage, cards, seed, note, round, top }: { stage: number; cards: Orderable[]; seed: number; note?: string; round?: boolean; top?: ReactNode }) {
  const n = cards.length, gap = 960 / n, w = Math.min(170, gap - 34), x = (i: number) => 20 + gap * (i + 0.5);
  const [start] = useState(() => { let order = shuffle(cards.map((_, i) => i), seeded(seed)); if (order.every((one, i) => one === i)) order = [...order.slice(1), order[0]]; return order; });
  const [list, setList] = useKept('list', () => start.map((id, i) => ({ id, slot: null as number | null, x: x(i), y: 405, home: i }))), [word, setWord] = useKept('word', '');
  const put = <T extends { home: number }>(one: T, slot: number | null) => ({ ...one, slot, x: slot === null ? x(one.home) : x(slot), y: slot === null ? 405 : 140 });
  const drop = (id: number, at: Point) => {
    const mine = list.find((one) => one.id === id)!, slot = at.y < 265 ? clamp(Math.floor((at.x - 20) / gap), 0, n - 1) : null, there = slot === null ? undefined : list.find((one) => one.slot === slot && one.id !== id);
    const next = list.map((one) => one.id === id ? put(one, slot) : one === there ? put(one, mine.slot) : one);
    setList(next); setWord('');
    if (next.every((one) => one.slot !== null)) { if (next.every((one) => one.slot === one.id)) playRight(); else playTryAgain(); }
  };
  useSteps(stage, (k) => setList((all) => { const there = all.find((one) => one.slot === k - 1 && one.id !== k - 1); return all.map((one) => one.id === k - 1 ? put(one, k - 1) : one === there ? put(one, null) : one); }));
  const full = list.every((one) => one.slot !== null), right = full && list.every((one) => one.slot === one.id);
  useSettings({ 'In the right place': `${list.filter((one) => one.slot === one.id).length} of ${n}` });
  return <Sheet label={right ? 'The cards are in order' : 'Cards to put in order'}>
    {cards.map((_, i) => <g key={i}><rect x={x(i) - w / 2 - 4} y={48} width={w + 8} height={184} rx={20} fill={PALE} stroke={LINE} strokeWidth={3} strokeDasharray="10 8" />{!top && <Words x={x(i)} y={26} size={24}>{i + 1}</Words>}{i < n - 1 && <path d={`M${x(i) + w / 2 + 8} 140 H${x(i + 1) - w / 2 - 14} m-9 -9 l9 9 l-9 9`} stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />}</g>)}
    {top}
    {round && <path d={`M${x(n - 1)} 236 V262 H${x(0)} V240 m-9 9 l9 -9 l9 9`} fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" />}
    <Words x={500} y={287} size={22} colour={full && !right ? CORAL : GREEN}>{word || (right ? note ?? 'In order!' : full ? 'Look at the red cards again.' : 'Drag the cards into order.')}</Words>
    {list.map(({ id, x: left, y, slot }) => <Movable key={id} x={left} y={y} label={cards[id].name} onMove={(to) => setList((all) => moveTo(all, id, to))} onDrop={(to) => drop(id, to)} onTap={() => { setWord((right && cards[id].tap) || ''); say(cards[id].name); }}><rect x={-w / 2} y={-86} width={w} height={172} rx={18} fill={full && slot !== id ? '#fbe1db' : '#fff'} stroke={right ? GREEN : full && slot !== id ? CORAL : LINE} strokeWidth={4} /><g transform="translate(0 -20)">{pictureOf(cards[id].pic, Math.min(92, w * 0.7))}</g><Words x={0} y={62} size={Math.min(22, (w - 14) / cards[id].name.length / 0.57)}>{cards[id].name}</Words></Movable>)}
  </Sheet>;
}

/* Label a drawing */
export interface Spot { name: string; x: number; y: number; at: [number, number]; say: string }
/** Name cards are dragged to boxes that point at the parts of a drawing. */
export function Labeller({ stage, labels, spots, seed, children }: { stage: number; labels: boolean; spots: Spot[]; seed: number; children: ReactNode }) {
  const [order] = useState(() => shuffle(spots.map((_, i) => i), seeded(seed))), tall = Math.min(74, 440 / spots.length), home = (id: number) => ({ x: 112, y: 62 + order.indexOf(id) * tall });
  const [list, setList] = useKept('list', () => spots.map((_, id) => ({ id, done: false, ...home(id) }))), [word, setWord] = useKept<string>('word', 'Drag each name to its place.');
  const place = (id: number) => { setList((all) => moveTo(all, id, { x: spots[id].x, y: spots[id].y, done: true })); setWord(''); };
  const drop = (id: number, at: Point) => {
    if (at.x < 240) { setList((all) => moveTo(all, id, { ...home(id), done: false })); return; }
    const near = spots.map((one, i) => ({ i, far: Math.hypot(one.x - at.x, one.y - at.y) })).sort((a, b) => a.far - b.far)[0];
    if (near.i === id && near.far < 130) { place(id); playRight(); return; }
    setList((all) => moveTo(all, id, { ...home(id), done: false })); setWord('Not there. Try another place.'); playTryAgain();
  };
  useSteps(stage, (k) => { if (k <= spots.length) place(k - 1); });
  useSettings({ 'Names placed': `${list.filter((one) => one.done).length} of ${spots.length}` });
  const open = spots.map((_, id) => labels || list[id].done);
  return <Sheet label="A drawing to label">
    <rect x={10} y={10} width={204} height={500} rx={20} fill={PALE} />{children}
    {spots.map((one, i) => <g key={one.name}><path d={`M${one.x} ${one.y} L${one.at[0]} ${one.at[1]}`} stroke={INK} strokeWidth={2.5} /><circle cx={one.at[0]} cy={one.at[1]} r={6} fill={INK} /><rect x={one.x - 88} y={one.y - 26} width={176} height={52} rx={14} fill="#fff" stroke={LINE} strokeWidth={3} strokeDasharray="8 7" />{open[i] && !list[i].done && <Words x={one.x} y={one.y + 1} size={23} colour={GREEN}>{one.name}</Words>}</g>)}
    {list.map(({ id, x, y, done }) => <Movable key={id} x={x} y={y} label={spots[id].name} onMove={(to) => setList((all) => moveTo(all, id, to))} onDrop={(to) => drop(id, to)} onTap={() => { say(`${spots[id].name}. ${spots[id].say}`); }}><rect x={-88} y={-26} width={176} height={52} rx={14} fill={done ? '#d9eedd' : '#fff'} stroke={done ? GREEN : GOLD} strokeWidth={4} /><Words x={0} y={1} size={Math.min(24, 156 / spots[id].name.length / 0.56)}>{spots[id].name}</Words></Movable>)}
    {(word || list.every((one) => one.done)) && <g><rect x={650} y={482} width={338} height={34} rx={12} fill="#fff" opacity={0.93} /><Words x={819} y={500} size={20} colour={GREEN}>{list.every((one) => one.done) ? 'All the names are in place!' : word}</Words></g>}
  </Sheet>;
}
export const sorter = (one: Omit<Model, 'stages' | 'View'> & { bins: { name: string; pic?: string; fill: string }[]; things: Sortable[] }): Model => ({ ...one, stages: one.things.map((thing) => thing.why), View: ({ stage }) => <Sorter stage={stage} bins={one.bins} things={one.things} /> });

/** A value that the clock moves along and a slider can also set. It goes round again after `length`. */
export function useSyncedTime(t: number, perSecond: number, length: number, from: number): [number, (to: number) => void] {
  const [base, setBase] = useKept('base', { value: from, t: 0 }), now = base.value + (t - base.t) * perSecond;
  return [((now % length) + length) % length, (to: number) => setBase({ value: to, t })];
}
