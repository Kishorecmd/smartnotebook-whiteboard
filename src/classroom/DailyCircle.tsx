import { useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import type { Weather } from '../dashboard/model';
import { WeatherBanner } from '../home/Weather';

import { dailyFacts, topics, type Topic } from './dailyFacts';
type Picture = {fileName: string; data: string; mimeType: string};
type Props = {now:number; timezone:string; weather:Weather|null; sample:boolean};
export function DailyCircle({now,timezone,weather,sample}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [topic, select] = useState<Topic>('day');
  const [answer, reveal] = useState(false);
  const [open, show] = useState(false);
  const [pictures, setPictures] = useState<Record<string,string>>({});
  const facts = dailyFacts(now, timezone);
  function start() {
    reveal(false);
    show(true);
    dialog.current?.showModal();
    if (!pictures.day) {
      // Reuse the installed EduPlay illustrations without importing a board or touching student work.
      void import('../templates/eduplay.jhw?raw').then(({default: raw}) => {
        const assets: Picture[] = JSON.parse(raw).assets;
        const images: Record<string,string> = {};
        for (const key of topics) {
          const asset = assets.find(item => item.fileName === key + '.webp');
          if (asset) images[key] = 'data:image/webp;base64,' + asset.data;
        }
        setPictures(images);
      }).catch(() => { /* Text and questions remain available offline. */ });
    }
  }
  return <>
    <button className="circle-launch" onClick={start} aria-label="Daily learning" title="Daily learning">
      <CalendarDays size={21}/><span>Daily learning</span>
    </button>
    <dialog className="circle-dialog" ref={dialog} aria-label="Daily learning" onClose={()=>show(false)}>
      {open && <>
        <header><h2>Daily learning</h2><strong>{new Intl.DateTimeFormat('en-IN',{timeZone:timezone,dateStyle:'full'}).format(now)}</strong>
          <button onClick={()=>dialog.current?.close()} aria-label="Close daily learning"><X/></button>
        </header>
        <WeatherBanner now={now} weather={weather} sample={sample}/>
        <div className="circle-topics">{topics.map(key=>
          <button key={key} aria-pressed={topic===key} onClick={()=>{select(key);reveal(false);}}>
            {pictures[key] && <img alt="" src={pictures[key]}/>}
            <span>{key}</span><b>{facts[key][0]}</b>
          </button>
        )}</div>
        <section aria-live="polite"><h3>{facts[topic][1]}</h3>
          {answer ? <p>{facts[topic][2]}</p> : <button onClick={()=>reveal(true)}>Show answer</button>}
        </section>
      </>}
    </dialog>
  </>;
}
