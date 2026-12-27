import { useEffect, useRef, useState } from 'react';
import { BookOpen, ExternalLink, Lightbulb, MessageCircle, Volume2 } from 'lucide-react';
import { z } from 'zod';
import { classroomRequest } from '../dashboard/data';
import { CVC_WORDS, LETTER_PICTURES } from '../games/content';
import { say, soundOn } from '../games/feedback';
import { DAILY_WORDS } from './dailyWords';
import { wordOfTheDay } from './homeModel';

const DICTIONARY = 'https://lms.jaihind.school';
const media = z.string().startsWith(`${DICTIONARY}/dictionary-media/words/`).nullable();
const EntrySchema = z.object({ id: z.string(), word: z.string(), meaning: z.string(), picture: media, sayWord: media, sayMeaning: media });
type Entry = z.infer<typeof EntrySchema>;

/** Today's word from the LMS picture dictionary: its picture, sounds and meaning, one tap from its full page. */
export function WordOfTheDay({ date, studentMode }: { date: string; studentMode: boolean }) {
  const id = wordOfTheDay(date, DAILY_WORDS);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [noPicture, setNoPicture] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setEntry(null);
    const load = () => classroomRequest(`word/${id}`, undefined, abort.signal)
      .then(data => { const parsed = EntrySchema.parse(data); if (!abort.signal.aborted) setEntry(parsed); })
      .catch(() => { if (!abort.signal.aborted) timer = setTimeout(load, 120000); });
    void load();
    return () => { abort.abort(); clearTimeout(timer); audio.current?.pause(); audio.current = null; };
  }, [id]);

  const word = entry?.word ?? id[0].toUpperCase() + id.slice(1);
  // The dictionary's recorded voice, or the device's own voice without it.
  const play = (url: string | null | undefined, text: string) => {
    if (!soundOn()) return;
    audio.current?.pause();
    globalThis.speechSynthesis?.cancel();
    if (!url) { say(text); return; }
    const player = new Audio(url);
    audio.current = player;
    player.play().catch(() => { if (audio.current === player) say(text); });
  };
  const emoji = [...LETTER_PICTURES, ...CVC_WORDS].find(w => w.word === id)?.picture;
  const picture = entry?.picture && noPicture !== entry.picture
    ? <img src={entry.picture} alt={word} referrerPolicy="no-referrer" onError={() => setNoPicture(entry.picture!)} />
    : <span className="sc-word-emoji" role="img" aria-label={word}>{emoji ?? <BookOpen size={44} />}</span>;
  const page = `${DICTIONARY}/dictionary?word=${encodeURIComponent(id)}`;

  return <section className="sc-card sc-mini sc-word-day" aria-label="Word of the day">
    <h2><Lightbulb size={17} aria-hidden="true" />Word of the day
      {!studentMode && <a className="sc-link sc-card-action" href={page} target="_blank" rel="noopener noreferrer" aria-label={`Open ${word} in the picture dictionary`}>Dictionary<ExternalLink size={15} aria-hidden="true" /></a>}</h2>
    <div className="sc-word-body">
      {/* The dictionary leads on to the rest of the LMS, so students are not sent there. */}
      {studentMode ? <span className="sc-word-picture">{picture}</span>
        : <a className="sc-word-picture" href={page} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">{picture}</a>}
      <div className="sc-word-text"><b className={word.length > 8 ? 'sc-long' : undefined}>{word}</b>{entry?.meaning && <p>{entry.meaning}</p>}</div>
      <div className="sc-word-buttons">
        <button className="sc-say" aria-label={`Say ${word}`} title="Say the word" onClick={() => play(entry?.sayWord, word)}><Volume2 size={22} /></button>
        {entry?.meaning && <button className="sc-say sc-say-meaning" aria-label={`Say what ${word} means`} title="Say the meaning" onClick={() => play(entry.sayMeaning, entry.meaning)}><MessageCircle size={21} /></button>}
      </div>
    </div>
  </section>;
}
