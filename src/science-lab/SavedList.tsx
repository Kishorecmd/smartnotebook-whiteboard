import { useState } from 'react';
import { Download, FolderOpen, Trash2 } from 'lucide-react';
import { GRADES } from '../maths-lab/logic';
import { MODELS } from './models';
import { whenSaved, type Experiment, type listExperiments } from './saved';

/** The experiments kept on this device. Opening over unsaved work and deleting both ask first. */
export function SavedList({ kept, unsaved, open, remove, report }: { kept: ReturnType<typeof listExperiments>; unsaved: (model: string) => boolean; open: (one: Experiment) => void; remove: (id: string) => void; report: (one: Experiment) => void }) {
  const [sure, setSure] = useState<{ id: string; act: 'open' | 'delete' } | null>(null), asking = (id: string, act: 'open' | 'delete') => sure?.id === id && sure.act === act;
  const askDelete = (id: string) => <div className="sl-sure" role="group" aria-label="Delete this experiment?"><b>Delete it from this device?</b><button type="button" onClick={() => { setSure(null); remove(id); }}>Yes, delete</button><button type="button" onClick={() => setSure(null)}>Keep it</button></div>;
  return <section className="sl-saved"><h3>Saved experiments</h3><p>{kept.why ?? (kept.list.length || kept.broken.length ? 'Kept on this device only. Anyone who uses this device can open them.' : 'Nothing is saved yet. Press the save button at the top of the lab.')}</p>
    <ul>{kept.list.map((one) => { const name = MODELS.find((model) => model.id === one.model)!.name, when = whenSaved(one.savedAt); return <li key={one.id}>
      <span><b>{name}</b><small>{GRADES[one.grade]} · {when}{one.rows.length ? ` · ${one.rows.length} ${one.rows.length === 1 ? 'reading' : 'readings'}` : ''}</small></span>
      {asking(one.id, 'delete') ? askDelete(one.id) : asking(one.id, 'open') ? <div className="sl-sure" role="group" aria-label="Replace the work that is not saved?"><b>Replace the unsaved work in {name}?</b><button type="button" onClick={() => { setSure(null); open(one); }}>Yes, open</button><button type="button" onClick={() => setSure(null)}>Go back</button></div>
        : <div><button type="button" aria-label={`Open ${name}, ${when}`} onClick={() => { if (unsaved(one.model)) setSure({ id: one.id, act: 'open' }); else open(one); }}><FolderOpen size={18} />Open</button><button type="button" aria-label={`Report for ${name}, ${when}`} onClick={() => report(one)}><Download size={18} />Report</button><button type="button" aria-label={`Delete ${name}, ${when}`} onClick={() => setSure({ id: one.id, act: 'delete' })}><Trash2 size={18} /></button></div>}
    </li>; })}
      {kept.broken.map((id) => <li key={id}><span><b>This one can’t be read</b><small>It may be damaged, or from a newer Science Lab.</small></span>{asking(id, 'delete') ? askDelete(id) : <div><button type="button" aria-label="Delete the experiment that can’t be read" onClick={() => setSure({ id, act: 'delete' })}><Trash2 size={18} /></button></div>}</li>)}</ul>
  </section>;
}
