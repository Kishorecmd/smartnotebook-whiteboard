import { useCallback, useEffect, useMemo, useRef, useState, type FC, type PointerEvent } from 'react';
import { BarChart3, Bug, Check, ChevronsDown, ChevronsUp, CircleHelp, CloudRain, ClipboardPlus, Eraser, FlaskConical, Gauge, GripHorizontal, HeartPulse, Leaf, Lightbulb, Magnet, Maximize2, Microscope, Minimize2, MoreHorizontal, Orbit, Pause, PenLine, Pencil, Play, Recycle, RefreshCw, RotateCcw, Save, StepForward, Tag as TagIcon, Target, Trophy, Volume2, VolumeX, X, Beaker } from 'lucide-react';
import { MAPPING_KEY } from '../dashboard/data';
import { playFinish, playRight, playTryAgain, say, setSoundOn, soundOn } from '../games/feedback';
import { randomSeed, seeded } from '../games/random';
import mitu from '../home/mitu.webp';
import { choose, GRADES, gradeFromName, type Grade } from '../maths-lab/logic';
import { openMathsLab } from '../maths-lab/open';
import { Topics } from '../maths-lab/Topics';
import '../maths-lab/maths-lab.css';
import { useWhiteboardStore } from '../store';
import { launchTeachingTool } from '../teaching-tools/launch';
import { Ink, type Stroke } from './Ink';
import { BelowContext, type Group, type Model } from './kit';
import { shown, type Reading } from './logic';
import { MemoryContext, newMemory } from './memory';
import { ModelGuard } from './ModelGuard';
import { asked, asksFor, MODELS, modelsFor, quizSet, type Asked } from './models';
import { useWantedModel } from './open';
import { downloadReport } from './report';
import { Results } from './Results';
import { deleteExperiment, listExperiments, makeExperiment, newId, saveExperiment, sessionFrom, workOf, type Experiment } from './saved';
import { SavedList } from './SavedList';
import { desk, newDesk, newSession, started, type Notes, type Session } from './session';
import { DONE, doneIn, endLevel, tasksFor } from './tasks';
import './science-lab.css';

const GROUPS: [Group, string, typeof Leaf, string, string][] = [['plants', 'Plants', Leaf, 'Growing, parts, making food, flowers', '💧'], ['animals', 'Animals', Bug, 'Life cycles, habitats, food chains', '🔍'], ['body', 'Body', HeartPulse, 'Senses, heart, lungs, digestion, bones', '🔍'], ['space', 'Space', Orbit, 'Day and night, planets, Moon, seasons', '🔭'], ['weather', 'Weather', CloudRain, 'Water cycle, weather chart', '☂️'], ['materials', 'Materials', Beaker, 'Solids, liquids, gases, properties', '🧪'],
  ['forces', 'Forces', Magnet, 'Magnets, friction, gravity', '🧲'], ['energy', 'Energy', Lightbulb, 'Circuits, light, shadows, sound', '💡'], ['environment', 'Earth care', Recycle, 'Waste, pollution, saving', '🌳'], ['measure', 'Measure', Microscope, 'Microscope, compass, rain gauge', '🔬'], ['experiment', 'Experiment', FlaskConical, 'Question, predict, test, record', '🥼']];
const TOOLS: [string, () => boolean | void][] = [['Thermometer', () => openMathsLab('thermometer')], ['Balance scale', () => openMathsLab('balance')], ['Measuring jug', () => openMathsLab('jug')], ['Measuring tape', () => openMathsLab('tape')], ['Stopwatch', () => launchTeachingTool('timer')], ['Magnifying glass', () => launchTeachingTool('magnifying-glass')], ['Spotlight', () => launchTeachingTool('spotlight')], ['Periodic table', () => launchTeachingTool('periodic-table')]];
const INSTRUMENTS: [string, string][] = [['Microscope', 'microscope'], ['Measuring cylinder', 'cylinder'], ['Magnetic compass', 'compass'], ['Rain gauge and wind vane', 'station'], ['Magnet', 'magnet'], ['Torch and shadows', 'shadow']];
const GRADE_KEY = 'jhw-maths-grade', INKS = ['#d23f36', '#1f3a34', '#2f6fd0'], PRAISE = ['Well done!', 'That’s right!', 'Super thinking!', 'You got it!'];

function firstGrade(): Grade {
  try {
    const kept = localStorage.getItem(GRADE_KEY);
    if (kept !== null && GRADES[Number(kept)]) return Number(kept) as Grade;
    return gradeFromName((JSON.parse(localStorage.getItem(MAPPING_KEY) || 'null') as { grade?: string } | null)?.grade) ?? 3;
  } catch { return 3; }
}
const scale = () => Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
/** The check or challenge that is open. `mixed` is the order its choices are shown in. */
type Try = { i: number; mixed: string[]; picked: string | null; good: boolean | null; said: string; hint: boolean };
type Quiz = { set: Asked[]; at: number; results: boolean[]; teams: 1 | 2 };

export const ScienceLab: FC = () => {
  const { toggleOverlayTool, setTool: setPen } = useWhiteboardStore.getState();
  const wanted = useWantedModel((state) => state.model);
  const [grade, setGrade] = useState<Grade>(() => desk.now.grade ?? firstGrade()), [model, setModel] = useState<Model>(() => MODELS.find((one) => one.id === desk.now.model) ?? modelsFor(grade)[0]), [round, setRound] = useState(0);
  const [begin] = useState<Session>(() => desk.now.sessions[model.id] ?? newSession(model));
  const [t, setT] = useState(begin.t), [playing, setPlaying] = useState(false), [slow, setSlow] = useState(false), [stage, setStage] = useState(begin.stage), [labels, setLabels] = useState(begin.labels), [voice, setVoice] = useState(() => grade < 3);
  const [ask, setAsk] = useState<Asked | null>(null), [asks, setAsks] = useState(begin.asks), [picked, setPicked] = useState<string | null>(null), [stars, setStars] = useState(0), [quiz, setQuiz] = useState<Quiz | null>(null);
  const [view, setView] = useState<'model' | 'results' | 'more'>('model'), [notes, setNotes] = useState<Notes>(begin.notes), [wrote, setWrote] = useState(''), [hasReading, setHasReading] = useState(false), [notice, setNotice] = useState('');
  const [memory, setMemory] = useState(begin.memory), [saved, setSaved] = useState(begin.saved), [kept, setKept] = useState(listExperiments), [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [task, setTask] = useState<Try | null>(null), [below, setBelow] = useState<HTMLElement | null>(null);
  const [inking, setInking] = useState(false), [ink, setInk] = useState(INKS[0]), [strokes, setStrokes] = useState<Stroke[]>(begin.strokes);
  const [folded, setFolded] = useState(false), [large, setLarge] = useState(false), [sound, setSound] = useState(soundOn), [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number } | null>(null), reading = useRef<Reading | null>(null), still = useRef(false), pace = slow ? 0.35 : 1;
  const read = useCallback((next: Reading | null) => { reading.current = next; setHasReading(!!next); setNotice(next?.note ?? ''); if (next && still.current) setWrote((old) => old.startsWith(`Written down: ${next.at}.`) ? old : ''); }, []);
  // Without a clock, a new setting is a new thing to measure, so the last record is no longer shown beside it.
  useEffect(() => { still.current = !model.moves; });

  const session: Session = { t, stage, labels, asks, strokes, notes, memory, saved };
  // Each model keeps its own work. Only Reset, opening a saved experiment and closing the lab replace it.
  const put = () => { endLevel(memory.values); desk.now.sessions[model.id] = session; desk.now.last[model.group] = model.id; desk.now.model = model.id; desk.now.grade = grade; };
  const quiet = () => { if (task) { setTask(null); setRound((n) => n + 1); } setPlaying(false); setInking(false); setAsk(null); setPicked(null); setWrote(''); setMessage(null); globalThis.speechSynthesis?.cancel(); };
  const show = (next: Model, one: Session, level: Grade) => { quiet(); setQuiz(null); setView('model'); setModel(next); setGrade(level); setT(one.t); setStage(one.stage); setLabels(one.labels); setAsks(one.asks); setStrokes(one.strokes); setNotes(one.notes); setMemory(one.memory); setSaved(one.saved); };
  const pick = (next: Model, level: Grade = grade) => { put(); show(next, next.id === model.id ? session : desk.now.sessions[next.id] ?? newSession(next), level); };
  const reset = () => { quiet(); setT(0); setStage(0); setStrokes([]); setMemory(newMemory()); setSaved(null); setRound((n) => n + 1); };
  const changeGrade = (level: Grade) => { try { localStorage.setItem(GRADE_KEY, String(level)); } catch { /* Kept for this visit only. */ } setStars(0); setVoice(level < 3); pick(modelsFor(level).includes(model) ? model : modelsFor(level, model.group)[0] ?? modelsFor(level)[0], level); };
  const tasks = tasksFor(model.tasks, grade), doing = task ? tasks[task.i] : undefined, done = doneIn(memory.values);
  const openTask = (i: number) => {
    const one = tasks[i], was = endLevel(memory.values);
    if (!one) return;
    setInking(false); setAsk(null); setPicked(null); setWrote('');
    if (one.setup) Object.assign(memory.values, structuredClone(one.setup), 'tapped' in one.setup ? { tapped: { ...(one.setup.tapped as object), stage } } : {});
    if (one.setup || was) setRound((n) => n + 1);
    setTask({ i, mixed: one.choices ? choose(one.choices[0], one.choices.slice(1), seeded(randomSeed())) : [], picked: null, good: null, said: '', hint: false });
    if (voice) say(one.say);
  };
  const closeTask = () => { if (endLevel(memory.values)) setRound((n) => n + 1); setTask(null); };
  const judge = (picked: string | null) => {
    if (!task || !doing || task.good) return;
    const got = picked === null ? doing.check!(memory) : picked === doing.choices![0] || 'Not yet. Look at the model and think again.', good = got === true;
    if (good) { playRight(); memory.touched = true; if (!done.includes(doing.id)) { memory.values[DONE] = [...done, doing.id]; if (task.good === null) setStars((n) => n + 1); } } else playTryAgain();
    if (voice) say(good ? `${PRAISE[task.i % PRAISE.length]} ${doing.why}` : got as string);
    setTask({ ...task, picked, good, said: good ? `${PRAISE[task.i % PRAISE.length]} ${doing.why}` : got as string });
  };
  const back = (group: Group) => { const list = modelsFor(grade, group); return list.find((one) => one.id === (group === model.group ? model.id : desk.now.last[group])) ?? list[0]; };

  const leaving = useRef(put), closed = useRef(false);
  useEffect(() => { leaving.current = put; });
  useEffect(() => () => { if (closed.current) desk.now = newDesk(); else leaving.current(); }, []);

  const textOf = (one: Session) => JSON.stringify(workOf(one, grade));
  const unsaved = (id: string) => { const one = id === model.id ? session : desk.now.sessions[id]; return !!one && started(one) && one.saved?.text !== textOf(one); };
  const save = (copy = false) => {
    const id = (!copy && saved?.id) || newId(), done = saveExperiment(makeExperiment(id, model, grade, session));
    setMessage(done.ok ? { text: `Saved on this device: ${model.name}. Find it in More.`, good: true } : { text: done.why, good: false });
    if (done.ok) { setSaved({ id, text: textOf(session) }); setKept(listExperiments()); }
  };
  const report = (one: Experiment) => { const done = downloadReport(one); setMessage(done.ok ? { text: 'Look in your downloads for the report. Open it to read or print it.', good: true } : { text: done.why, good: false }); };
  const remove = (id: string) => { const done = deleteExperiment(id); setKept(listExperiments()); if (saved?.id === id) setSaved(null); for (const one of Object.values(desk.now.sessions)) if (one.saved?.id === id) one.saved = null; setMessage(done.ok ? { text: 'Deleted from this device.', good: true } : { text: done.why, good: false }); };
  const reopen = (one: Experiment) => { put(); show(MODELS.find((each) => each.id === one.model)!, sessionFrom(one), one.grade); setRound((n) => n + 1); setMessage({ text: `Opened: ${MODELS.find((each) => each.id === one.model)!.name}. Press Play or Next step to go on.`, good: true }); };
  useEffect(() => { if (!message?.good) return; const timer = window.setTimeout(() => setMessage(null), 6000); return () => window.clearTimeout(timer); }, [message]);

  useEffect(() => {
    const next = wanted && MODELS.find((one) => one.id === wanted);
    if (!next) return;
    useWantedModel.setState({ model: null });
    setFolded(false);
    pick(next, Math.max(next.grades[0], Math.min(next.grades[1], grade)) as Grade);
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const centre = () => setPlace(null);
    window.addEventListener('resize', centre);
    return () => { window.removeEventListener('resize', centre); globalThis.speechSynthesis?.cancel(); };
  }, []);
  // One clock for every model, at about 30 pictures a second so older boards keep up.
  const running = playing && !folded && view === 'model' && !quiz;
  useEffect(() => {
    if (!running) return;
    let frame = 0, before = performance.now(), saved = 0;
    const tick = (now: number) => { saved += Math.min(120, Math.max(0, now - before)) / 1000 * pace; before = now; if (saved >= 0.03 * pace) { const add = saved; saved = 0; setT((old) => old + add); } frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, pace]);
  const step = useCallback(() => { if (stage >= model.stages.length) return; setAsk(null); setPicked(null); setStage(stage + 1); if (voice) say(model.stages[stage]); }, [stage, model, voice]);
  useEffect(() => {
    if (!running || !model.auto || stage >= model.stages.length) return;
    const timer = window.setTimeout(step, stage === 0 ? 400 : (voice && sound ? 7000 : 4500) / pace);
    return () => window.clearTimeout(timer);
  }, [running, model, stage, step, voice, sound, pace]);

  const now = quiz ? quiz.set[Math.min(quiz.at, quiz.set.length - 1)] : ask, finished = !!quiz && quiz.at >= quiz.set.length;
  const question = () => { closeTask(); const list = asksFor(model, grade); setAsk(asked(model, list[asks % list.length], randomSeed())); setAsks(asks + 1); setPicked(null); if (voice) say(list[asks % list.length][0]); };
  const answer = (choice: string) => {
    if (!now || picked === now.answer || (quiz && picked)) return;
    const good = choice === now.answer;
    if (good) { playRight(); if (!quiz && picked === null) setStars((n) => n + 1); if (voice) say(`${PRAISE[asks % PRAISE.length]} ${now.why}`); } else playTryAgain();
    setPicked(choice);
    if (quiz) setQuiz({ ...quiz, results: [...quiz.results, good] });
  };
  const startQuiz = (teams: 1 | 2) => { setView('model'); quiet(); setQuiz({ set: quizSet(grade, 10, randomSeed()), at: 0, results: [], teams }); };
  const onward = () => { if (!quiz) return; if (quiz.at === quiz.set.length - 1) playFinish(); setQuiz({ ...quiz, at: quiz.at + 1 }); setPicked(null); };
  const record = () => { const got = reading.current; if (!got) { setView('results'); return; } setNotes({ ...notes, rows: [...notes.rows, { ...got, settings: { ...memory.said } }].slice(-12) }); setWrote(`Written down: ${got.at}. ${Object.entries(got.values).map(([key, n]) => `${key} ${shown(n)}${got.looks?.[key] ? ` (${got.looks[key].toLowerCase().replaceAll('. ', ', ')})` : ''}`).join(', ')}`); };

  const toggle = () => { setInking(false); setPlaying(!playing); };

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

  const team = quiz ? quiz.at % 2 : 0, score = (side: number) => quiz ? quiz.results.filter((good, i) => good && i % 2 === side).length : 0, right = !!now && picked === now.answer, prop = GROUPS.find((one) => one[0] === model.group)![4], View = model.View;
  const title = doing ? doing.say : now ? now.ask : model.ask, help = task ? task.said || (task.hint && doing ? `Hint: ${doing.hint}` : '') : now ? picked ? right ? `${PRAISE[asks % PRAISE.length]} ${now.why}` : quiz ? `The answer is ${now.answer}. ${now.why}` : 'Not yet. Look at the model and think again.' : '' : wrote || (stage ? model.stages[stage - 1] : '');
  const context = useMemo(() => ({ memory, paused: folded || view !== 'model' }), [memory, folded, view]);
  const topics = useMemo(() => modelsFor(grade, model.group), [grade, model.group]);
  return <div ref={panel} className="ml-lab sl-lab wb-ui" role="dialog" aria-label="Mitu’s Science Lab" data-folded={folded} data-large={large && !folded} style={place && (!large || folded) ? { left: place.left, top: place.top, right: 'auto', bottom: 'auto', transform: 'none' } : undefined} onKeyDown={(event) => event.stopPropagation()}>
    <header className="ml-head" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
      <GripHorizontal size={18} aria-hidden="true" /><b>Mitu’s Science Lab</b>
      {!folded && <select aria-label="Class" value={grade} onChange={(event) => changeGrade(Number(event.target.value) as Grade)}>{GRADES.map((name, i) => <option key={name} value={i}>{name}</option>)}</select>}
      {!folded && !quiz && stars > 0 && <span className="ml-stars" aria-label={`${stars} correct`}>⭐ {stars}</span>}
      <span className="ml-space" />
      {!folded && !quiz && <button type="button" aria-label={saved ? 'Save changes to this experiment' : 'Save experiment'} title={saved ? 'Save changes' : 'Save experiment'} onClick={() => save()}><Save size={20} /></button>}
      {!folded && <button type="button" aria-label={large ? 'Make smaller' : 'Fill the screen'} title={large ? 'Make smaller' : 'Fill the screen'} onClick={() => setLarge(!large)}>{large ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</button>}
      <button type="button" aria-label={folded ? 'Open Science Lab' : 'Fold away'} title={folded ? 'Open' : 'Fold away'} aria-expanded={!folded} onClick={() => setFolded(!folded)}>{folded ? <ChevronsDown size={20} /> : <ChevronsUp size={20} />}</button>
      <button type="button" aria-label="Close Science Lab" title="Close" onClick={() => { closed.current = true; toggleOverlayTool('science-lab'); }}><X size={20} /></button>
    </header>
    <nav className="ml-bar-row" aria-label="Science topics">
      <button type="button" title="Fold away and write on the board" onClick={() => { setFolded(true); setPen('pen'); }}><PenLine size={22} /><span>Pen</span></button>
      {GROUPS.map(([id, name, Icon, about]) => { const list = modelsFor(grade, id); return <button key={id} type="button" title={about} disabled={!list.length} aria-pressed={!quiz && view !== 'more' && !folded && model.group === id} onClick={() => { setFolded(false); if (quiz || model.group !== id) pick(back(id)); else setView('model'); }}><Icon size={22} /><span>{name}</span></button>; })}
      <button type="button" aria-pressed={(view === 'more' || !!quiz) && !folded} onClick={() => { setFolded(false); setKept(listExperiments()); setView(folded || view !== 'more' ? 'more' : 'model'); }}><MoreHorizontal size={22} /><span>More</span></button>
    </nav>
    {/* Folding or looking at the results only hides the model, so the children's work is still there afterwards. */}
    <div className="ml-body" hidden={folded}>
      {message && <p className="sl-message" data-good={message.good} role={message.good ? 'status' : 'alert'}><span>{message.text}</span><button type="button" aria-label="Close this message" onClick={() => setMessage(null)}><X size={18} /></button></p>}
      {view === 'more' ? <div className="ml-more">
        <SavedList kept={kept} unsaved={unsaved} open={reopen} remove={remove} report={report} />
        <section><h3>Class practice</h3><p>Ten mixed questions for {GRADES[grade]}. Nothing is saved.</p><div><button type="button" onClick={() => startQuiz(1)}><Check size={20} />Check the class</button><button type="button" onClick={() => startQuiz(2)}><Trophy size={20} />Two-team game</button></div></section>
        <section><h3>Instrument drawer</h3><div>{INSTRUMENTS.map(([name, id]) => <button key={id} type="button" onClick={() => { const next = MODELS.find((one) => one.id === id)!; pick(next, Math.max(next.grades[0], Math.min(next.grades[1], grade)) as Grade); }}><Gauge size={18} />{name}</button>)}{TOOLS.map(([name, open]) => <button key={name} type="button" onClick={() => { if (open() !== false) { setView('model'); setFolded(true); } }}>{name}</button>)}</div></section>
        <section><h3>Sound</h3><div><button type="button" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}{sound ? 'Sound is on' : 'Sound is off'}</button></div></section>
      </div> : finished && quiz ? <div className="ml-more ml-result">
        <h3>{quiz.teams === 2 ? score(0) === score(1) ? 'It’s a draw!' : `Team ${score(0) > score(1) ? 'A' : 'B'} wins!` : `${quiz.results.filter(Boolean).length} out of ${quiz.set.length}`}</h3>
        {quiz.teams === 2 && <p>Team A: {score(0)} · Team B: {score(1)}</p>}
        <ol>{quiz.set.map((one, i) => <li key={i} data-good={quiz.results[i]}><span aria-label={quiz.results[i] ? 'Right' : 'Not yet'}>{quiz.results[i] ? '✓' : '✗'}</span><span>{one.ask} <b>{one.answer}</b></span>{!quiz.results[i] && <button type="button" onClick={() => pick(one.model)}>Explore {one.model.name.toLowerCase()}</button>}</li>)}</ol>
        <div><button type="button" onClick={() => startQuiz(quiz.teams)}><RefreshCw size={20} />Play again</button><button type="button" onClick={() => pick(model)}>Finish</button></div>
      </div> : <>
        {view === 'results' && <Results name={model.name} notes={notes} change={setNotes} close={() => setView('model')} record={record} canRecord={hasReading} save={() => save()} copy={saved ? () => save(true) : undefined} report={() => report(makeExperiment('now', model, grade, session))} />}
        <div className="sl-main" data-extra={!!ask || !!task || inking} hidden={view !== 'model'}>
          {quiz ? <div className="ml-chips"><b>Question {quiz.at + 1} of {quiz.set.length}</b>{quiz.teams === 2 && <><span data-turn={team === 0}>Team A: {score(0)}</span><span data-turn={team === 1}>Team B: {score(1)}</span></>}<button type="button" onClick={() => pick(model)}>Stop</button></div>
            : <Topics key={`${grade}-${model.group}`} list={topics} tool={model} pick={pick} />}
          <div className="ml-stage">
            <div className="ml-ask">
              <span className="sl-guide" aria-hidden="true"><span className="ml-mitu" style={{ backgroundImage: `url(${mitu})`, backgroundPosition: `${right || task?.good ? 100 : now || task || stage ? 50 : 0}% center` }} /><i>{prop}</i></span>
              <p aria-live="polite">{title}</p>
              <button type="button" aria-label="Read aloud" title="Read aloud" disabled={!sound} onClick={() => say(title)}><Volume2 size={20} /></button>
              {task && <button type="button" aria-label="Close the challenge" title="Close the challenge" onClick={closeTask}><X size={20} /></button>}
              {ask && !quiz && <button type="button" aria-label="Close the question" title="Close the question" onClick={() => { setAsk(null); setPicked(null); }}><X size={20} /></button>}
            </div>
            {quiz && now ? <div className="ml-picture sl-quiz"><b>{now.model.name}</b></div> : <div className="ml-picture"><div className="sl-frame"><ModelGuard key={`${model.id}-${round}`}><MemoryContext.Provider value={context}><BelowContext.Provider value={below}><View t={t} stage={stage} labels={labels} grade={grade} pace={pace} read={read} playing={playing} play={toggle} /></BelowContext.Provider></MemoryContext.Provider></ModelGuard><Ink on={inking} colour={ink} strokes={strokes} change={setStrokes} /></div></div>}
            <div className="ml-side">
              {!quiz && <div className="sl-below" ref={setBelow} />}
              <div className="ml-help" aria-live="polite">{help && <p data-mark={task ? task.good === null ? undefined : task.good ? 'right' : 'wrong' : now && picked ? right ? 'right' : 'wrong' : undefined}>{!task && !now && !wrote && stage > 0 && <b>{stage}</b>}{help}</p>}{!now && !task && notice && <p className="sl-notice">{notice}</p>}</div>
              {now && <div className="ml-answer" role="group" aria-label="Answer">{now.choices.map((choice) => <button key={choice} type="button" className="ml-choice" data-mark={(right || (quiz && picked)) && choice === now.answer ? 'right' : picked === choice ? 'wrong' : undefined} onClick={() => answer(choice)}>{choice}</button>)}</div>}
              {task && doing && <div className="sl-task">
                <p><b>{doing.level}</b><span>{`${tasks.filter((one) => done.includes(one.id)).length} of ${tasks.length} done`}</span></p>
                {doing.choices && <div className="ml-answer" role="group" aria-label="Answer">{task.mixed.map((choice) => <button key={choice} type="button" className="ml-choice" disabled={!!task.good && choice !== task.picked} data-mark={choice === task.picked ? task.good ? 'right' : 'wrong' : undefined} onClick={() => judge(choice)}>{choice}</button>)}</div>}
                <div><span role="group" aria-label="Challenges">{tasks.map((one, i) => <button key={one.id} type="button" className="sl-dot" aria-label={`Challenge ${i + 1}${done.includes(one.id) ? ', done' : ''}`} aria-current={i === task.i || undefined} data-done={done.includes(one.id)} onClick={() => openTask(i)}>{done.includes(one.id) ? '✓' : i + 1}</button>)}</span>
                  {!task.good && <button type="button" aria-pressed={task.hint} onClick={() => { setTask({ ...task, hint: true, good: null, said: '', picked: null }); if (voice) say(doing.hint); }}><Lightbulb size={18} />Hint</button>}
                  {!task.good && doing.check && <button type="button" className="ml-check" onClick={() => judge(null)}><Check size={18} />Check it</button>}
                  {task.good !== null && <button type="button" onClick={() => openTask(task.i)}><RotateCcw size={18} />{task.good ? 'Do it again' : 'Try again'}</button>}
                  {task.good && task.i < tasks.length - 1 && <button type="button" className="ml-check" onClick={() => openTask(task.i + 1)}><StepForward size={18} />Next challenge</button>}</div>
              </div>}
              {inking && <div className="sl-inks" role="group" aria-label="Drawing">{INKS.map((colour, i) => <button key={colour} type="button" aria-label={['Red', 'Black', 'Blue'][i]} aria-pressed={ink === colour} onClick={() => setInk(colour)}><i style={{ background: colour }} /></button>)}<button type="button" onClick={() => setStrokes(strokes.slice(0, -1))}><RotateCcw size={18} />Undo</button><button type="button" onClick={() => setStrokes([])}><Eraser size={18} />Clear</button><button type="button" onClick={() => setInking(false)}><Check size={18} />Done</button></div>}
              <div className="ml-actions" data-many={tasks.length > 0}>{quiz ? <button type="button" className="ml-check" disabled={!picked} onClick={onward}><StepForward size={20} />{quiz.at === quiz.set.length - 1 ? 'See the score' : 'Next question'}</button> : <>
                <button type="button" className={playing ? undefined : 'ml-check'} disabled={!model.moves} onClick={toggle}>{playing ? <Pause size={20} /> : <Play size={20} />}{playing ? 'Pause' : 'Play'}</button>
                <button type="button" disabled={stage >= model.stages.length} onClick={() => { setWrote(''); closeTask(); step(); }}><StepForward size={20} />Next step</button>
                <button type="button" onClick={reset}><RotateCcw size={20} />Reset</button>
                <button type="button" aria-pressed={labels} onClick={() => setLabels(!labels)}><TagIcon size={20} />Labels</button>
                <button type="button" aria-pressed={slow} disabled={!model.moves} onClick={() => setSlow(!slow)}><span aria-hidden="true">🐢</span>Slow</button>
                <button type="button" aria-pressed={voice} disabled={!sound} onClick={() => { setVoice(!voice); if (voice) globalThis.speechSynthesis?.cancel(); else say(stage ? model.stages[stage - 1] : model.ask); }}><Volume2 size={20} />Voice</button>
                <button type="button" aria-pressed={!!ask} onClick={question}><CircleHelp size={20} />{ask ? 'Another' : 'Ask'}</button>
                {tasks.length > 0 && <button type="button" aria-pressed={!!task} onClick={() => { if (task) closeTask(); else { const next = tasks.findIndex((one) => !done.includes(one.id)); openTask(Math.max(0, next)); } }}><Target size={20} />Challenge</button>}
                <button type="button" aria-pressed={inking} onClick={() => { setPlaying(false); setInking(!inking); }}><Pencil size={20} />Draw</button>
                <button type="button" onClick={record}><ClipboardPlus size={20} />Record</button>
                <button type="button" onClick={() => setView('results')}><BarChart3 size={20} />Results{notes.rows.length ? ` (${notes.rows.length})` : ''}</button></>}</div>
            </div>
          </div>
        </div>
      </>}
    </div>
  </div>;
};
