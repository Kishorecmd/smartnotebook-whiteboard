import { Apple, Brush, Cat, Flower2, Pencil, Puzzle, Star, Sun, Volume2 } from 'lucide-react';
import type { GameId } from './catalog';

const colours = ['#ed5266', '#476be3', '#028772'];
function tiles(value: string) {
  return [...value].map((letter, index) => <b key={letter} style={{ background: colours[index] }}>{letter}</b>);
}

export function GameSample({ id }: { id: GameId }) {
  const examples = {
    letters: <><Volume2 color="#7451cb" />{tiles('A')}<Apple fill="#ff6265" color="#b53552" /></>,
    words: <><Cat fill="#ffd579" color="#804421" />{tiles('cat')}</>,
    count: <>{[1, 2, 3].map(i => <Star key={i} fill="#ffcf39" color="#dc8200" />)}</>,
    order: tiles('123'),
    shapes: <><i className="gm-circle" /><i className="gm-triangle" /><i className="gm-square" /></>,
    memory: <><b><Sun fill="#ffcf39" color="#db7000" /></b><b style={{background:'#df545f'}}>?</b><b><Sun fill="#ffcf39" color="#db7000" /></b></>,
    puzzle: <>{colours.map(c => <Puzzle key={c} color="white" fill={c} />)}</>,
    trace: <><svg viewBox="0 0 60 60"><path d="M6 54L30 6L54 54M16 35H44" stroke="#00876b" strokeWidth="6" strokeDasharray="3 8" strokeLinecap="round" fill="none" /></svg><Pencil fill="#ffcb44" color="#8b522b" /></>,
    colouring: <><Flower2 color="#08795a" fill="#ffa9c3" /><Brush color="#5341a2" fill="#ae97ff" /></>,
    drawing: <><svg viewBox="0 0 110 60" style={{width:'1.8em'}}><path d="M5 40 Q50 -14 26 32 T54 35 T82 36 L105 35" fill="none" stroke="#e45467" strokeWidth="7" strokeLinecap="round" /></svg><Pencil fill="#ff8392" color="#a53054" /></>,
  };
  return <div className={'gm-sample gm-demo-' + id} aria-hidden="true"><div>{examples[id]}</div></div>;
}
