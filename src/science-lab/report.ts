import { GRADES } from '../maths-lab/logic';
import { graphTop, shown } from './logic';
import { MODELS } from './models';
import { whenSaved, type Experiment, type Outcome } from './saved';

const TINTS = ['#2f7d57', '#e08a1e', '#3b82c4', '#c4523d'];
const safe = (text: string | number) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pairs = (all: Record<string, string>) => Object.entries(all).map(([key, value]) => `<b>${safe(key)}:</b> ${safe(value)}`).join('<br>');

function graph(one: Experiment, keys: string[]): string {
  const rows = one.rows, top = graphTop(Math.max(0, ...rows.flatMap((row) => Object.values(row.values).map((n) => n ?? 0)))), gap = 520 / rows.length;
  const lines = [0, 1, 2, 3, 4].map((k) => `<path d="M60 ${270 - k * 60}H590" stroke="#c9d6c8"/><text x="52" y="${275 - k * 60}" text-anchor="end">${top * k / 4}</text>`).join('');
  const bars = rows.map((row, i) => keys.map((key, k) => { if (row.values[key] === null) return `<text x="${(66 + (i + 0.12) * gap + (k + 0.5) * gap * 0.76 / keys.length).toFixed(1)}" y="262" text-anchor="middle">N/A</text>`; const n = row.values[key] ?? 0, w = gap * 0.76 / keys.length, h = n / top * 240; return `<rect x="${(66 + (i + 0.12) * gap + k * w).toFixed(1)}" y="${(270 - h).toFixed(1)}" width="${Math.max(2, w - 2).toFixed(1)}" height="${h.toFixed(1)}" fill="${TINTS[k % 4]}"/>`; }).join('') + `<text x="${(66 + (i + 0.5) * gap).toFixed(1)}" y="292" text-anchor="middle">${i + 1}</text>`).join('');
  return `<figure><svg viewBox="0 0 600 300" role="img" aria-label="Graph of the readings">${lines}${bars}</svg><figcaption>${keys.map((key, k) => `<span><i style="background:${TINTS[k % 4]}"></i>${safe(key)}</span>`).join('')}<span>${safe([...new Set(rows.map((row) => row.unit))].join(' / '))}</span></figcaption></figure>`;
}

/** One page that opens in any browser and prints. It holds what the class did, and nothing about a child. */
export function reportHtml(one: Experiment): string {
  const model = MODELS.find((each) => each.id === one.model)!, keys = [...new Set(one.rows.flatMap((row) => Object.keys(row.values)))], notes = [...new Set([...one.rows.map((row) => row.note), one.now?.note].filter((note): note is string => !!note))];
  const seen = one.now ? Object.entries(one.now.values).map(([key, n]) => `<li><b>${safe(key)}:</b> ${n === null ? 'N/A' : `${n} ${safe(one.now!.unit)}`}${one.now!.looks?.[key] ? `. ${safe(one.now!.looks[key])}` : ''}</li>`).join('') : '';
  const settings: [string, string][] = [['Class', GRADES[one.grade]], ...Object.entries(one.settings), ['Steps shown', `${one.stage} of ${model.stages.length}`]];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safe(model.name)}: Science Lab report</title><style>
html{color-scheme:light;background:#fff}body{font:16px/1.45 system-ui,"Segoe UI",sans-serif;color:#1f3a34;background:#fff;max-width:820px;margin:24px auto;padding:0 16px}h1{margin:0;font-size:28px}h2{margin:22px 0 6px;font-size:19px;color:#2f7d57}p{margin:4px 0}
table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border:1px solid #c9d6c8;text-align:left;vertical-align:top}th{background:#e9f1e5}small{color:#4d6660}figure{margin:12px 0;max-width:600px}figcaption{display:flex;flex-wrap:wrap;gap:4px 16px}figcaption i{display:inline-block;width:12px;height:12px;margin-right:6px}svg text{font-size:15px;fill:#1f3a34}
.note{padding:8px 12px;border-left:5px solid #e0bb63;background:#fbf3dc}tr,figure{break-inside:avoid}</style></head><body>
<small>Jaihind International School · Mitu’s Science Lab</small><h1>${safe(model.name)}</h1><p>${safe(model.ask)}</p><p><small>${safe(whenSaved(one.savedAt))}</small></p>
<h2>Settings</h2><table>${settings.map(([key, value]) => `<tr><th scope="row">${safe(key)}</th><td>${safe(value)}</td></tr>`).join('')}</table>
${seen ? `<h2>On the model now: ${safe(one.now!.at)}</h2><ul>${seen}</ul>` : ''}
<h2>Readings</h2>${one.rows.length ? `<table><thead><tr><th>No.</th><th>What we did</th>${keys.map((key) => `<th>${safe(key)}</th>`).join('')}<th>Unit</th></tr></thead><tbody>${one.rows.map((row, i) => `<tr><td>${i + 1}</td><td>${safe(row.at)}${row.settings && Object.keys(row.settings).length ? `<br><small>${pairs(row.settings)}</small>` : ''}</td>${keys.map((key) => `<td>${shown(row.values[key])}${row.looks?.[key] ? `<br><small>${safe(row.looks[key])}</small>` : ''}</td>`).join('')}<td>${safe(row.unit)}</td></tr>`).join('')}</tbody></table>${graph(one, keys)}` : '<p>No readings were recorded.</p>'}
${notes.map((note) => `<p class="note">${safe(note)}</p>`).join('')}
<h2>Our observations</h2>${one.words.length ? `<ul>${one.words.map((word) => `<li>${safe(word)}</li>`).join('')}</ul>` : '<p>No observations were written.</p>'}
<p><small>The models are simple. Test the idea with real things in class too.</small></p></body></html>`;
}
export const reportName = (one: Experiment) => `science-${one.model}-${one.savedAt.slice(0, 10)}.html`;
export function downloadReport(one: Experiment): Outcome {
  try {
    const url = URL.createObjectURL(new Blob([reportHtml(one)], { type: 'text/html' })), link = document.createElement('a');
    link.href = url; link.download = reportName(one); document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return { ok: true };
  } catch { return { ok: false, why: 'The report could not be made. Please try again.' }; }
}
