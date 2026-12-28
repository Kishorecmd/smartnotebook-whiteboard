import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rememberScale } from './screenScale';

const REAL = [{ name: 'Bank or ID card', wide: 8.56, high: 5.4 }, { name: 'A4 paper, long side', wide: 29.7, high: 21 }];

/** Works out how many pixels make a real centimetre, by matching something of a known size held against the screen. */
export function MatchCard({ start, close, onMatch }: { start: number; close: () => void; onMatch: (pixelsPerCm: number) => void }) {
  const [item, setItem] = useState(REAL[0]), [scale, setScale] = useState(start), dialog = useRef<HTMLDialogElement>(null);
  const most = Math.max(12, Math.min(300, (window.innerWidth - 60) / item.wide));
  const size = Math.min(scale, most), edge = useRef<number | null>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const set = (value: number) => setScale(Math.max(10, Math.min(most, Math.round(value * 10) / 10)));
  return createPortal(<dialog ref={dialog} onCancel={close} onKeyDown={(event) => event.stopPropagation()} aria-label="Match a card to set the ruler" className="m-auto max-h-full max-w-full overflow-auto rounded-2xl border-0 bg-white p-5 text-slate-900">
    <h2 className="m-0 mb-1 text-xl font-bold">Match a real card</h2><p className="m-0 mb-3">Hold it flat against the screen on the blue shape. Slide until the edges match.</p>
    <div className="mb-3 flex flex-wrap gap-2">{REAL.map((one) => <button key={one.name} type="button" aria-pressed={one === item} onClick={() => setItem(one)} className={`rounded-xl border px-4 py-2 font-bold ${one === item ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white'}`}>{one.name}</button>)}</div>
    <div className="relative rounded-lg border-2 border-blue-600 bg-blue-100" style={{ width: item.wide * size, height: Math.min(item.high * size, window.innerHeight * 0.45), touchAction: 'none', boxSizing: 'border-box' }}
      onPointerDown={(event) => { edge.current = event.clientX - item.wide * size; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => { if (edge.current !== null) set((event.clientX - edge.current) / item.wide); }} onPointerUp={() => { edge.current = null; }} onPointerCancel={() => { edge.current = null; }} />
    <input type="range" aria-label="Card size on the screen" className="mt-3 block h-11 w-full min-w-64" min={10} max={most} step={0.1} value={size} onChange={(event) => set(Number(event.target.value))} />
    <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => { rememberScale(size); onMatch(size); }} className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">It matches</button><button type="button" onClick={close} className="rounded-xl border border-slate-300 px-5 py-3 font-bold">Cancel</button></div>
    <p className="m-0 mt-2 text-sm">New rulers on this screen will use this size. It is true to life when the board is at 100% zoom.</p>
  </dialog>, document.body);
}
