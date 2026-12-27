import { useEffect, useRef, useState } from 'react';
import './family-activities.css';

// The optional recording is checked at build time, avoiding missing-file requests.
declare const __HAS_COW_MOO_RECORDING__: boolean;
const hasMooRecording = __HAS_COW_MOO_RECORDING__;

type Stage = 'kindergarten' | 'primary' | 'older';
type Props = {
  initialStage?: Stage;
  stage?: Stage;
  lockStage?: boolean;
  onComplete?: (result: { stage: Stage; achievement: string }) => void;
  onSuccessSound?: () => void;
  soundEnabled?: boolean;
  onListenStart?: () => void;
  onEnableSound?: () => void;
  narrationPlaying?: boolean;
};
const stages: { id: Stage; label: string }[] = [
  { id: 'kindergarten', label: 'Kindergarten' },
  { id: 'primary', label: 'Primary' },
  { id: 'older', label: 'Older students' },
];
const pieces = [
  { id: 'roof', label: 'Triangle roof', icon: '▲' },
  { id: 'walls', label: 'Square walls', icon: '■' },
  { id: 'sun', label: 'Circle sun', icon: '●' },
] as const;
type Piece = (typeof pieces)[number]['id'];

export default function FamilyActivities({ initialStage = 'kindergarten', stage: controlledStage, lockStage = false, onComplete, onSuccessSound, soundEnabled = false, onListenStart, onEnableSound, narrationPlaying = false }: Props) {
  const [internalStage, setStage] = useState<Stage>(initialStage);
  const stage = controlledStage ?? internalStage;
  const [animalFeedback, setAnimalFeedback] = useState('');
  const [animalDone, setAnimalDone] = useState(false);
  const [selected, setSelected] = useState<Piece | null>(null);
  const [placed, setPlaced] = useState<Piece[]>([]);
  const [shapeFeedback, setShapeFeedback] = useState('');
  const [reasonFeedback, setReasonFeedback] = useState('');
  const [reasonDone, setReasonDone] = useState(false);
  const [triangleTurns, setTriangleTurns] = useState(0);
  const [turnFeedback, setTurnFeedback] = useState('');
  const [turnDone, setTurnDone] = useState(false);
  const primaryCompleted = useRef(false);
  const [scienceFeedback, setScienceFeedback] = useState('');
  const [scienceDone, setScienceDone] = useState(false);
  const clueAudio = useRef<HTMLAudioElement | null>(null);
  const sequence = useRef(0);
  const [hasPlayed, setHasPlayed] = useState(false);
  const mooAudio = useRef<HTMLAudioElement | null>(null);
  const mooContext = useRef<AudioContext | null>(null);
  const animalCompleted = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [chosenAnimal, setChosenAnimal] = useState<string | null>(null);
  const stopMoo = () => {
    sequence.current++;
    const clue = clueAudio.current;
    if (clue) { clue.pause(); clue.currentTime = 0; }
    const audio = mooAudio.current;
    if (audio) { audio.pause(); audio.currentTime = 0; }
    const context = mooContext.current;
    mooContext.current = null;
    if (context && context.state !== 'closed') void context.close();
    setPlaying(false);
  };
  useEffect(() => {
    if (!soundEnabled || stage !== 'kindergarten') stopMoo();
  }, [soundEnabled, stage]);
  useEffect(() => {
    return () => {
      sequence.current++;
      const clue = clueAudio.current;
      if (clue) { clue.pause(); clue.currentTime = 0; }
      const audio = mooAudio.current;
      if (audio) { audio.pause(); audio.currentTime = 0; }
      const context = mooContext.current;
      mooContext.current = null;
      if (context && context.state !== 'closed') void context.close();
    };
  }, []);
  useEffect(() => { if (narrationPlaying) stopMoo(); }, [narrationPlaying]);
  async function playMoo() {
    if (!soundEnabled) onEnableSound?.();
    if (playing) { stopMoo(); return; }
    onListenStart?.();
    setHasPlayed(true);
    setPlaying(true);
    const token = ++sequence.current;
    const clue = clueAudio.current;
    if (!clue) { stopMoo(); return; }
    // Create the synthesized sound while still in the user's gesture.
    if (!hasMooRecording) { try { mooContext.current = new AudioContext(); } catch { /* Text remains available. */ } }
    clue.currentTime = 0;
    clue.onended = () => { if (token === sequence.current) void playAnimalSound(token); };
    try { await clue.play(); } catch { if (token === sequence.current) { stopMoo(); setAnimalFeedback('Audio is unavailable. The sound is “moo”.'); } }
  }
  async function playAnimalSound(token: number) {
    if (token !== sequence.current) return;
    if (hasMooRecording) {
      const audio = mooAudio.current;
      if (!audio) return;
      audio.currentTime = 0;
      setPlaying(true);
      try { await audio.play(); }
      catch { setPlaying(false); setAnimalFeedback('The sound could not be played. The sound is “moo”.'); }
      return;
    }
    try {
      const context = mooContext.current;
      if (!context) throw new Error('Audio unavailable');
      const now = context.currentTime;
      const voice = context.createOscillator();
      const volume = context.createGain();
      const filter = context.createBiquadFilter();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(145, now);
      voice.frequency.linearRampToValueAtTime(115, now + .45);
      voice.frequency.linearRampToValueAtTime(105, now + 1.1);
      filter.type = 'lowpass'; filter.frequency.setValueAtTime(550, now);
      filter.frequency.linearRampToValueAtTime(300, now + 1.1);
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(.16, now + .12);
      volume.gain.setValueAtTime(.16, now + .7);
      volume.gain.linearRampToValueAtTime(0, now + 1.2);
      voice.connect(filter); filter.connect(volume); volume.connect(context.destination);
      voice.onended = () => { if (mooContext.current === context) stopMoo(); };
      setPlaying(true);
      voice.start(now); voice.stop(now + 1.2);
    } catch { setPlaying(false); setAnimalFeedback('The sound is “moo”.'); }
  }

  function finish(s: Stage, achievement: string) {
    onSuccessSound?.();
    onComplete?.({ stage: s, achievement });
  }
  function chooseAnimal(animal: string) {
    stopMoo();
    setChosenAnimal(animal);
    if (animal === 'cow') {
      setAnimalFeedback('Yes! A cow says moo. ✨');
      if (!animalCompleted.current) {
        animalCompleted.current = true;
        finish('kindergarten', 'Matched a cow to its sound');
      }
      setAnimalDone(true);
    } else setAnimalFeedback(`Good try! A ${animal} does not say moo. Try another animal.`);
  }
  function place(piece: Piece, target: Piece) {
    if (piece !== target) { setShapeFeedback('Try another spot for that shape.'); return; }
    if (placed.includes(piece)) return;
    const next = [...placed, piece];
    setPlaced(next); setSelected(null);
    if (next.length === pieces.length) {
      setShapeFeedback('You made a sunny house! Now look closely at its roof.');
    } else setShapeFeedback(`${pieces.find(p => p.id === piece)?.label} placed!`);
  }
  function explainShape(choice: 'three' | 'four' | 'curved') {
    if (choice === 'three') {
      setReasonFeedback('Yes! The triangle has three straight sides and three corners. ✨');
      setReasonDone(true);
    } else if (choice === 'four') {
      setReasonFeedback('Four straight sides describe the square walls. Count the sides of the roof and try again.');
    } else {
      setReasonFeedback('The circle sun has a curved edge. The roof has straight sides; count them and try again.');
    }
  }
  function explainTurn(correct: boolean) {
    if (correct) {
      setTurnFeedback('Yes! Turning changes its direction, but not its 3 straight sides or 3 corners. ✨');
      setTurnDone(true);
      if (!primaryCompleted.current) {
        primaryCompleted.current = true;
        finish('primary', 'Built a house and explained that a turned triangle still has three sides and three corners');
      }
    } else {
      setTurnFeedback('Try tracing around it. Does turning change the number of straight sides or corners?');
    }
  }
  function answer(correct: boolean) {
    if (correct) {
      setScienceFeedback('Exactly! The shadow changes as the Sun appears to move across the sky. ✨');
      if (!scienceDone) finish('older', 'Explained why a shadow changes');
      setScienceDone(true);
    } else setScienceFeedback('Think about where the sunlight is coming from, then try again.');
  }
  return <section className="family-activities" aria-label={lockStage || controlledStage !== undefined ? "Learning activity" : undefined} aria-labelledby={!lockStage && controlledStage === undefined ? "family-activities-title" : undefined}>
    {!lockStage && controlledStage === undefined && <><div className="family-activities__intro"><span className="family-activities__eyebrow">A little learning together</span><h3 id="family-activities-title">Pick an activity to try</h3><p>Choose a stage, then explore at your own pace.</p></div>
    <div className="family-activities__stages" aria-label="Choose an age group">
      {stages.map(item => <button type="button" key={item.id} aria-pressed={stage === item.id} onClick={() => setStage(item.id)}>{item.label}</button>)}
    </div></>}
    {stage === 'kindergarten' && <div className="family-activities__card">
      <p className="family-activities__step">Listen and match</p>
      <h4>Who says “moo”?</h4>
      <p>Listen, then choose an animal. The sound is written here too: <strong>moo</strong>.</p>
      <audio ref={clueAudio} src="/admissions/audio/animal-clue.mp3" preload="none" />
      {hasMooRecording && <audio ref={mooAudio} src="/admissions/audio/cow-moo.mp3" preload="none" onEnded={() => setPlaying(false)} onError={() => { setPlaying(false); setAnimalFeedback('The sound could not be played. The sound is “moo”.'); }} />}
      <button className="family-activities__listen" type="button" onClick={playMoo} aria-label={playing ? 'Stop the animal clue' : hasPlayed ? 'Replay the animal clue' : 'Listen to the animal clue'}>{soundEnabled ? (playing ? '■ Stop' : hasPlayed ? '▶ Replay clue' : '▶ Listen to clue') : '▶ Turn on sound and listen'}</button>
      <div className="family-activities__choices" aria-label="Choose an animal">{['cow', 'cat', 'duck'].map(animal => <button type="button" key={animal} className={`family-activities__animal family-activities__animal--${animal}${chosenAnimal === animal ? ' is-selected' : ''}${animalDone && animal === 'cow' ? ' is-correct' : ''}`} aria-pressed={chosenAnimal === animal} onClick={() => chooseAnimal(animal)}><span className="family-activities__animal-art" aria-hidden="true" /><strong>{animal}</strong><span className="family-activities__animal-hint">{animalDone && animal === 'cow' ? '✓ Matched!' : chosenAnimal === animal ? 'Try again' : ''}</span></button>)}</div>
      <p className="family-activities__feedback" role="status" aria-live="polite">{animalFeedback}</p>
    </div>}
    {stage === 'primary' && <div className="family-activities__card">
      <p className="family-activities__step">Look · build · explain</p><h4>Build a sunny house</h4><p>Look at the shapes: a triangle has 3 straight sides, a square has 4, and a circle has a curved edge.</p><p>Drag each shape to its matching spot, or select a shape and then select its spot.</p>
      <div className="family-activities__builder"><div className="family-activities__pieces" aria-label="Shapes">{pieces.map(piece => <button type="button" key={piece.id} draggable={!placed.includes(piece.id)} disabled={placed.includes(piece.id)} aria-pressed={selected === piece.id} onClick={() => { setSelected(piece.id); setShapeFeedback(`${piece.label} selected. Choose its matching spot.`); }} onDragStart={event => { event.dataTransfer.setData('text/plain', piece.id); setSelected(piece.id); }}><span aria-hidden="true">{piece.icon}</span>{piece.label}</button>)}</div>
      <div className="family-activities__picture" aria-label="House picture">{pieces.map(piece => <button type="button" key={piece.id} className={`family-activities__spot family-activities__spot--${piece.id}${placed.includes(piece.id) ? ' is-filled' : ''}`} aria-label={`${piece.label} spot${placed.includes(piece.id) ? ', filled' : ', empty'}`} onClick={() => selected ? place(selected, piece.id) : setShapeFeedback('First choose a shape.')} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const value = event.dataTransfer.getData('text/plain'); if (pieces.some(p => p.id === value)) place(value as Piece, piece.id); }}>{placed.includes(piece.id) ? piece.icon : '?'}<span className="family-activities__sr">{piece.label} spot</span></button>)}</div></div>
      <p className="family-activities__feedback" role="status">{shapeFeedback}</p>
      {placed.length === pieces.length && <div className="family-activities__reason"><p className="family-activities__step">Explain your thinking</p><h4>How do you know the roof is a triangle?</h4><p>Look at its sides, then choose an answer.</p><div className="family-activities__answers"><button type="button" onClick={() => explainShape('three')}>It has 3 straight sides.</button><button type="button" onClick={() => explainShape('four')}>It has 4 straight sides.</button><button type="button" onClick={() => explainShape('curved')}>It has a curved edge.</button></div><p className="family-activities__feedback" role="status">{reasonFeedback}</p>{reasonDone && <div className="family-activities__turn"><p className="family-activities__step">Try it another way</p><h4>Is it still a triangle when it turns?</h4><div className="family-activities__turn-demo"><div className="family-activities__triangle" role="img" aria-label={`Triangle turned ${triangleTurns % 4} quarter turns`} style={{ transform: `rotate(${triangleTurns * 90}deg)` }}>▲</div><button type="button" className="family-activities__turn-button" onClick={() => setTriangleTurns(value => value + 1)}>↻ Turn the triangle</button></div><p>Turn it, then look at its sides and corners.</p>{triangleTurns > 0 && <><div className="family-activities__answers"><button type="button" onClick={() => explainTurn(true)}>Yes. It still has 3 straight sides and 3 corners.</button><button type="button" onClick={() => explainTurn(false)}>No. Turning it changes the number of sides.</button></div><p className="family-activities__feedback" role="status">{turnFeedback}</p></>}{turnDone && <p className="family-activities__prompt"><strong>Talk together:</strong> Find a triangular sign or object. If you see it from another direction, how could you check whether it is still a triangle?</p>}</div>}</div>}
    </div>}
    {stage === 'older' && <div className="family-activities__card"><p className="family-activities__step">Think like a scientist</p><h4>Why does a tree’s shadow move during the day?</h4><p>Choose the explanation you think fits best.</p><div className="family-activities__answers"><button type="button" onClick={() => answer(false)}>Clouds push the shadow across the ground.</button><button type="button" onClick={() => answer(true)}>The Sun appears to move across the sky.</button><button type="button" onClick={() => answer(false)}>The ground rotates underneath the tree independently of the Sun.</button></div><p className="family-activities__feedback" role="status">{scienceFeedback}</p></div>}
  </section>;
}
