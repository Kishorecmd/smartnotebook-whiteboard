import { useEffect, useMemo, useRef, useState, type FC, type PointerEvent } from 'react';
import { BarChart3, Blocks, Calculator, Check, ChevronsDown, ChevronsUp, Delete, Eye, EyeOff, GripHorizontal, Hash, IndianRupee, Lightbulb, Maximize2, Minimize2, ChevronLeft, ChevronRight, MoreHorizontal, PenLine, PieChart, RefreshCw, RotateCcw, Ruler, Shapes, StepForward, Trophy, Undo2, Volume2, VolumeX, X } from 'lucide-react';
import { MAPPING_KEY } from '../dashboard/data';
import { playFinish, playRight, playTryAgain, say, setSoundOn, soundOn } from '../games/feedback';
import { randomSeed, seeded } from '../games/random';
import mitu from '../home/mitu.webp';
import { useWhiteboardStore } from '../store';
import { launchTeachingTool } from '../teaching-tools/launch';
import type { Category, Tool } from './kit';
import { GRADES, gradeFromName, right, type Grade, type Question } from './logic';
import { useWantedTool } from './open';
import { quizFor, TOOLS, toolsFor } from './tools';
import './maths-lab.css';

const CATEGORIES: [Category, string, typeof Hash, string][] = [['numbers', 'Numbers', Hash, 'Counting, number line, hundred chart'], ['arithmetic', 'Calculate', Calculator, 'Add, take away, multiply, divide'], ['place', 'Blocks', Blocks, 'Place value, abacus, number cards'], ['fractions', 'Fractions', PieChart, 'Fractions, decimals, percentages'],
  ['geometry', 'Geometry', Shapes, 'Shapes, angles, 3D, constructions'], ['measure', 'Measure', Ruler, 'Weight, capacity, temperature, length'], ['everyday', 'Money & time', IndianRupee, 'Shop, clock, calendar'], ['data', 'Graph', BarChart3, 'Tally, pictographs, bars, graphs']];
const BOARD_TOOLS: [string, string][] = [['ruler', 'Ruler'], ['protractor', 'Protractor'], ['compass', 'Compass'], ['calculator', 'Calculator'], ['number-line', 'Board number line'], ['graph-paper', 'Graph paper']];
const GRADE_KEY = 'jhw-maths-grade';
const PRAISE = ['Well done!', 'That’s right!', 'Super work!', 'You got it!'];

function firstGrade(): Grade {
  try {
    const kept = localStorage.getItem(GRADE_KEY);
    if (kept !== null && GRADES[Number(kept)]) return Number(kept) as Grade;
    return gradeFromName((JSON.parse(localStorage.getItem(MAPPING_KEY) || 'null') as { grade?: string } | null)?.grade) ?? 3;
  } catch { return 3; }
}
const scale = () => Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
/** Symbols read out as a teacher would say them. */
const spoken = (text: string) => text.replace(/−/g, ' minus ').replace(/×/g, ' times ').replace(/÷/g, ' divided by ').replace(/=\s*\?/g, 'equals what').replace(/\?(?=\s*[=/+])/g, 'what').replace(/₹(\d+)/g, '$1 rupees').replace(/°C/g, ' degrees').replace(/°/g, ' degrees').replace(/(\d+)\/(\d+)/g, '$1 over $2');

type Quiz = { set: { tool: Tool; q: Question }[]; at: number; results: boolean[]; teams: 1 | 2 };

/** The topics of one group. Arrows appear when there are more than fit. */
const Topics: FC<{ list: Tool[]; tool: Tool; pick: (one: Tool) => void }> = ({ list, tool, pick }) => {
  const row = useRef<HTMLDivElement>(null), [more, setMore] = useState({ left: false, right: false, any: false });
  const look = () => { const el = row.current; if (el) setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4, any: el.scrollWidth > el.parentElement!.clientWidth + 1 }); };
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    // Both arrows keep their place once needed, so the row only changes size when the window or the arrows do.
    const watch = new ResizeObserver(() => { const on = el.querySelector<HTMLElement>('[aria-pressed=true]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; look(); });
    watch.observe(el);
    return () => watch.disconnect();
  }, [tool]);
  const slide = (way: number) => { const el = row.current; if (el) el.scrollLeft += way * el.clientWidth * 0.7; };
  const arrow = (way: 1 | -1, on: boolean) => more.any && <button type="button" className="ml-arrow" style={{ visibility: on ? undefined : 'hidden' }} aria-label={way < 0 ? 'Earlier topics' : 'More topics'} onClick={() => slide(way)}>{way < 0 ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}</button>;
  return <div className="ml-topics">
    {arrow(-1, more.left)}
    <div className="ml-chips" role="group" aria-label="Activities" ref={row} onScroll={look}>{list.map((one) => <button key={one.id} type="button" aria-pressed={one === tool} onClick={() => pick(one)}>{one.name}</button>)}</div>
    {arrow(1, more.right)}
  </div>;
};

export const MathsLab: FC = () => {
  const { toggleOverlayTool, setTool: setPen } = useWhiteboardStore.getState();
  const wanted = useWantedTool((state) => state.tool);
  const [grade, setGrade] = useState<Grade>(firstGrade);
  const [tool, setTool] = useState<Tool>(() => toolsFor(grade)[0]);
  const [seed, setSeed] = useState(randomSeed), [round, setRound] = useState(0);
  const [step, setStep] = useState(0), [shown, setShown] = useState(false), [hint, setHint] = useState(false), [asking, setAsking] = useState(true);
  const [typed, setTyped] = useState(''), [mark, setMark] = useState<'right' | 'wrong' | null>(null), [stars, setStars] = useState(0);
  const [folded, setFolded] = useState(false), [large, setLarge] = useState(false), [more, setMore] = useState(false), [sound, setSound] = useState(soundOn), [quiz, setQuiz] = useState<Quiz | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number } | null>(null), counted = useRef(false);

  const free = useMemo(() => tool.make(grade, seeded(seed)), [tool, grade, seed]);
  const now = quiz ? quiz.set[Math.min(quiz.at, quiz.set.length - 1)] : null;
  const active = now?.tool ?? tool, q = now?.q ?? free, finished = !!quiz && quiz.at >= quiz.set.length, little = grade < 3;

  const clear = () => { setStep(0); setShown(false); setHint(false); setTyped(''); setMark(null); setRound((n) => n + 1); counted.current = false; };
  const pick = (next: Tool, level: Grade = grade) => { setQuiz(null); setMore(false); setTool(next); setGrade(level); setSeed(randomSeed()); clear(); };
  const changeGrade = (level: Grade) => { try { localStorage.setItem(GRADE_KEY, String(level)); } catch { /* Kept for this visit only. */ } setStars(0); pick(toolsFor(level).includes(tool) ? tool : toolsFor(level, tool.category)[0] ?? toolsFor(level)[0], level); };

  // A button elsewhere, such as "Move the pieces" on Fractions, can ask for one activity.
  useEffect(() => {
    const next = wanted && TOOLS.find((one) => one.id === wanted);
    if (!next) return;
    useWantedTool.setState({ tool: null });
    setFolded(false);
    pick(next, Math.max(next.grades[0], Math.min(next.grades[1], grade)) as Grade);
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const reset = () => setPlace(null);
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);

  const answer = (value: string) => {
    if (mark === 'right' || (quiz && mark)) return;
    const good = right(value, q.answer);
    setTyped(value); setMark(good ? 'right' : 'wrong');
    if (good) { playRight(); if (little) say(PRAISE[round % PRAISE.length]); } else playTryAgain();
    if (quiz) { setQuiz({ ...quiz, results: [...quiz.results, good] }); setShown(true); }
    else if (good) { if (!counted.current && !shown) setStars((n) => n + 1); counted.current = true; setShown(true); }
  };
  const next = () => { if (step < q.steps.length) { setStep(step + 1); if (little) say(spoken(q.steps[step])); } };
  const reveal = () => { setStep(q.steps.length); setShown(true); };
  const another = () => { setSeed(randomSeed()); clear(); };
  const startQuiz = (teams: 1 | 2) => { setMore(false); setQuiz({ set: quizFor(grade, 10, randomSeed()), at: 0, results: [], teams }); clear(); };
  const onward = () => { if (!quiz) return; if (quiz.at === quiz.set.length - 1) playFinish(); setQuiz({ ...quiz, at: quiz.at + 1 }); clear(); };
  const key = (k: string) => { if (mark === 'right' || (quiz && mark)) return; setMark(null); setTyped((old) => k === '⌫' ? old.slice(0, -1) : k === '−' ? old.startsWith('-') ? old.slice(1) : `-${old}` : k === '.' && old.includes('.') ? old : (old + k).slice(0, 10)); };

  const start = (event: PointerEvent) => {
    if ((event.target as Element).closest('button,select') || !panel.current || (large && !folded)) return;
    const box = panel.current.getBoundingClientRect();
    grab.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!grab.current || !panel.current) return;
    const box = panel.current.getBoundingClientRect();
    setPlace({ left: Math.min(Math.max(8, event.clientX - grab.current.x), Math.max(8, window.innerWidth - box.width - 8)) / scale(), top: Math.min(Math.max(8, event.clientY - grab.current.y), Math.max(8, window.innerHeight - (folded ? box.height : Math.min(box.height, window.innerHeight * 0.75)) - 8)) / scale() });
  };
  const stop = () => { grab.current = null; };

  const numeric = !q.choices, team = quiz ? quiz.at % 2 : 0, score = (side: number) => quiz ? quiz.results.filter((good, i) => good && i % 2 === side).length : 0;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ...(grade > 4 ? ['.', '−'] : []), '⌫'];
  const View = active.View;
  return <div ref={panel} className="ml-lab wb-ui" role="dialog" aria-label="Maths Lab" data-folded={folded} data-large={large && !folded} style={place && (!large || folded) ? { left: place.left, top: place.top, right: 'auto', bottom: 'auto', transform: 'none' } : undefined}
    onKeyDown={(event) => { event.stopPropagation(); if ((event.target as Element).closest('select,input,.ml-move,.ml-tap')) return; if (numeric && !folded && /^[0-9.]$/.test(event.key) && (event.key !== '.' || grade > 4)) key(event.key); else if (numeric && event.key === 'Backspace') key('⌫'); }}>
    <header className="ml-head" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
      <GripHorizontal size={18} aria-hidden="true" /><b>Maths Lab</b>
      {!folded && <select aria-label="Class" value={grade} onChange={(event) => changeGrade(Number(event.target.value) as Grade)}>{GRADES.map((name, i) => <option key={name} value={i}>{name}</option>)}</select>}
      {!folded && !quiz && stars > 0 && <span className="ml-stars" aria-label={`${stars} correct`}>⭐ {stars}</span>}
      <span className="ml-space" />
      {!folded && <button type="button" aria-label={large ? 'Make smaller' : 'Fill the screen'} title={large ? 'Make smaller' : 'Fill the screen'} onClick={() => setLarge(!large)}>{large ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</button>}
      <button type="button" aria-label={folded ? 'Open Maths Lab' : 'Fold away'} title={folded ? 'Open' : 'Fold away'} aria-expanded={!folded} onClick={() => setFolded(!folded)}>{folded ? <ChevronsDown size={20} /> : <ChevronsUp size={20} />}</button>
      <button type="button" aria-label="Close Maths Lab" title="Close" onClick={() => toggleOverlayTool('maths-lab')}><X size={20} /></button>
    </header>
    <nav className="ml-bar-row" aria-label="Maths tools">
      <button type="button" title="Fold away and write on the board" onClick={() => { setFolded(true); setPen('pen'); }}><PenLine size={22} /><span>Pen</span></button>
      {CATEGORIES.map(([id, name, Icon, about]) => { const list = toolsFor(grade, id); return <button key={id} type="button" title={about} disabled={!list.length} aria-pressed={!quiz && !more && !folded && tool.category === id} onClick={() => { setFolded(false); if (quiz || tool.category !== id) pick(list[0]); else setMore(false); }}><Icon size={22} /><span>{name}</span></button>; })}
      <button type="button" aria-pressed={(more || !!quiz) && !folded} onClick={() => { setFolded(false); setMore(folded || !more); }}><MoreHorizontal size={22} /><span>More</span></button>
    </nav>
    {/* Folding only hides the activity, so a child's work is still there when it opens again. */}
    <div className="ml-body" hidden={folded}>
      {more ? <div className="ml-more">
        <section><h3>Class practice</h3><p>Ten mixed questions for {GRADES[grade]}. Nothing is saved.</p><div><button type="button" onClick={() => startQuiz(1)}><Check size={20} />Check the class</button><button type="button" onClick={() => startQuiz(2)}><Trophy size={20} />Two-team game</button></div></section>
        <section><h3>Put on the board</h3><div>{BOARD_TOOLS.map(([id, name]) => <button key={id} type="button" onClick={() => { if (launchTeachingTool(id)) { setMore(false); setFolded(true); } }}>{name}</button>)}</div></section>
        <section><h3>Sound</h3><div><button type="button" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}{sound ? 'Sound is on' : 'Sound is off'}</button></div></section>
      </div> : finished && quiz ? <div className="ml-more ml-result">
        <h3>{quiz.teams === 2 ? score(0) === score(1) ? 'It’s a draw!' : `Team ${score(0) > score(1) ? 'A' : 'B'} wins!` : `${quiz.results.filter(Boolean).length} out of ${quiz.set.length}`}</h3>
        {quiz.teams === 2 && <p>Team A: {score(0)} · Team B: {score(1)}</p>}
        <ol>{quiz.set.map(({ tool: one, q: asked }, i) => <li key={i} data-good={quiz.results[i]}><span aria-label={quiz.results[i] ? 'Right' : 'Not yet'}>{quiz.results[i] ? '✓' : '✗'}</span><span>{asked.ask} <b>{asked.answer}</b></span>{!quiz.results[i] && <button type="button" onClick={() => pick(one)}>Practise {one.name.toLowerCase()}</button>}</li>)}</ol>
        <div><button type="button" onClick={() => startQuiz(quiz.teams)}><RefreshCw size={20} />Play again</button><button type="button" onClick={() => pick(tool)}>Finish</button></div>
      </div> : <>
        {quiz ? <div className="ml-chips"><b>Question {quiz.at + 1} of {quiz.set.length}</b>{quiz.teams === 2 && <><span data-turn={team === 0}>Team A: {score(0)}</span><span data-turn={team === 1}>Team B: {score(1)}</span></>}<button type="button" onClick={() => pick(tool)}>Stop</button></div>
          : <Topics key={`${grade}-${tool.category}`} list={toolsFor(grade, tool.category)} tool={tool} pick={pick} />}
        <div className="ml-stage">
          <div className="ml-ask">
            {little && <span className="ml-mitu" aria-hidden="true" style={{ backgroundImage: `url(${mitu})`, backgroundPosition: `${mark === 'right' ? 100 : hint || step ? 50 : 0}% center` }} />}
            <p aria-live="polite">{asking || quiz ? q.ask : 'Explore freely.'}</p>
            <button type="button" aria-label="Read the question aloud" title="Read aloud" disabled={!sound} onClick={() => say(spoken(q.ask))}><Volume2 size={20} /></button>
            {!quiz && <button type="button" aria-label={asking ? 'Hide question' : 'Show question'} title={asking ? 'Hide question' : 'Show question'} onClick={() => setAsking(!asking)}>{asking ? <EyeOff size={20} /> : <Eye size={20} />}</button>}
          </div>
          <div className="ml-picture"><View key={`${active.id}-${quiz ? `q${quiz.at}` : seed}-${round}`} q={q} step={step} shown={shown} grade={grade} /></div>
          <div className="ml-side">
            <div className="ml-help" aria-live="polite">{hint && !step && <p><Lightbulb size={18} aria-hidden="true" />{q.hint}</p>}{step > 0 && <p><b>{step}</b>{q.steps[step - 1]}</p>}{mark && <p data-mark={mark}>{mark === 'right' ? PRAISE[round % PRAISE.length] : quiz ? `The answer is ${q.answer}.` : 'Not yet. Have another look.'}</p>}{shown && !mark && <p data-mark="right">Answer: {q.answer}</p>}</div>
            {(asking || quiz) && <div className="ml-answer" role="group" aria-label="Answer">{q.choices ? q.choices.map((choice) => <button key={choice} type="button" className="ml-choice" data-mark={shown && choice === q.answer ? 'right' : mark === 'wrong' && choice === typed ? 'wrong' : undefined} onClick={() => answer(choice)}>{choice}</button>)
              : <><output data-mark={mark ?? undefined} aria-label="Your answer">{typed.replace('-', '−') || '?'}</output>{keys.map((k) => <button key={k} type="button" aria-label={k === '⌫' ? 'Delete' : k === '−' ? 'Minus' : k === '.' ? 'Point' : k} onClick={() => key(k)}>{k === '⌫' ? <Delete size={20} /> : k}</button>)}<button type="button" className="ml-check" disabled={!typed || typed === '-'} onClick={() => answer(typed)}><Check size={20} />Check</button></>}</div>}
            <div className="ml-actions">{quiz ? <button type="button" className="ml-check" disabled={!mark} onClick={onward}><StepForward size={20} />{quiz.at === quiz.set.length - 1 ? 'See the score' : 'Next question'}</button> : <>
              <button type="button" onClick={() => { setHint(true); if (little) say(spoken(q.hint)); }}><Lightbulb size={20} />Hint</button>
              <button type="button" disabled={step >= q.steps.length} onClick={next}><StepForward size={20} />Next step</button>
              <button type="button" onClick={reveal}><Eye size={20} />Answer</button>
              <button type="button" onClick={clear}><Undo2 size={20} />Try again</button>
              <button type="button" onClick={another}><RefreshCw size={20} />New question</button>
              <button type="button" onClick={() => { clear(); setStars(0); setAsking(true); }}><RotateCcw size={20} />Reset</button></>}</div>
          </div>
        </div>
      </>}
    </div>
  </div>;
};
