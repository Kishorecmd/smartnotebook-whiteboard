import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { layoutLetters, letterScale, LINES, LINES_TOP, STROKE_WIDTH, type PositionedStroke } from './letterStrokes';
import { SIZE, type TracingData } from './model';
import { phonicsSound } from './phonics';
import { playClip } from './sound';

const INK = '#32BDF7', GHOST = '#B4E6FC', DASH = '#6F93A6', LINE = '#5AAED8';
/** Clears the letter bubbles before the lane starts again. */
const ERASE_MS = 520;

const rounded = { fill: 'none', strokeWidth: STROKE_WIDTH, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** The model letter: draws itself stroke by stroke, at an even speed along the whole letter. */
const ModelLetter: React.FC<{ strokes: PositionedStroke[]; run: number; onReplay: () => void }> = ({ strokes, run, onReplay }) => {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const [lengths, setLengths] = useState<number[]>([]);
  useEffect(() => { setLengths(strokes.map((stroke, i) => (stroke.isDot ? 12 : paths.current[i]?.getTotalLength() || 260))); }, [strokes]);
  useEffect(() => {
    let frame = 0;
    const duration = 2150 * Math.max(1, strokes.length / 2), start = performance.now() + 300;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, strokes]);
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let before = 0;
  return <g onClick={onReplay} style={{ cursor: 'pointer' }} role="button" aria-label="Model letter. Tap to watch again">
    {strokes.map((stroke, i) => {
      const length = lengths[i] ?? 260, drawn = Math.min(length, Math.max(0, progress * total - before));
      before += length;
      return <g key={i} transform={`translate(${stroke.offsetX} 0)`}>
        <path d={stroke.d} stroke={GHOST} {...rounded} />
        <path ref={(el) => { paths.current[i] = el; }} d={stroke.d} stroke={INK} {...rounded}
          opacity={drawn > 0.5 ? 1 : 0} strokeDasharray={drawn >= length - 0.5 || stroke.isDot ? undefined : `${drawn} ${length + 40}`} />
      </g>;
    })}
  </g>;
};

/**
 * One child's letter. The ink only moves forward along the letter, so the child must start at the
 * arrow and follow it. Every lane keeps its own pointer: three children can trace at the same time.
 */
const TraceLane: React.FC<{ strokes: PositionedStroke[]; width: number; erasing: boolean; label: string; onDone: () => void }> = ({ strokes, width, erasing, label, onDone }) => {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const lane = useRef<SVGGElement>(null);
  const pointer = useRef<number | null>(null);
  // The pointer can move many times between two renders, so the live position is kept in a ref.
  const at = useRef({ stroke: 0, length: 0, done: false });
  const [, redraw] = useState(0);
  const [lengths, setLengths] = useState<number[]>([]);
  const [off, setOff] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => { setLengths(strokes.map((_, i) => paths.current[i]?.getTotalLength() || 1)); }, [strokes]);

  const follow = (event: React.PointerEvent) => {
    const now = at.current, matrix = lane.current?.getScreenCTM();
    if (now.done || erasing || !matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const stroke = strokes[now.stroke], path = paths.current[now.stroke];
    if (!path) return;
    const localX = x - stroke.offsetX, total = path.getTotalLength();
    let finished = false;
    if (stroke.isDot) {
      const dot = path.getPointAtLength(0);
      finished = Math.hypot(dot.x - localX, dot.y - y) < 40;
    } else {
      // Look only a little way ahead, so a stem that is drawn down and up again cannot be skipped.
      const reach = Math.min(total, now.length + Math.max(46, total * 0.18));
      let best = now.length, distance = Infinity;
      for (let i = 0; i <= 32; i++) {
        const length = now.length + ((reach - now.length) * i) / 32, point = path.getPointAtLength(length);
        const d = Math.hypot(point.x - localX, point.y - y);
        if (d < distance - 0.01) { distance = d; best = length; }
      }
      if (distance > 46) { setOff({ x, y }); return; }
      now.length = Math.min(best, now.length + Math.max(24, total * 0.12));
      finished = now.length >= total * 0.95;
    }
    setOff(null);
    if (finished) {
      if (now.stroke + 1 < strokes.length) at.current = { stroke: now.stroke + 1, length: 0, done: false };
      else { at.current = { ...now, length: total, done: true }; onDone(); }
    }
    redraw((n) => n + 1);
  };
  const release = (event: React.PointerEvent) => { if (pointer.current === event.pointerId) { pointer.current = null; setOff(null); } };

  const { stroke: active, length, done } = at.current;
  const path = paths.current[active], offsetX = strokes[active].offsetX;
  let arrow = null;
  if (path && !done && !erasing) {
    const total = path.getTotalLength(), here = path.getPointAtLength(length);
    const a = path.getPointAtLength(Math.max(0, length - 5)), b = path.getPointAtLength(Math.min(total, length + 5));
    arrow = <g transform={`translate(${here.x + offsetX} ${here.y}) rotate(${strokes[active].isDot ? 90 : (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`} pointerEvents="none">
      <circle r="14" fill="#1599D6" /><path d="M-5 0H5M.5-4.5 5 0 .5 4.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </g>;
  }
  return <g ref={lane} role="img" aria-label={`${label}${done ? ', finished' : ''}`} data-done={done || undefined} style={{ cursor: done ? 'default' : 'grab', touchAction: 'none' }}
    onPointerDown={(event) => { if (pointer.current !== null) return; pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); follow(event); }}
    onPointerMove={(event) => { if (pointer.current === event.pointerId) follow(event); }} onPointerUp={release} onPointerCancel={release}>
    <rect x="0" y="62" width={width} height="250" fill="transparent" />
    {strokes.map((stroke, i) => {
      const total = lengths[i] ?? 1, inked = done || i < active ? total : i === active ? length : 0;
      return <g key={i} transform={`translate(${stroke.offsetX} 0)`}>
        <path ref={(el) => { paths.current[i] = el; }} d={stroke.d} stroke={GHOST} {...rounded} />
        {!stroke.isDot && <path d={stroke.d} fill="none" stroke={DASH} strokeWidth="2.1" strokeDasharray="4 4.5" strokeLinecap="round" />}
        {!erasing && inked > 0 && <path d={stroke.d} stroke={INK} {...rounded} strokeDasharray={inked >= total - 0.5 || stroke.isDot ? undefined : `${inked} ${total + 40}`} />}
        {erasing && inked > 0 && Array.from({ length: Math.max(4, Math.round(inked / 18)) }, (_, k, count = Math.max(4, Math.round(inked / 18))) => {
          const point = paths.current[i]?.getPointAtLength((inked * k) / (count - 1));
          return point && <circle key={k} className="act-bubble" cx={point.x + (k % 2 ? 3 : -3)} cy={point.y} r={4 + (k % 3) * 2.2} fill={INK} />;
        })}
      </g>;
    })}
    {off && <circle cx={off.x} cy={off.y} r="6" fill="#fff" stroke={LINE} strokeWidth="1.5" pointerEvents="none" />}
    {arrow}
    {done && <text className="act-pop" x={width / 2} y="112" textAnchor="middle" fontSize="40">⭐</text>}
  </g>;
};

const PadButton: React.FC<{ x: number; label: string; onPress: () => void; children: React.ReactNode }> = ({ x, label, onPress, children }) => (
  <g className="act-button" role="button" tabIndex={0} aria-label={label} transform={`translate(${x} 514)`} onClick={onPress}
    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPress(); } }}>
    <title>{label}</title>
    <rect y="5" width="72" height="66" rx="16" fill="#1687BE" /><rect width="72" height="66" rx="16" fill="#28AFEA" />
    <g transform="translate(20 17) scale(1.35)" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">{children}</g>
  </g>
);

export const LetterTracing: React.FC<{ data: TracingData }> = ({ data }) => {
  const { strokes, width } = useMemo(() => layoutLetters(data.letters), [data.letters]);
  const [pupils, setPupils] = useState<1 | 2 | 3>(data.pupils);
  const [run, setRun] = useState(0), [round, setRound] = useState(0), [erasing, setErasing] = useState(false);
  // The teacher's own recording, or the phonics sound of the letter.
  const sound = data.sound ?? phonicsSound(data.letters);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const erase = () => {
    window.clearTimeout(timer.current);
    setErasing(true);
    timer.current = window.setTimeout(() => { setErasing(false); setRound((n) => n + 1); }, ERASE_MS);
  };
  const play = useCallback(() => { setRun((n) => n + 1); if (sound) void playClip(sound); }, [sound]);
  const done = useCallback(() => { void playClip(sound); }, [sound]);

  // One child: the model on the left, their letter on the right. More children: a letter each.
  const slots = pupils === 1 ? 2 : pupils, slotW = (SIZE.width - 60) / slots;
  const scale = letterScale(data.letters, width, slotW - 16, 416), lineY = (y: number) => 84 + (y - LINES_TOP) * scale;
  const place = (slot: number) => `translate(${30 + slotW * slot + (slotW - width * scale) / 2} ${lineY(0)}) scale(${scale})`;
  return <svg className="act-svg" viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} aria-label={`Trace the letter ${data.letters}`}>
    <rect width={SIZE.width} height={SIZE.height} rx="34" fill="#D6F1FD" />
    <text x="34" y="54" fontSize="27" fontWeight="700" fill="#137FB5">{pupils === 1 ? 'Watch, then trace the letter' : 'Trace the letter'}</text>
    <g role="group" aria-label="Number of children">
      {([1, 2, 3] as const).map((count, i) => <g key={count} className="act-button" role="button" tabIndex={0} aria-pressed={pupils === count} aria-label={`${count} ${count === 1 ? 'child' : 'children'}`}
        transform={`translate(${702 + i * 158} 18)`} onClick={() => { setPupils(count); setRound((n) => n + 1); }}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setPupils(count); setRound((n) => n + 1); } }}>
        <rect width="148" height="50" rx="25" fill={pupils === count ? '#1687BE' : '#fff'} /><text x="74" y="33" textAnchor="middle" fontSize="22" fontWeight="700" fill={pupils === count ? '#fff' : '#17324D'}>{count} {count === 1 ? 'child' : 'children'}</text>
      </g>)}
    </g>
    {[LINES.ascender, LINES.middle, LINES.base].map((y) => <line key={y} x1="30" x2={SIZE.width - 30} y1={lineY(y)} y2={lineY(y)} stroke={LINE} strokeWidth="3" strokeDasharray={y === LINES.middle ? '11 9' : undefined} />)}
    {pupils === 1 && <g transform={place(0)}><ModelLetter strokes={strokes} run={run} onReplay={play} /></g>}
    {Array.from({ length: pupils }, (_, i) => <g key={`${pupils}-${i}-${round}`} transform={place(pupils === 1 ? 1 : i)}>
      <TraceLane strokes={strokes} width={width} erasing={erasing} label={`Child ${i + 1}: trace ${data.letters}`} onDone={done} />
    </g>)}
    {(pupils === 1 || sound) && <PadButton x={518} label={pupils === 1 ? 'Watch the letter' : 'Play the sound'} onPress={play}><path d="M7 5 19 12 7 19Z" fill="#fff" /></PadButton>}
    <PadButton x={pupils === 1 || sound ? 610 : 564} label="Erase and try again" onPress={erase}><path d="M20 20H7l-4-4a2.8 2.8 0 0 1 0-4L13 2l9 9-9 9M17 17 7 7" /></PadButton>
  </svg>;
};
