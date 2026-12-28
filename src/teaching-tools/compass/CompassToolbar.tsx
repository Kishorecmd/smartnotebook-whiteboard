import { useState } from 'react';
import type { CompassObject } from '../../types';
import { useWhiteboardStore } from '../../store';
import { LabLink } from '../../maths-lab/register';
import { generateId } from '../../utils';
import { TransformObjectsCommand } from '../../engine/commands/TransformObjectsCommand';
import { construction, degrees, measurements, withRadius } from './CompassInteraction';

type Props = { compass: CompassObject };

export function CompassToolbar({compass, open, toggle}: Props & { open: boolean; toggle: () => void }) {
  const engine = useWhiteboardStore(s => s.engine);
  function draw(sweep: number) {
    if (!engine) return;
    const settings = engine.getToolSettings();
    const shape = construction(compass, sweep, settings.penColorOverride || settings.color,
      settings.penSizeOverride ?? settings.penWidth, generateId(sweep === 360 ? 'circle' : 'arc'));
    engine.addObject(shape);
    engine.getRenderer().animateConstruction(shape.id, compass.angle);
    if (open) toggle();
  }
  return <div className="flex shrink-0 items-center gap-1">
    <button className="wb-sel-main" aria-label="Compass settings" aria-expanded={open}
      title={measurements(compass)} onClick={toggle}>
      {compass.pivotLocked ? 'Pinned' : 'Radius'} {Number((compass.radius / (compass.pixelsPerCm ?? 40)).toFixed(2))} cm ▾
    </button>
    <button className="wb-sel-main" aria-label="Draw Circle" onClick={() => draw(360)}>Circle</button>
    <button className="wb-sel-main" aria-label="Draw Arc" onClick={() => draw(compass.sweep ?? 90)}>
      Arc {compass.sweep ?? 90}°
    </button>
  </div>;
}

export function CompassSettings({compass, close}: Props & { close: () => void }) {
  const engine = useWhiteboardStore(s => s.engine);
  const [unit, setUnit] = useState(1);
  const [scale, setScale] = useState(String(compass.pixelsPerCm ?? 40));
  const [radius, setRadius] = useState(String(Number((compass.radius / Number(scale)).toFixed(5))));
  const [sweep, setSweep] = useState(String(compass.sweep ?? 90));
  const [angle, setAngle] = useState(String(Number(degrees(compass.angle).toFixed(4))));
  const input = 'w-24 rounded-lg border border-indigo-200 bg-white p-2 text-slate-900';
  return <form className="mb-2 grid max-h-[48dvh] w-72 max-w-full gap-2 overflow-y-auto rounded-2xl border border-indigo-100 bg-white p-3 text-sm text-slate-900 shadow-xl"
    onKeyDown={e => e.stopPropagation()} onSubmit={e => {
      e.preventDefault();
      if (!engine) return;
      const px = Number(radius) * Number(scale) / unit;
      const next = withRadius({ ...compass, angle: Number(angle) * Math.PI / 180, sweep: Number(sweep),
        pixelsPerCm: Number(scale), pivotLocked: new FormData(e.currentTarget).has('pin'), updatedAt: Date.now() },
        Math.abs(px - compass.radius) < 0.002 ? compass.radius : px);
      engine.getCommandManager().execute(new TransformObjectsCommand([compass], [next],
        () => engine.getObjects(), objects => engine.setObjects(objects), 'Set compass'));
      close();
    }}>
    <strong>Compass · Ø {Number((2 * Number(radius)).toFixed(2))} {unit === 1 ? 'cm' : 'mm'}</strong>
    <LabLink tool="construct">Step-by-step constructions</LabLink>
    <div className="flex items-center justify-between">
      <label htmlFor="compass-radius">Radius</label>
      <input className={input} id="compass-radius" type="number" step="any" min={0.01 * unit} max={1000 * unit}
        required value={radius} onChange={e => setRadius(e.target.value)} />
      <select className="rounded-lg border p-2" aria-label="Radius unit" value={unit} onChange={e => {
        const next = Number(e.target.value);
        setRadius(String(Number((Number(radius) * next / unit).toFixed(6))));
        setUnit(next);
      }}><option value="1">cm</option><option value="10">mm</option></select>
    </div>
    <label className="flex items-center justify-between">Direction (°)
      <input className={input} type="number" required min="0" max="360" step="any" value={angle} onChange={e => setAngle(e.target.value)} />
    </label>
    <label className="flex items-center justify-between">Arc sweep (°)
      <input className={input} type="number" required min="1" max="360" value={sweep} onChange={e => setSweep(e.target.value)} />
    </label>
    <div className="flex gap-1">{[45,90,180,270].map(n => <button key={n} type="button" aria-pressed={Number(sweep) === n}
      className="flex-1 rounded-lg bg-indigo-50 py-2 font-bold text-indigo-900 aria-pressed:bg-indigo-600 aria-pressed:text-white"
      onClick={() => setSweep(String(n))}>{n}°</button>)}</div>
    <label className="flex items-center gap-2 py-1"><input className="size-5" type="checkbox" name="pin" defaultChecked={compass.pivotLocked} />Lock centre</label>
    <details><summary className="cursor-pointer py-1">Match ruler scale</summary>
      <label className="flex items-center justify-between">Board pixels per cm
        <input className={input} type="number" min="10" max="300" step="any" required value={scale} onChange={e => setScale(e.target.value)} />
      </label>
    </details>
    <small>Drag red to move, the dark tip to resize and the hinge to turn clockwise or anticlockwise.</small>
    <button className="rounded-xl bg-indigo-600 p-3 font-bold text-white" type="submit">Apply settings</button>
  </form>;
}
