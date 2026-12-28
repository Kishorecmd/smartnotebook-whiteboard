import React, { useEffect, useRef, useState } from 'react';
import { Check, Pipette } from 'lucide-react';
import { useWhiteboardStore } from '../store';
import { artToolOf } from '../store/slices/artSlice';
import { isDarkColour } from '../utils/color.utils';
import { hexToHsv, hsvToHex, mixPaint, type Hsv } from './colour';
import { FloatingPanel } from './FloatingPanel';

const PAINTS: [string, string][] = [
  ['Red', '#dc2626'], ['Orange', '#f97316'], ['Yellow', '#facc15'], ['Light green', '#84cc16'], ['Green', '#15803d'], ['Turquoise', '#14b8a6'],
  ['Sky blue', '#38bdf8'], ['Blue', '#1d4ed8'], ['Purple', '#7e22ce'], ['Pink', '#f472b6'], ['Brown', '#7c4a21'], ['Sand', '#e8b98a'],
  ['Black', '#1e293b'], ['Grey', '#94a3b8'], ['White', '#ffffff'],
];

const SIZE = 168;

/** Hue goes round the wheel and strength goes outwards. */
const Wheel: React.FC<{ value: Hsv; onChange: (next: Hsv) => void; onDone: () => void }> = ({ value, onChange, onDone }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(SIZE, SIZE);
    const middle = SIZE / 2;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - middle, dy = y + 0.5 - middle, far = Math.hypot(dx, dy) / middle;
      if (far > 1) continue;
      const hex = hsvToHex({ h: (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, s: far, v: value.v });
      image.data.set([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), (y * SIZE + x) * 4);
      image.data[(y * SIZE + x) * 4 + 3] = Math.min(1, (1 - far) * middle) * 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [value.v]);

  const pick = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - box.left) / box.width * 2 - 1, dy = (event.clientY - box.top) / box.height * 2 - 1;
    onChange({ ...value, h: (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(dx, dy)) });
  };
  const nudge = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    onChange({ ...value, h: (value.h + step[0] + 360) % 360, s: Math.min(1, Math.max(0, value.s + step[1])) });
  };
  const angle = value.h * Math.PI / 180;
  return (
    <div className="art-wheel" role="slider" tabIndex={0} aria-label="Colour wheel" aria-valuemin={0} aria-valuemax={360}
      aria-valuenow={Math.round(value.h)} aria-valuetext={`Colour ${Math.round(value.h)} degrees, strength ${Math.round(value.s * 100)}%`}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pick(event); }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event); }}
      onPointerUp={onDone} onKeyDown={nudge} onKeyUp={onDone}>
      <canvas ref={canvas} width={SIZE} height={SIZE} />
      <i style={{ left: `${50 + Math.cos(angle) * value.s * 50}%`, top: `${50 + Math.sin(angle) * value.s * 50}%`, background: hsvToHex(value) }} />
    </div>
  );
};

export const ColourPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const settings = useWhiteboardStore((s) => s.toolSettings);
  const { recent } = useWhiteboardStore((s) => s.artPreferences);
  const setArtColour = useWhiteboardStore((s) => s.setArtColour);
  const chooseArtTool = useWhiteboardStore((s) => s.chooseArtTool);
  const [view, setView] = useState<'paints' | 'wheel' | 'mix'>('paints');
  const colour = settings.color;
  const [wheel, setWheel] = useState<Hsv>(() => hexToHsv(colour));
  const [wells, setWells] = useState<[string, string]>(['#1d4ed8', '#facc15']);
  const [amount, setAmount] = useState(50);
  const mixed = mixPaint(wells[0], wells[1], amount / 100);

  // The wheel follows a colour chosen elsewhere, but not its own rounding while it is being turned.
  const shown = hsvToHex(wheel);
  const [seen, setSeen] = useState(colour);
  if (seen !== colour) {
    setSeen(colour);
    if (colour !== shown) setWheel(hexToHsv(colour));
  }

  const swatch = (value: string, name: string) => (
    <button key={value} type="button" className="art-swatch" title={name} aria-label={name} aria-pressed={colour.toLowerCase() === value}
      style={{ backgroundColor: value }} onClick={() => setArtColour(value)}>
      {colour.toLowerCase() === value && <Check size={20} strokeWidth={3} color={isDarkColour(value) ? '#fff' : '#0f172a'} />}
    </button>
  );

  return (
    <FloatingPanel title="Colours" className="art-colours" onClose={onClose}>
      <div className="art-tabs" role="group" aria-label="Ways to choose a colour">
        {([['paints', 'Paints'], ['wheel', 'Wheel'], ['mix', 'Mix']] as const).map(([id, name]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>
        ))}
      </div>

      {view === 'paints' && <div className="art-swatches">{PAINTS.map(([name, value]) => swatch(value, name))}</div>}

      {view === 'wheel' && <>
        <Wheel value={wheel} onChange={setWheel} onDone={() => setArtColour(shown)} />
        <label className="art-slider">Dark<input type="range" min={0} max={100} value={Math.round(wheel.v * 100)} aria-label="Brightness"
          onChange={(event) => setWheel({ ...wheel, v: Number(event.target.value) / 100 })}
          onPointerUp={() => setArtColour(shown)} onKeyUp={() => setArtColour(shown)} />Light</label>
      </>}

      {view === 'mix' && <>
        <div className="art-mix">
          {([0, 1] as const).map((i) => (
            <button key={i} type="button" className="art-well" style={{ backgroundColor: wells[i], order: i * 2 }}
              aria-label={`${i ? 'Second' : 'First'} paint. Tap to put the colour in hand here`} title="Tap to put the colour in hand here"
              onClick={() => setWells(i ? [wells[0], colour] : [colour, wells[1]])} />
          ))}
          <button type="button" className="art-mixed" style={{ backgroundColor: mixed, color: isDarkColour(mixed) ? '#fff' : '#0f172a' }}
            onClick={() => setArtColour(mixed)}>Use</button>
        </div>
        <input type="range" min={0} max={100} value={amount} aria-label="How much of the second paint" onChange={(event) => setAmount(Number(event.target.value))} />
        <p>Choose a paint, then tap a side pot to put it in.</p>
      </>}

      <div className="art-colour-foot">
        <span className="art-in-hand" style={{ backgroundColor: view === 'wheel' ? shown : colour }} role="img" aria-label={`Colour in hand ${colour}`} />
        {recent.slice(0, 3).map((value) => swatch(value, `Recent colour ${value}`))}
        <button type="button" className="art-pick" aria-pressed={artToolOf(settings) === 'eyedropper'} title="Take a colour from the page or a picture"
          onClick={() => chooseArtTool('eyedropper')}><Pipette size={19} />Pick</button>
      </div>
    </FloatingPanel>
  );
};
