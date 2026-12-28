import { useRef, type PointerEvent } from 'react';
import { H, sheetPoint, W } from '../maths-lab/kit';

export interface Stroke { id: number; colour: string; points: string }
/** Drawing over a model. It lies on top of the picture, so the model underneath is never changed. */
export function Ink({ on, colour, strokes, change }: { on: boolean; colour: string; strokes: Stroke[]; change: (make: (old: Stroke[]) => Stroke[]) => void }) {
  const held = useRef(new Map<number, number>()), next = useRef(0);
  const at = (event: PointerEvent<SVGSVGElement>) => { const p = sheetPoint(event.currentTarget, event.clientX, event.clientY); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; };
  const lift = (event: PointerEvent) => { held.current.delete(event.pointerId); };
  return <svg className="sl-ink" data-on={on} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"
    onPointerDown={(event) => { if (!on || event.button) return; event.currentTarget.setPointerCapture(event.pointerId); const id = Date.now() * 100 + next.current++ % 100, p = at(event); held.current.set(event.pointerId, id); change((old) => [...old, { id, colour, points: `M${p} L${p}` }]); }}
    onPointerMove={(event) => { const id = held.current.get(event.pointerId); if (id === undefined) return; const p = at(event); change((old) => old.map((one) => one.id === id ? { ...one, points: `${one.points} L${p}` } : one)); }} onPointerUp={lift} onPointerCancel={lift}>
    {strokes.map((one) => <path key={one.id} d={one.points} stroke={one.colour} strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>;
}
