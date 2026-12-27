import { useEffect, useState } from 'react';
import { Blocks, LayoutTemplate, Minus, Plus, Rocket, RotateCcw, Star, Sun, Timer, Waves } from 'lucide-react';
import { DashboardModal } from '../dashboard/dialogs';
import { themes, widgetNames, type StudioState } from './studioModel';
import './studio.css';

const themeCards = [[Sun, 'Attendance, timetable and vocabulary'], [Rocket, 'Countdown and class rewards'], [Waves, 'Learning goals, vocabulary and timer']] as const;
const COUNTDOWN = 180;

/** Mitu, and the teacher's buttons for changing how the home page looks. */
export function Studio({ studio, studentMode }: { studio: StudioState; studentMode: boolean }) {
  const [panel, setPanel] = useState<'Templates' | 'Widgets' | null>(null);
  const [hops, setHops] = useState(0);
  useEffect(() => { if (studentMode) setPanel(null); }, [studentMode]);
  return <>
    <button className="mitu" aria-label="Make Mitu jump" onClick={() => setHops(hops + 1)}><span className="mitu-hop" key={hops}><span className={`bird b${studio.theme}`} /></span></button>
    {!studentMode && <div className="controls">
      <button onClick={() => setPanel('Templates')}><LayoutTemplate size={20} aria-hidden="true" />Templates</button>
      <button onClick={() => setPanel('Widgets')}><Blocks size={20} aria-hidden="true" />Widgets</button>
    </div>}
    {!studentMode && panel && <DashboardModal title={panel} close={() => setPanel(null)}>
      {panel === 'Templates'
        ? <div className="themes">{themeCards.map(([Icon, about], i) => <button key={i} aria-pressed={studio.theme === i} onClick={() => { studio.chooseTheme(i); setPanel(null); }}><span className={`bird b${i}`} /><span><b><Icon size={19} aria-hidden="true" />{themes[i]}</b><small>{about}</small></span></button>)}</div>
        : <div className="choices">{widgetNames.map((name, i) => <label key={name}><input type="checkbox" checked={studio.has(i)} onChange={() => studio.toggle(i)} />{name}</label>)}<button onClick={() => setPanel(null)}>Done</button></div>}
    </DashboardModal>}
  </>;
}

/** The countdown and the class stars. Both start again when the home page is left. */
export function StudioTools({ studio, studentMode }: { studio: StudioState; studentMode: boolean }) {
  const [stars, setStars] = useState(0);
  const [left, setLeft] = useState(COUNTDOWN);
  const [endAt, setEndAt] = useState<number | null>(null);
  useEffect(() => {
    if (!endAt) return;
    const tick = () => { const next = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)); setLeft(next); if (!next) setEndAt(null); };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [endAt]);
  const startOrPause = () => {
    if (endAt) { setEndAt(null); return; }
    setLeft(left || COUNTDOWN); setEndAt(Date.now() + (left || COUNTDOWN) * 1000);
  };
  return <>
    {studio.has(6) && <section className="sc-card sc-mini game" aria-label="Countdown"><h2><Timer size={18} aria-hidden="true" />Countdown</h2><div>
      <strong>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Time’s up!'}</strong>
      {!studentMode && <><button onClick={startOrPause}>{endAt ? 'Pause' : 'Start'}</button><button aria-label="Reset timer" onClick={() => { setEndAt(null); setLeft(COUNTDOWN); }}><RotateCcw size={20} /></button></>}
    </div></section>}
    {studio.has(7) && <section className="sc-card sc-mini game rewards" aria-label="Class stars"><h2><Star size={18} aria-hidden="true" />Class stars</h2><div>
      <strong key={stars}>⭐ {stars}</strong>
      {!studentMode && <><button aria-label="Remove star" onClick={() => setStars(Math.max(0, stars - 1))}><Minus size={20} /></button><button aria-label="Award star" onClick={() => setStars(stars + 1)}><Plus size={20} /></button></>}
    </div></section>}
  </>;
}
