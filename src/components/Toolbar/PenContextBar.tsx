import React from 'react';
import { PenFamilyPicker } from './PenFamilyPicker';
import { Check, ChevronDown, SlidersHorizontal, X, Palette } from 'lucide-react';
import { useWhiteboardStore } from '../../store';
import { PenRegistry } from '../../drawing/pens';
import { saveHoldForShape } from '../../store/slices/toolSlice';
import { isDarkColour } from '../../utils/color.utils';

const MAGIC_MODES = [
  { mode: 'ink', label: 'Ink' },
  { mode: 'highlight', label: 'Highlight' },
  { mode: 'spotlight', label: 'Spotlight' },
  { mode: 'magnifier', label: 'Magnifier' },
] as const;

const SIZE_PRESETS = [1, 2, 3, 5, 8, 12, 20, 30, 50];

export const PenContextBar: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [view, setView] = React.useState<'ink' | 'types' | 'settings'>('ink');
  const typeButton = React.useRef<HTMLButtonElement>(null);
  const options = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => { if (options.current) options.current.scrollTop = 0; }, [view]);
  const toolSettings = useWhiteboardStore((s) => s.toolSettings);
  const setPenSize = useWhiteboardStore((s) => s.setPenSize);
  const setPenOpacity = useWhiteboardStore((s) => s.setPenOpacity);
  const setPenColor = useWhiteboardStore((s) => s.setPenColor);
  const recentColors = useWhiteboardStore((s) => s.recentColors);
  const addRecentColor = useWhiteboardStore((s) => s.addRecentColor);
  const updateToolSettings = useWhiteboardStore((s) => s.updateToolSettings);

  const preset = PenRegistry.getOrDefault(toolSettings.activePenId);
  const size = toolSettings.penSizeOverride ?? preset.size;
  const opacity = toolSettings.penOpacityOverride ?? preset.opacity;
  const color = toolSettings.penColorOverride || preset.color || toolSettings.color;
  const textureDensity = toolSettings.penTextureDensityOverride ?? preset.textureDensity ?? 0.65;

  const sizes = preset.sizePresets && preset.sizePresets.length ? preset.sizePresets : SIZE_PRESETS;
  const swatches = preset.colorPresets && preset.colorPresets.length
    ? preset.colorPresets
    : ['#0f172a', '#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', ...recentColors.slice(0, 3)];

  // The spotlight and magnifier draw nothing, so colour and size would do nothing.
  const inks = preset.id !== 'magic' || toolSettings.magicPenMode === 'ink' || toolSettings.magicPenMode === 'highlight';

  const applyColor = (next: string) => {
    setPenColor(next);
    addRecentColor(next);
  };

  const settings = view === 'settings' || (!inks && view !== 'types');
  return (
    <>
      <div className="cp-head">
        <button type="button" className="cp-name" ref={typeButton} aria-expanded={view === 'types'}
          aria-label={`Choose pen, ${preset.name}`} onClick={() => setView(view === 'types' ? 'ink' : 'types')}>
          <span aria-hidden="true">{preset.icon}</span>{preset.name}<ChevronDown size={16} />
        </button>
        {inks && <button type="button" className="cp-toggle" onClick={() => setView(settings ? 'ink' : 'settings')}>
          {settings ? <><Palette size={17} />Ink</> : <><SlidersHorizontal size={17} />Settings</>}
        </button>}
        <button type="button" className="context-toolbar-close" aria-label="Close tool options" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="cp-body" ref={options}>
      {view === 'types' ? <PenFamilyPicker onChoose={() => {
        setView('ink');
        typeButton.current?.focus({ preventScroll: true });
      }} /> : !settings ? <>
      {/* Colour */}
      <div className="cp-colours" role="group" aria-label="Ink colours">
        {Array.from(new Set(swatches.map(c => c.toLowerCase()))).map((swatch) => (
          <button
            key={swatch}
            type="button"
            onClick={() => applyColor(swatch)}
            title={swatch}
            aria-label={`Colour ${swatch}`}
            aria-pressed={color.toLowerCase() === swatch.toLowerCase()}
            className="pen-colour-swatch flex shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: swatch }}
          >
            {color.toLowerCase() === swatch.toLowerCase() && (
              <Check className="h-5 w-5" strokeWidth={3} color={isDarkColour(swatch) ? '#ffffff' : '#0f172a'} />
            )}
          </button>
        ))}
        <label
          className="pen-colour-swatch flex shrink-0 cursor-pointer items-center justify-center rounded-full text-lg font-bold text-slate-300"
          title="Custom colour"
          aria-label="Custom colour"
        >
          <span style={{ color, backgroundColor: isDarkColour(color) ? 'white' : '#323754' }}>+</span>
          <input aria-label="Custom colour"
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#000000'}
            onChange={(e) => applyColor(e.target.value)}
            className="sr-only"
          />
        </label>
      </div>

      <div className="cp-width">
        <span aria-hidden="true" className="cp-preview">
          <i style={{background:color, opacity, height:Math.min(size, 32)}} />
        </span>
      <input
        type="range"
        min={1}
        max={50}
        step={0.5}
        value={size}
        onChange={(e) => setPenSize(parseFloat(e.target.value))}
        className="w-full accent-indigo-500"
        aria-label="Pen size"
      />
        <output aria-label="Stroke width">{size}px</output>
      </div>
      </> : <div className="cp-settings">
      {inks && (
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-xs font-semibold text-slate-400">Size</span>
        <div className="pen-size-presets flex min-w-0 flex-1 flex-wrap gap-1.5">
          {sizes.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setPenSize(s)}
              aria-pressed={size === s}
              aria-label={`Size ${s}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      )}
      {/* Opacity — only where it is meaningful */}
      {inks && preset.renderMode !== 'glow' && (
        <div className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-xs font-semibold text-slate-400">Opacity</span>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setPenOpacity(parseFloat(e.target.value))}
            className="w-full accent-indigo-500"
            aria-label="Pen opacity"
          />
          <output>{Math.round(opacity * 100)}%</output>
        </div>
      )}

      {inks && preset.supportsSnapping && (
        <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-slate-300">
          <input type="checkbox" className="h-5 w-5 accent-primary-600" checked={toolSettings.holdForShape !== false}
            onChange={(e) => { saveHoldForShape(e.target.checked); updateToolSettings({ holdForShape: e.target.checked }); }} />
          Hold to straighten lines and shapes
        </label>
      )}

      {/* Crayon specific presets */}
      {preset.renderMode === 'crayon' && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl bg-slate-800/50 p-2 border border-slate-700/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Texture Preset</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => updateToolSettings({ penTextureDensityOverride: 0.3, penRoughnessOverride: 0.8 })}
              className={`rounded border border-slate-700 py-1.5 text-[10px] font-bold transition-colors ${
                textureDensity <= 0.4 ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Soft
            </button>
            <button
              onClick={() => updateToolSettings({ penTextureDensityOverride: 0.65, penRoughnessOverride: 0.5 })}
              className={`rounded border border-slate-700 py-1.5 text-[10px] font-bold transition-colors ${
                textureDensity > 0.4 && textureDensity < 0.8 ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Classic
            </button>
            <button
              onClick={() => updateToolSettings({ penTextureDensityOverride: 0.9, penRoughnessOverride: 0.2 })}
              className={`rounded border border-slate-700 py-1.5 text-[10px] font-bold transition-colors ${
                textureDensity >= 0.8 ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Heavy
            </button>
          </div>
        </div>
      )}

      {/* Magic Pen specific presets */}
      {preset.id === 'magic' && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl bg-slate-800/50 p-2 border border-slate-700/50">
          <span className="text-xs font-semibold text-slate-400">Mode</span>
          <div className="pen-choices grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {MAGIC_MODES.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                aria-pressed={toolSettings.magicPenMode === mode}
                onClick={() => updateToolSettings({ magicPenMode: mode })}
              >
                {label}
              </button>
            ))}
          </div>

          {inks && (
            <>
              <span className="mt-1 text-xs font-semibold text-slate-400">Ink fades after</span>
              <div className="pen-choices grid grid-cols-5 gap-1.5">
                {[1000, 2000, 3000, 5000, 0].map((duration) => (
                  <button
                    key={duration}
                    type="button"
                    aria-pressed={toolSettings.magicPenDuration === duration}
                    onClick={() => updateToolSettings({ magicPenDuration: duration })}
                  >
                    {duration === 0 ? 'Never' : `${duration / 1000}s`}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      </div>}
      </div>
    </>
  );
};
