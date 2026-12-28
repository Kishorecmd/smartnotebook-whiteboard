import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, FlipHorizontal2, Hand, Images, Play, Puzzle, RefreshCw, RotateCcw, Shuffle, Volume2, X } from 'lucide-react';
import { playFinish, playTick, say } from '../games/feedback';
import { useWhiteboardStore } from '../store';
import type { ArtTool } from '../store/types';
import type { ShapeObject, WhiteboardObject } from '../types';
import { ACTIVITIES, buildActivity, MURALS, PAGE, picturesFor, zoneColours, type ActivityId, type Level } from './activities';
import { StepControls } from './Demonstrate';
import { FloatingPanel } from './FloatingPanel';
import { CHALLENGES, type Line } from './pictures';

const Sketch: React.FC<{ lines: Line[]; dashed?: boolean }> = ({ lines, dashed }) => (
  <svg viewBox="-4 -4 108 108" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dashed ? '4 5' : undefined} aria-hidden="true">
    {lines.map((line, i) => <polyline key={i} points={line.map((p) => `${p.x},${p.y}`).join(' ')} />)}
  </svg>
);

const TOOL: Partial<Record<ActivityId, ArtTool>> = { numbers: 'fill', mural: 'crayon' };
const pick = <T,>(list: T[], not?: T): T => { const others = list.filter((one) => one !== not); return others[Math.floor(Math.random() * others.length)]; };

/** Puts the activity on a new page after this one, so nothing already drawn is lost. */
function begin(activity: ActivityId, choice: string, options?: { level?: Level; children?: number }) {
  const { restorePage, activePageIndex, chooseArtTool } = useWhiteboardStore.getState();
  restorePage(buildActivity(activity, choice, options), activePageIndex + 1);
  chooseArtTool(TOOL[activity] ?? 'pencil');
}

const useEscape = (close: () => void) => useEffect(() => {
  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
  window.addEventListener('keydown', key);
  return () => window.removeEventListener('keydown', key);
}, [close]);

export const ActivitiesDialog: React.FC<{ onClose: () => void; onGallery: () => void }> = ({ onClose, onGallery }) => {
  const [chosen, setChosen] = useState<ActivityId | null>(null);
  const [level, setLevel] = useState<Level>('easy');
  const [children, setChildren] = useState(3);
  useEscape(onClose);
  const activity = ACTIVITIES.find((one) => one.id === chosen);
  const open = (id: ActivityId) => {
    if (id === 'gallery') onGallery();
    else if (id === 'timed') { begin('timed', pick(CHALLENGES)); onClose(); }
    else setChosen(id);
  };
  const start = (choice: string) => { if (chosen) begin(chosen, choice, { level, children }); onClose(); };
  return <div className="art-cover" role="dialog" aria-modal="true" aria-label="Drawing activities" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="art-sheet">
      <header>
        {activity && <button type="button" aria-label="All activities" onClick={() => setChosen(null)} autoFocus><ArrowLeft size={24} /></button>}
        <h2>{activity?.name ?? 'Drawing activities'}</h2>
        <button type="button" aria-label="Close activities" onClick={onClose} autoFocus={!activity}><X size={24} /></button>
      </header>
      {!activity && <div className="art-activity-list">{ACTIVITIES.map(({ id, name, about, classes }) => <button key={id} type="button" onClick={() => open(id)}>
        <b>{name}</b><span>{about}</span><small>{classes}</small></button>)}</div>}
      {activity && <>
        {activity.levels && <div className="art-kinds" role="group" aria-label="How hard">{(['easy', 'hard'] as const).map((one, i) =>
          <button key={one} type="button" aria-pressed={level === one} onClick={() => setLevel(one)}>{activity.levels![i]}</button>)}</div>}
        {chosen === 'mural' && <><p>How many children will draw at the board together?</p><div className="art-kinds" role="group" aria-label="How many children">{[2, 3, 4, 5, 6].map((count) =>
          <button key={count} type="button" aria-pressed={children === count} onClick={() => setChildren(count)}>{count}</button>)}</div></>}
        <div className={`art-picture-list${chosen === 'mural' ? ' is-words' : ''}`}>{chosen === 'mural'
          ? MURALS.map(({ id, name, ask }) => <button key={id} type="button" onClick={() => start(id)}><b>{name}</b><span>{ask}</span></button>)
          : picturesFor(activity.id).map(({ id, name, lines }) => <button key={id} type="button" onClick={() => start(id)}><Sketch lines={lines} dashed={chosen === 'trace'} /><b>{chosen === 'dots' ? `${name}` : name}</b></button>)}</div>
      </>}
    </div>
  </div>;
};

/** Shows or hides a set of printed parts, such as the answer or the guide lines. */
const ShowHide: React.FC<{ parts: WhiteboardObject[]; name: string }> = ({ parts, name }) => {
  const engine = useWhiteboardStore((s) => s.engine);
  const showing = parts.some((part) => part.visible);
  return <button type="button" className="art-wide" aria-pressed={showing} disabled={!parts.length}
    onClick={() => engine?.changeObjects(parts.map((part) => part.id), { visible: !showing }, showing ? `Hide ${name}` : `Show ${name}`)}>
    {showing ? <><EyeOff size={18} />Hide {name}</> : <><Eye size={18} />Show {name}</>}</button>;
};

const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const Challenge: React.FC<{ prompt: string }> = ({ prompt }) => {
  const [minutes, setMinutes] = useState(2);
  const [left, setLeft] = useState<number | null>(null);
  const end = useRef(0);
  const running = left !== null && left > 0;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const rest = Math.max(0, end.current - Date.now());
      setLeft((before) => {
        if (rest > 0 && rest <= 5000 && before && Math.ceil(before / 1000) !== Math.ceil(rest / 1000)) playTick();
        return rest;
      });
      if (!rest) { playFinish(); say('Time is up. Well done, everyone!'); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [running]);
  return <>
    <p className="art-prompt">{prompt}<button type="button" aria-label="Say it aloud" onClick={() => say(prompt)}><Volume2 size={20} /></button></p>
    {left === null ? <>
      <div className="art-kinds" role="group" aria-label="How long">{[1, 2, 3, 5].map((count) => <button key={count} type="button" aria-pressed={minutes === count} onClick={() => setMinutes(count)}>{count} min</button>)}</div>
      <button type="button" className="art-wide art-go" onClick={() => { end.current = Date.now() + minutes * 60_000; setLeft(minutes * 60_000); say(prompt); }}><Play size={20} />Start</button>
    </> : <>
      <output className="art-clock" data-low={left <= 10_000}>{left ? clock(left) : 'Time’s up!'}</output>
      <button type="button" className="art-wide" onClick={() => setLeft(null)}><RotateCcw size={18} />{left ? 'Stop' : 'Use the clock again'}</button>
    </>}
    <button type="button" className="art-wide" onClick={() => begin('timed', pick(CHALLENGES, prompt.replace(/^Draw /, '')))}><Shuffle size={18} />Another challenge</button>
  </>;
};

/** The few buttons an activity needs while the class is doing it. */
export const ActivityPanel: React.FC<{ activity: ActivityId; onChoose: () => void }> = ({ activity, onChoose }) => {
  const objects = useWhiteboardStore((s) => s.document.pages[s.activePageIndex]?.objects) ?? [];
  const art = useWhiteboardStore((s) => s.toolSettings.art);
  const colour = useWhiteboardStore((s) => s.toolSettings.color);
  const { setArtOptions, setArtColour, chooseArtTool } = useWhiteboardStore.getState();
  // The page needs the room, so only the activities that lean on their buttons start with them open.
  const [closed, setClosed] = useState(!['numbers', 'timed', 'shapes'].includes(activity));
  const [swaps, setSwaps] = useState(0);
  const answer = objects.filter((object) => object.artNote === 'answer');
  const guides = objects.filter((object) => object.artLayer === 'reference' && object.locked);
  const title = objects.find((object) => object.artNote === `activity:${activity}`);
  const children = objects.filter((object) => object.artNote === 'divider').length + 1;
  const keys = objects.filter((object): object is ShapeObject => object.type === 'shape' && Boolean(object.artNote?.startsWith('key:')));
  const name = ACTIVITIES.find((one) => one.id === activity)!.name;
  if (closed) return <button type="button" className="art-help-open wb-ui" onClick={() => setClosed(false)}><Puzzle size={20} />{name}</button>;
  return <FloatingPanel title={name} className={`art-help${activity === 'shapes' ? ' is-right' : ''}`} onClose={() => setClosed(true)}>
    {activity === 'half' && <>
      <button type="button" className="art-wide" aria-pressed={Boolean(art?.symmetry)} onClick={() => setArtOptions({ symmetry: art?.symmetry ? undefined : { kind: 'mirror', count: 2, x: PAGE.width / 2, y: PAGE.height / 2 } })}><FlipHorizontal2 size={18} />Mirror help</button>
      <ShowHide parts={answer} name="answer" /></>}
    {activity === 'dots' && <ShowHide parts={answer} name="picture" />}
    {activity === 'trace' && <ShowHide parts={guides} name="broken lines" />}
    {activity === 'grid' && <ShowHide parts={guides} name="grid" />}
    {activity === 'finish' && <button type="button" className="art-wide" onClick={() => begin('finish', pick(picturesFor('finish')).id)}><Shuffle size={18} />Another beginning</button>}
    {activity === 'shapes' && <StepControls />}
    {activity === 'numbers' && <div className="art-keys">{keys.map((key) => {
      const number = key.artNote!.slice(4);
      return <button key={key.id} type="button" aria-label={`Colour ${number}`} aria-pressed={colour === key.fillColor} style={{ background: key.fillColor }}
        onClick={() => { chooseArtTool('fill'); setArtColour(key.fillColor); }}>{number}</button>;
    })}</div>}
    {activity === 'timed' && title?.type === 'text' && <Challenge prompt={title.text} />}
    {activity === 'mural' && <>
      <button type="button" className="art-wide" aria-pressed={Boolean(art?.together)} onClick={() => setArtOptions({ together: !art?.together })}><Hand size={18} />Everyone draws at once</button>
      <button type="button" className="art-wide" aria-pressed={Boolean(art?.zones)} onClick={() => setArtOptions({ zones: art?.zones ? undefined : { width: PAGE.width, colours: zoneColours(children, swaps) } })}><Puzzle size={18} />A colour for each child</button>
      {art?.zones && <button type="button" className="art-wide" onClick={() => { setSwaps(swaps + 1); setArtOptions({ zones: { width: PAGE.width, colours: zoneColours(children, swaps + 1) } }); }}><RefreshCw size={18} />Swap colours</button>}
      <ShowHide parts={objects.filter((object) => object.artNote === 'divider')} name="dividing lines" /></>}
    {activity !== 'timed' && <button type="button" className="art-wide art-quiet" onClick={onChoose}>Choose another activity</button>}
  </FloatingPanel>;
};

interface Frame { id: string; index: number; picture: string }

/** Every page of the lesson with something drawn on it, framed on a wall. */
export const Gallery: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const pages = useWhiteboardStore((s) => s.document.pages);
  const renamePage = useWhiteboardStore((s) => s.renamePage);
  const setActivePageIndex = useWhiteboardStore((s) => s.setActivePageIndex);
  const [frames, setFrames] = useState<Frame[] | null>(null);
  const [large, setLarge] = useState<number | null>(null);
  const many = frames?.length ?? 0;

  useEffect(() => {
    let gone = false;
    void (async () => {
      const { ExportService } = await import('../services');
      const made: Frame[] = [];
      for (const [index, page] of useWhiteboardStore.getState().document.pages.entries()) {
        if (gone) return;
        if (!page.objects.some((object) => object.visible && !object.locked)) continue;
        const picture = await ExportService.exportPageToImage(page, { format: 'jpeg', quality: 0.9, scale: 0.8, download: false }).catch(() => '');
        if (picture) made.push({ id: page.id, index, picture });
        if (!gone) setFrames([...made]);
      }
      if (!gone) setFrames(made);
    })();
    return () => { gone = true; };
  }, []);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'Escape') { if (large === null) onClose(); else setLarge(null); }
      else if (large !== null && event.key === 'ArrowRight') setLarge((large + 1) % many);
      else if (large !== null && event.key === 'ArrowLeft') setLarge((large + many - 1) % many);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [large, many, onClose]);

  const nameOf = (id: string) => { const page = pages.find((one) => one.id === id); return page?.title || page?.name || ''; };
  const shown = large === null ? null : frames?.[large];
  return <div className="art-gallery" role="dialog" aria-modal="true" aria-label="Classroom art gallery">
    <header><h2>Our art gallery</h2><button type="button" aria-label="Close gallery" onClick={onClose} autoFocus><X size={26} /></button></header>
    {shown ? <div className="art-exhibit">
      <button type="button" aria-label="Picture before" disabled={many < 2} onClick={() => setLarge((large! + many - 1) % many)}><ChevronLeft size={34} /></button>
      <figure><img src={shown.picture} alt={nameOf(shown.id)} /><figcaption>{nameOf(shown.id)}</figcaption></figure>
      <button type="button" aria-label="Next picture" disabled={many < 2} onClick={() => setLarge((large! + 1) % many)}><ChevronRight size={34} /></button>
      <div className="art-exhibit-foot"><button type="button" onClick={() => setLarge(null)}><Images size={20} />All pictures</button>
        <button type="button" onClick={() => { setActivePageIndex(shown.index); onClose(); }}>Open this page</button></div>
    </div> : !frames ? <p>Hanging the pictures…</p> : !many ? <p>Nothing has been drawn in this lesson yet. Each page with a drawing on it will hang here.</p>
      : <div className="art-wall">{frames.map(({ id, picture }, i) => <figure key={id}>
        <button type="button" aria-label={`See ${nameOf(id)} large`} onClick={() => setLarge(i)}><img src={picture} alt="" /></button>
        <input aria-label="Name under the picture" defaultValue={nameOf(id)} maxLength={60} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== nameOf(id)) renamePage(id, name); }}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      </figure>)}</div>}
  </div>;
};
