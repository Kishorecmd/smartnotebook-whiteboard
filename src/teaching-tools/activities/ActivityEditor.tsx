import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, Volume2, X } from 'lucide-react';
import { cleanLetters } from './letterStrokes';
import { phonicsSound, splitWord } from './phonics';
import { DRAG_DROP_ID, EXAMPLES, FLASH_ID, MAX_BOXES, MAX_CARDS, MAX_FLASH, readDragDrop, readFlash, readTracing, type DragCard, type DragDropData, type DragDropMode, type DropBox, type FlashCard, type FlashData, type TracingData } from './model';
import { playClip, stopClip } from './sound';

const SOUND_LIMIT = 400 * 1024;
const newId = () => crypto.randomUUID().slice(0, 8);

const readFile = (file: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('This file could not be read.'));
  reader.readAsDataURL(file);
});

/** Pictures are saved small, so a lesson with many cards still opens quickly. */
async function pictureFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This picture could not be opened. Try a JPG or PNG.'); });
  const scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.85);
}

async function soundFile(file: File): Promise<string> {
  if (!file.type.startsWith('audio/')) throw new Error('Choose a sound file, such as an MP3.');
  if (file.size > SOUND_LIMIT) throw new Error('This sound is too long. Use a short clip, under 400 KB.');
  return readFile(file);
}

const FilePick: React.FC<{ kind: 'image' | 'audio'; label: string; value?: string; onChange: (value?: string) => void; onError: (message: string) => void }> = ({ kind, label, value, onChange, onError }) => {
  const input = useRef<HTMLInputElement>(null);
  return <span className="act-file">
    {value && kind === 'image' && <img src={value} alt="" />}
    {value && kind === 'audio' && <button type="button" aria-label={`Play ${label}`} title="Play" onClick={() => void playClip(value)}><Volume2 size={18} /></button>}
    {value
      ? <button type="button" aria-label={`Remove ${label}`} title="Remove" onClick={() => onChange(undefined)}><X size={16} /></button>
      : <button type="button" aria-label={`Add ${label}`} onClick={() => input.current?.click()}>{kind === 'image' ? <ImagePlus size={18} /> : <Volume2 size={18} />}{kind === 'image' ? 'Picture' : 'Sound'}</button>}
    <input ref={input} type="file" hidden accept={`${kind}/*`} onChange={async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      try { onChange(await (kind === 'image' ? pictureFile(file) : soundFile(file))); onError(''); }
      catch (error) { onError(error instanceof Error ? error.message : 'This file could not be used.'); }
    }} />
  </span>;
};

const TracingForm: React.FC<{ value: TracingData; onChange: (value: TracingData) => void; onError: (message: string) => void }> = ({ value, onChange, onError }) => <>
  <label>Letters to trace<input autoFocus value={value.letters} maxLength={6} onChange={(event) => onChange({ ...value, letters: cleanLetters(event.target.value) })} placeholder="s, or sh" autoCapitalize="none" /></label>
  <p className="act-hint">Up to 3 small letters, a to z.</p>
  <fieldset><legend>Children at the board</legend>{([1, 2, 3] as const).map((count) => <label key={count} className="act-choice"><input type="radio" name="pupils" checked={value.pupils === count} onChange={() => onChange({ ...value, pupils: count })} />{count}</label>)}</fieldset>
  <div className="act-row"><span>Your own sound (optional)</span><FilePick kind="audio" label="letter sound" value={value.sound} onChange={(sound) => onChange({ ...value, sound })} onError={onError} /></div>
</>;

const MODES: { id: DragDropMode; name: string; hint: string }[] = [
  { id: 'sort', name: 'Sort into boxes', hint: 'Each box can hold many cards.' },
  { id: 'match', name: 'Match pairs', hint: 'One card goes with each box.' },
  { id: 'order', name: 'Put in order', hint: 'Cards go in 1, 2, 3 order.' },
];

const DragDropForm: React.FC<{ value: DragDropData; onChange: (value: DragDropData) => void; onError: (message: string) => void }> = ({ value, onChange, onError }) => {
  const { mode, boxes, cards } = value;
  const setBox = (id: string, change: Partial<DropBox>) => onChange({ ...value, boxes: boxes.map((box) => (box.id === id ? { ...box, ...change } : box)) });
  const setCard = (id: string, change: Partial<DragCard>) => onChange({ ...value, cards: cards.map((card) => (card.id === id ? { ...card, ...change } : card)) });
  const addBox = () => {
    const id = newId();
    onChange({ ...value, boxes: [...boxes, { id, label: '' }], cards: mode === 'sort' ? cards : [...cards, { id: newId(), boxId: id, label: '' }] });
  };
  const changeMode = (next: DragDropMode) => {
    // An untouched example is swapped for the new kind's example; a teacher's own cards are kept.
    const isExample = (data: DragDropData) => JSON.stringify([data.title, data.boxes.map((box) => box.label), data.cards.map((card) => card.label)]);
    if (isExample(value) === isExample(EXAMPLES[mode])) { onChange(EXAMPLES[next]); return; }
    onChange({ ...value, mode: next });
  };
  return <>
    <fieldset><legend>Kind of activity</legend><div className="act-modes">{MODES.map((item) => <label key={item.id} className={mode === item.id ? 'act-on' : ''}><input type="radio" name="mode" checked={mode === item.id} onChange={() => changeMode(item.id)} /><b>{item.name}</b><small>{item.hint}</small></label>)}</div></fieldset>
    <label>Instruction<input value={value.title} maxLength={80} onChange={(event) => onChange({ ...value, title: event.target.value })} /></label>
    {boxes.map((box, index) => <section key={box.id} className="act-box">
      <div className="act-row"><b>{mode === 'order' ? `Number ${index + 1}` : `Box ${index + 1}`}</b>
        {mode !== 'order' && <><input aria-label={`Box ${index + 1} label`} value={box.label} maxLength={40} placeholder="Label" onChange={(event) => setBox(box.id, { label: event.target.value })} />
          <FilePick kind="image" label={`box ${index + 1} picture`} value={box.image} onChange={(image) => setBox(box.id, { image })} onError={onError} /></>}
        <button type="button" aria-label={`Delete box ${index + 1}`} title="Delete box and its cards" disabled={boxes.length < 2} onClick={() => onChange({ ...value, boxes: boxes.filter((item) => item.id !== box.id), cards: cards.filter((card) => card.boxId !== box.id) })}><Trash2 size={17} /></button></div>
      {cards.filter((card) => card.boxId === box.id).map((card, i) => <div key={card.id} className="act-row act-card-row"><span>Card</span>
        <input aria-label={`Box ${index + 1} card ${i + 1}`} value={card.label} maxLength={40} placeholder="Word" onChange={(event) => setCard(card.id, { label: event.target.value })} />
        <FilePick kind="image" label="card picture" value={card.image} onChange={(image) => setCard(card.id, { image })} onError={onError} />
        <FilePick kind="audio" label="card sound" value={card.sound} onChange={(sound) => setCard(card.id, { sound })} onError={onError} />
        <button type="button" aria-label="Delete card" onClick={() => onChange({ ...value, cards: cards.filter((item) => item.id !== card.id) })}><Trash2 size={17} /></button></div>)}
      {(mode === 'sort' || !cards.some((card) => card.boxId === box.id)) && cards.length < MAX_CARDS && <button type="button" className="act-add" onClick={() => onChange({ ...value, cards: [...cards, { id: newId(), boxId: box.id, label: '' }] })}><Plus size={16} />Add card</button>}
    </section>)}
    {boxes.length < MAX_BOXES[mode] && <button type="button" className="act-add" onClick={addBox}><Plus size={16} />{mode === 'sort' ? 'Add box' : mode === 'match' ? 'Add pair' : 'Add step'}</button>}
  </>;
};

const FlashForm: React.FC<{ value: FlashData; onChange: (value: FlashData) => void; onError: (message: string) => void }> = ({ value, onChange, onError }) => {
  const { cards } = value;
  const setCard = (id: string, change: Partial<FlashCard>) => onChange({ ...value, cards: cards.map((card) => (card.id === id ? { ...card, ...change } : card)) });
  return <>
    <label>Instruction<input value={value.title} maxLength={80} onChange={(event) => onChange({ ...value, title: event.target.value })} /></label>
    <fieldset><legend>Show</legend>{(['all', 'one'] as const).map((view) => <label key={view} className="act-choice"><input type="radio" name="view" checked={value.view === view} onChange={() => onChange({ ...value, view })} />{view === 'all' ? 'All cards' : 'One card at a time'}</label>)}</fieldset>
    <p className="act-hint">Put a dash between the sounds, for example s-o-ck. The letter sounds are already built in.</p>
    {cards.map((card, i) => {
      const parts = splitWord(card.word), missing = parts.filter((part) => !phonicsSound(part));
      return <section key={card.id} className="act-box"><div className="act-row"><b>Card {i + 1}</b>
        <input aria-label={`Card ${i + 1} word`} value={card.word} maxLength={24} placeholder="s-o-ck" autoCapitalize="none" spellCheck={false} onChange={(event) => setCard(card.id, { word: event.target.value })} />
        <FilePick kind="image" label={`card ${i + 1} picture`} value={card.image} onChange={(image) => setCard(card.id, { image })} onError={onError} />
        <FilePick kind="audio" label={`card ${i + 1} word sound`} value={card.sound} onChange={(sound) => setCard(card.id, { sound })} onError={onError} />
        <button type="button" aria-label={`Delete card ${i + 1}`} disabled={cards.length < 2} onClick={() => onChange({ ...value, cards: cards.filter((item) => item.id !== card.id) })}><Trash2 size={17} /></button></div>
        {parts.length > 0 && <p className="act-parts">{parts.map((part, k) => <span key={k}>{part}</span>)}{missing.length > 0 && <small>No sound for {missing.join(', ')}. Say it yourself.</small>}</p>}</section>;
    })}
    {cards.length < MAX_FLASH && <button type="button" className="act-add" onClick={() => onChange({ ...value, cards: [...cards, { id: newId(), word: '' }] })}><Plus size={16} />Add card</button>}
  </>;
};

/** What stops this activity from working for children, in words a teacher can act on. */
export function dragDropProblem(data: DragDropData): string {
  if (data.boxes.length > MAX_BOXES[data.mode]) return `This kind can have up to ${MAX_BOXES[data.mode]} boxes. Delete ${data.boxes.length - MAX_BOXES[data.mode]}.`;
  if (data.cards.length === 0) return 'Add at least one card.';
  if (data.mode !== 'sort' && data.boxes.some((box) => data.cards.filter((card) => card.boxId === box.id).length !== 1)) return 'Each box needs exactly one card.';
  if (data.cards.some((card) => !card.label.trim() && !card.image && !card.sound)) return 'Give every card a word, a picture or a sound.';
  if (data.mode !== 'order' && data.boxes.some((box) => !box.label.trim() && !box.image)) return 'Give every box a label or a picture.';
  return '';
}

export const ActivityEditor: React.FC<{ toolId: string; toolData: Record<string, any>; onSave: (toolData: Record<string, any>) => void; onClose: () => void }> = ({ toolId, toolData, onSave, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const isDragDrop = toolId === DRAG_DROP_ID, isFlash = toolId === FLASH_ID;
  const [tracing, setTracing] = useState(() => readTracing(toolData)), [dragDrop, setDragDrop] = useState(() => readDragDrop(toolData)), [flash, setFlash] = useState(() => readFlash(toolData)), [error, setError] = useState('');
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => { stopClip(); element?.close(); }; }, []);
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = isFlash ? (flash.cards.some((card) => !splitWord(card.word).length) ? 'Type a word on every card.' : '') : isDragDrop ? dragDropProblem(dragDrop) : tracing.letters ? '' : 'Type at least one letter.';
    if (problem) { setError(problem); return; }
    // Through JSON, so removed pictures and sounds leave no empty keys in the saved lesson.
    onSave(JSON.parse(JSON.stringify(isFlash ? flash : isDragDrop ? dragDrop : tracing)));
  };
  return <dialog ref={dialog} className="act-editor" aria-labelledby="act-editor-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
    <form onSubmit={save}>
      <header><h2 id="act-editor-title">{isFlash ? 'Flash cards' : isDragDrop ? 'Drag and drop' : 'Letter tracing'}</h2><button type="button" aria-label="Close" onClick={onClose}><X size={20} /></button></header>
      <div className="act-form">{isFlash ? <FlashForm value={flash} onChange={(next) => { setFlash(next); setError(''); }} onError={setError} /> : isDragDrop ? <DragDropForm value={dragDrop} onChange={(next) => { setDragDrop(next); setError(''); }} onError={setError} /> : <TracingForm value={tracing} onChange={(next) => { setTracing(next); setError(''); }} onError={setError} />}</div>
      <footer><p role="alert">{error}</p><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="act-save">Save</button></footer>
    </form>
  </dialog>;
};
