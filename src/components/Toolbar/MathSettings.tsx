import { useState } from 'react';
import { MatchCard } from '../../teaching-tools/ruler/MatchCard';
import { intervals } from '../../teaching-tools/maths';

export function MathSettings({ line, data, apply }: {
  line: boolean; data: Record<string, number>; apply: (changes: Record<string, number>) => void;
}) {
  const [error, setError] = useState('');
  const [matching, setMatching] = useState(false);
  const fields = line
    ? [['min', 'From', -10], ['max', 'To', 10], ['step', 'Step', 1]] as const
    : [['pixelsPerCm', 'Board pixels per cm', 40]] as const;
  return <form className="grid gap-2" onKeyDown={e => e.stopPropagation()} onSubmit={e => {
    e.preventDefault();
    const entries = new FormData(e.currentTarget);
    const value = (key: string) => Number(entries.get(key));
    if (line) {
      const min = value('min'), max = value('max'), step = value('step');
      if (!intervals(min, max, step)) {
        setError('Use 1–100 equal steps between increasing values within ±100,000.');
        return;
      }
      apply({ min, max, step });
    } else apply({ pixelsPerCm: value('pixelsPerCm') });
    setError('');
  }}>
    {!line && <><button type="button" onClick={() => setMatching(true)} className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 font-bold text-emerald-900">Match a real card</button>
      {matching && <MatchCard start={data.pixelsPerCm ?? 40} close={() => setMatching(false)} onMatch={(pixelsPerCm) => { setMatching(false); apply({ pixelsPerCm }); }} />}
      <small>Or type the size. Default is 40.</small></>}
    {fields.map(([name, label, fallback]) => <label key={name} className="flex items-center justify-between gap-2">
      {label}
      <input required name={name} type="number" step={line ? 0.001 : 0.1}
        min={line ? (name === 'step' ? 0.001 : -100000) : 10} max={line ? 100000 : 300}
        defaultValue={data[name] ?? fallback}
        className="w-24 rounded-lg border border-indigo-200 bg-white p-2 text-slate-900" />
    </label>)}
    {error && <small role="alert">{error}</small>}
    <button type="submit" className="rounded-xl bg-indigo-600 p-2 font-bold text-white">{line ? 'Apply range' : 'Set scale'}</button>
  </form>;
}
