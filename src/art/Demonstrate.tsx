import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Footprints, Pause, Play, Plus, RotateCcw, Split } from 'lucide-react';
import { useWhiteboardStore } from '../store';
import type { WhiteboardObject } from '../types';
import { FloatingPanel } from './FloatingPanel';
import { buildReplay, replayAt, splitIntoSteps } from './replay';

const NONE: WhiteboardObject[] = [];
const usePageObjects = () => useWhiteboardStore((s) => s.document.pages[s.activePageIndex]?.objects) ?? NONE;

/** Mirror and radial drawing, and the two ways of showing the class how a drawing is made. */
export const MorePanel: React.FC<{ onReplay: () => void; onSteps: () => void }> = ({ onReplay, onSteps }) => {
  const engine = useWhiteboardStore((s) => s.engine);
  const symmetry = useWhiteboardStore((s) => s.toolSettings.art?.symmetry);
  const setArtOptions = useWhiteboardStore((s) => s.setArtOptions);
  const start = (kind: 'mirror' | 'radial', count = 8) => {
    if (!engine) return;
    const board = engine.getCanvas().getBoundingClientRect();
    // The middle of the page shown, where a designed page also has its middle.
    const centre = engine.getTransformer().screenToWorld({ x: board.width / 2, y: board.height * 0.45 });
    setArtOptions({ symmetry: { kind, count, x: centre.x, y: symmetry?.y ?? centre.y } });
  };
  return <div className="art-pop art-more" role="group" aria-label="Create">
    <h3>Draw in symmetry</h3>
    <div className="art-kinds">
      <button type="button" aria-pressed={!symmetry} onClick={() => setArtOptions({ symmetry: undefined })}>Off</button>
      <button type="button" aria-pressed={symmetry?.kind === 'mirror'} onClick={() => start('mirror')}>Mirror</button>
      <button type="button" aria-pressed={symmetry?.kind === 'radial'} onClick={() => start('radial')}>Rangoli</button>
    </div>
    {symmetry?.kind === 'radial' && <div className="art-kinds" role="group" aria-label="How many parts">
      {[4, 6, 8, 12, 16].map((count) => <button key={count} type="button" aria-pressed={symmetry.count === count} onClick={() => setArtOptions({ symmetry: { ...symmetry, count } })}>{count}</button>)}
    </div>}
    <p>{symmetry?.kind === 'radial' ? 'For rangoli, kolam and mandalas.' : 'Mirror is for butterflies, leaves and faces.'}</p>
    <h3>Show how it is drawn</h3>
    <div className="art-row"><button type="button" onClick={onReplay}><Play size={18} />Replay</button><button type="button" onClick={onSteps}><Footprints size={18} />Step by step</button></div>
  </div>;
};

/** Draws the page again from the beginning, as the teacher drew it. */
export const ReplayPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const engine = useWhiteboardStore((s) => s.engine);
  const objects = usePageObjects();
  const replay = useMemo(() => buildReplay(objects), [objects]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const at = useRef(0);
  const ready = replay.parts.length > 0;

  useEffect(() => {
    if (!playing || !ready) return;
    let last = performance.now(), frame = 0;
    const step = (now: number) => {
      at.current = Math.min(replay.length, at.current + (now - last) * speed);
      last = now;
      setTime(at.current);
      if (at.current >= replay.length) setPlaying(false);
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, ready, replay, speed]);

  useEffect(() => { engine?.getRenderer().setReplay(ready ? replayAt(replay, time) : null); }, [engine, ready, replay, time]);
  useEffect(() => () => engine?.getRenderer().setReplay(null), [engine]);
  // Drawing on the page means the demonstration is over: show all of it.
  useEffect(() => {
    const away = (event: PointerEvent) => { if (event.target instanceof HTMLCanvasElement && !event.target.closest('.wb-ui,.art-panel')) onClose(); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [onClose]);

  const go = (to: number) => { at.current = to; setTime(to); };
  return <FloatingPanel title="Replay" className="art-demo" onClose={onClose}>
    {!ready ? <p>Draw something first. Then play it back for the class.</p> : <>
      <div className="art-row">
        <button type="button" className="art-go" onClick={() => { if (time >= replay.length) go(0); setPlaying(!playing); }}>{playing ? <><Pause size={20} />Pause</> : <><Play size={20} />Play</>}</button>
        <button type="button" onClick={() => { go(0); setPlaying(true); }}><RotateCcw size={18} />Again</button>
      </div>
      <input type="range" min={0} max={Math.ceil(replay.length)} value={Math.round(time)} aria-label="Place in the replay" onChange={(event) => { setPlaying(false); go(Number(event.target.value)); }} />
      <div className="art-kinds" role="group" aria-label="Speed">{([[0.5, 'Slow'], [1, 'Normal'], [2, 'Fast']] as const).map(([rate, name]) =>
        <button key={rate} type="button" aria-pressed={speed === rate} onClick={() => setSpeed(rate)}>{name}</button>)}</div>
    </>}
  </FloatingPanel>;
};

/** Moves through the stages of a drawing. New drawing joins the stage that is showing. */
export const StepControls: React.FC = () => {
  const objects = usePageObjects();
  const step = useWhiteboardStore((s) => s.toolSettings.art?.step);
  const setArtOptions = useWhiteboardStore((s) => s.setArtOptions);
  const last = Math.max(1, step ?? 1, ...objects.map((object) => object.artStep ?? 0));
  const now = step ?? last;
  return <>
    <div className="art-step">
      <button type="button" aria-label="Step before" disabled={now <= 1} onClick={() => setArtOptions({ step: now - 1 })}><ChevronLeft size={26} /></button>
      <b role="status">Step {now} of {last}</b>
      <button type="button" aria-label="Next step" disabled={now >= last} onClick={() => setArtOptions({ step: now + 1 })}><ChevronRight size={26} /></button>
    </div>
    <div className="art-row">
      <button type="button" disabled={now === 1} onClick={() => setArtOptions({ step: 1 })}><RotateCcw size={18} />From the start</button>
      <button type="button" disabled={now === last} onClick={() => setArtOptions({ step: last })}>Show all</button>
    </div>
  </>;
};

export const StepsPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const engine = useWhiteboardStore((s) => s.engine);
  const objects = usePageObjects();
  const setArtOptions = useWhiteboardStore((s) => s.setArtOptions);
  const last = Math.max(0, ...objects.map((object) => object.artStep ?? 0));
  const parts = useMemo(() => buildReplay(objects).parts.length, [objects]);
  const [began, setBegan] = useState(false);

  // The page stays whole for everyone else: steps only hide things while this panel is open.
  useEffect(() => {
    const { document: board, activePageIndex } = useWhiteboardStore.getState();
    const most = Math.max(0, ...(board.pages[activePageIndex]?.objects ?? NONE).map((object) => object.artStep ?? 0));
    if (most) setArtOptions({ step: most });
    return () => setArtOptions({ step: undefined });
  }, [setArtOptions]);

  const split = (count: number) => {
    engine?.replaceObjects(splitIntoSteps(objects, count), 'Split into steps');
    setArtOptions({ step: 1 });
  };
  const add = () => { setBegan(true); setArtOptions({ step: Math.max(last, useWhiteboardStore.getState().toolSettings.art?.step ?? 0) + 1 }); };
  return <FloatingPanel title="Step by step" className="art-demo" onClose={onClose}>
    {(last > 0 || began) && <><StepControls /><button type="button" className="art-wide" onClick={add}><Plus size={18} />Add a step</button></>}
    {!last && !began && <>
      <p>Show a drawing to the class one stage at a time.</p>
      {parts > 1 && <><h3><Split size={16} /> Split this drawing into</h3>
        <div className="art-kinds">{[3, 4, 5, 6].filter((count) => count <= parts).concat(parts === 2 ? [2] : []).map((count) => <button key={count} type="button" onClick={() => split(count)}>{count} steps</button>)}</div></>}
      <button type="button" className="art-wide" onClick={() => { setBegan(true); setArtOptions({ step: 1 }); }}><Plus size={18} />Draw it step by step</button>
    </>}
    {last > 0 && <p>What you draw now joins this step.</p>}
  </FloatingPanel>;
};
