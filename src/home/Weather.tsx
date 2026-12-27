import { useRef, useState } from 'react';
import { dateKey, skyFor, type Sky, type Weather } from '../dashboard/model';
import { displayTime, weatherStatus } from './homeModel';
import './weather.css';

const ZONE = 'Asia/Kolkata';
const PRACTICE: Sky[] = ['Sunny', 'Partly cloudy', 'Cloudy', 'Rainy', 'Foggy', 'Stormy', 'Snowy'];
const QUESTIONS: Record<Sky | 'Observe', string> = {
  Sunny: 'Where can you see a shadow? Point to it.',
  'Clear night': 'Can you spot the moon or any stars?',
  'Partly cloudy': 'What shapes can you find in the clouds?',
  Cloudy: 'Can you see blue sky between the clouds?',
  Rainy: 'What sound do raindrops make on the roof?',
  Stormy: 'Which comes first, the flash or the rumble?',
  Foggy: 'Can you see the trees far away clearly?',
  Snowy: 'What happens when a snowflake lands on a warm hand?',
  Observe: 'Look out of the window. Which picture matches the sky?',
};

/** The moving picture of the sky, drawn in CSS. */
function SkyArt({ sky, night = false }: { sky: Sky | 'Observe'; night?: boolean }) {
  if (sky === 'Observe') return <span aria-hidden="true" className="wx-art"><span className="wx-question">?</span></span>;
  const falling = ['Rainy', 'Stormy', 'Snowy'].includes(sky);
  return <span aria-hidden="true" className={`wx-art ${sky === 'Partly cloudy' ? 'wx-art-partly' : ''}`}>
    {['Sunny', 'Clear night', 'Partly cloudy'].includes(sky) && <span className={night ? 'wx-moon' : 'wx-sun'}><i /></span>}
    {sky !== 'Sunny' && sky !== 'Clear night' && <span className="wx-cloud" />}
    {sky === 'Foggy' && <span className="wx-fog" />}
    {falling && Array.from({ length: 7 }, (_, i) => <i key={i} className={sky === 'Snowy' ? 'wx-snow' : 'wx-drop'} style={{ left: `${19 + i * 10}%`, animationDelay: `${-i * 0.37}s` }} />)}
    {sky === 'Stormy' && <b className="wx-bolt">ϟ</b>}
  </span>;
}

type Props = { weather: Weather | null; now: number; sample: boolean };

/** Today's reading only: yesterday's weather is never shown as today's. */
function useToday({ weather, now, sample }: Props) {
  const status = weatherStatus(weather && dateKey(weather.updatedAt, ZONE) === dateKey(now, ZONE) ? weather : null, now);
  const today = status.kind === 'unavailable' ? null : status.weather;
  const time = today && new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(today.updatedAt);
  const note = sample && today ? 'Sample weather' : status.kind === 'unavailable' ? 'Forecast unavailable' : `${status.kind === 'stale' ? 'Earlier today' : 'Updated'} ${displayTime(time)}`;
  const night = today?.isDay === false;
  return { today, note, night, sky: today ? skyFor(today.code, night) : 'Observe' as const };
}

const tone = (sky: Sky | 'Observe', night: boolean) => `wx wx-${sky.split(' ')[0].toLowerCase()} ${night ? 'wx-night' : ''}`;

function WeatherLesson({ weather, now, sample, dialog }: Props & { dialog: React.RefObject<HTMLDialogElement | null> }) {
  const day = useToday({ weather, now, sample });
  const [practice, setPractice] = useState<Sky | null>(null);
  const [paused, setPaused] = useState(false);
  const sky = practice ?? day.sky, night = !practice && day.night;
  const today = practice ? null : day.today;
  return <dialog className="wx-dialog" aria-label="Weather lesson" ref={dialog} onClose={() => setPractice(null)}>
    <div className={`${tone(sky, night)} wx-full ${paused ? 'wx-paused' : ''}`}>
      <header>
        <div>JAIHIND INTERNATIONAL SCHOOL<br /><b>{new Intl.DateTimeFormat('en-IN', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</b></div>
        <button onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'} motion</button>
        <button onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <section>
        <SkyArt sky={sky} night={night} />
        <span className="wx-desc"><span>{practice ? 'Practice' : 'Today’s weather'} · Trichy</span><strong>{sky === 'Observe' ? 'Look outside' : sky}{today && ` ${Math.round(today.temperature)}°C`}</strong><small>{practice ? 'Practice sky' : day.note}</small></span>
      </section>
      {today && <div className="wx-stats">
        <div>Feels like<b>{Math.round(today.feelsLike)}°C</b></div><div>High<b>{Math.round(today.high)}°C</b></div>
        <div>Low<b>{Math.round(today.low)}°C</b></div><div>Rain chance<b>{Math.round(today.rain)}%</b></div>
      </div>}
      <h2 aria-live="polite">{QUESTIONS[sky]}</h2>
      <div className="wx-pick">{PRACTICE.map(name => <button key={name} aria-pressed={practice === name} onClick={() => setPractice(name)}><SkyArt sky={name} />{name}</button>)}</div>
      <footer>
        <button onClick={() => setPractice(null)} disabled={!practice}>Back to today</button>
        <span>Choose a picture to practise · Weather by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></span>
      </footer>
    </div>
  </dialog>;
}

/** Today's weather on the home page. Tapping it opens a full-screen weather lesson. */
export function WeatherBanner(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { today, note, night, sky } = useToday(props);
  return <>
    <button className={`${tone(sky, night)} wx-banner`} onClick={() => dialog.current?.showModal()}>
      <SkyArt sky={sky} night={night} />
      <span className="wx-desc"><span>Today’s weather</span><strong>{today ? `${sky} ${Math.round(today.temperature)}°C` : 'Look outside'}</strong><small>Trichy · {note}</small></span>
    </button>
    <WeatherLesson {...props} dialog={dialog} />
  </>;
}

/** The small weather button in the header of the other classroom screens. */
export function WeatherChip(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { today, night, sky } = useToday(props);
  if (!today) return <span className="sc-weather sc-weather-none">Weather unavailable</span>;
  return <>
    <button className="sc-weather" onClick={() => dialog.current?.showModal()} aria-label={`${Math.round(today.temperature)} degrees, ${sky}. Weather lesson`}>
      <SkyArt sky={sky} night={night} /><b>{Math.round(today.temperature)}°C</b><span>{sky}</span>
    </button>
    <WeatherLesson {...props} dialog={dialog} />
  </>;
}
