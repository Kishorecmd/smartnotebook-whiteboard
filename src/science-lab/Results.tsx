import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { graphTop, type Reading } from './logic';

const TINTS = ['#2f7d57', '#e08a1e', '#3b82c4', '#c4523d'];
export interface Notes { rows: Reading[]; words: string[] }

/** The table and graph that build themselves from what the class records. */
export function Results({ name, notes, change, close, record, canRecord }: { name: string; notes: Notes; change: (to: Notes) => void; close: () => void; record: () => void; canRecord: boolean }) {
  const [text, setText] = useState(''), rows = notes.rows, keys = [...new Set(rows.flatMap((one) => Object.keys(one.values)))].slice(0, 4), units = [...new Set(rows.map((one) => one.unit))], top = graphTop(Math.max(0, ...rows.flatMap((one) => Object.values(one.values)))), gap = rows.length ? 520 / rows.length : 0;
  const add = () => { if (text.trim()) { change({ ...notes, words: [...notes.words, text.trim()].slice(-12) }); setText(''); } };
  return <div className="sl-results">
    <header><h3>Results: {name}</h3><button type="button" disabled={!canRecord} onClick={record}><Plus size={20} />Record now</button><button type="button" onClick={close}><X size={20} />Back to the model</button></header>
    {rows.length ? <div className="sl-data">
      <table><thead><tr><th>What we did</th>{keys.map((key) => <th key={key}>{key}</th>)}<th aria-label="Delete" /></tr></thead><tbody>{rows.map((row, i) => <tr key={i}><td>{row.at}</td>{keys.map((key) => <td key={key}>{row.values[key] ?? '–'}</td>)}<td><button type="button" aria-label={`Delete result ${i + 1}`} onClick={() => change({ ...notes, rows: rows.filter((_, k) => k !== i) })}><Trash2 size={18} /></button></td></tr>)}</tbody></table>
      <figure><svg viewBox="0 0 600 330" role="img" aria-label="Graph of the results">{[0, 1, 2, 3, 4].map((k) => <g key={k}><path d={`M60 ${270 - k * 60} H590`} stroke="#c9d6c8" strokeWidth={1.5} /><text x={52} y={270 - k * 60} textAnchor="end" dominantBaseline="central" fontSize={16}>{top * k / 4}</text></g>)}
        {rows.map((row, i) => <g key={i}>{keys.map((key, k) => { const n = row.values[key] ?? 0, w = gap * 0.76 / keys.length, h = n / top * 240; return <rect key={key} x={66 + i * gap + gap * 0.12 + k * w} y={270 - h} width={Math.max(2, w - 2)} height={h} rx={3} fill={TINTS[k]} />; })}<text x={66 + (i + 0.5) * gap} y={288 + (rows.length > 4 && i % 2 ? 18 : 0)} textAnchor="middle" fontSize={Math.max(11, Math.min(15, gap * (rows.length > 4 ? 2 : 1) / Math.max(5, row.at.length) / 0.55))}>{row.at}</text></g>)}</svg>
        <figcaption>{keys.map((key, k) => <span key={key}><i style={{ background: TINTS[k] }} />{key}</span>)}<b>{units.join(' / ')}</b></figcaption></figure>
    </div> : <p>Nothing recorded yet. Press Record while you use the model and the graph draws itself.</p>}
    <section><h4>Our observations</h4>{notes.words.length > 0 && <ul>{notes.words.map((one, i) => <li key={i}>{one}<button type="button" aria-label={`Delete observation ${i + 1}`} onClick={() => change({ ...notes, words: notes.words.filter((_, k) => k !== i) })}><X size={16} /></button></li>)}</ul>}
      <div><input value={text} maxLength={120} placeholder="We saw that…" aria-label="Write an observation" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} /><button type="button" disabled={!text.trim()} onClick={add}><Plus size={20} />Add</button></div></section>
    <p className="sl-small">Results stay here until you close Science Lab. Nothing about a child is saved.</p>
  </div>;
}
