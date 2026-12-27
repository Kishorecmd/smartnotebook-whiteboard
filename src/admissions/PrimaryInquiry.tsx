import { useRef, useState } from 'react';
import './primary-inquiry.css';

type Subject = 'english' | 'science';
type Result = { stage: 'primary'; kind: Subject; achievement: string };
type Props = { subject: Subject; onComplete?: (result: Result) => void };

export default function PrimaryInquiry({ subject, onComplete }: Props) {
  const completed = useRef({ english: false, science: false });
  const [prediction, setPrediction] = useState('');
  const [evidence, setEvidence] = useState(false);
  const [evidenceFeedback, setEvidenceFeedback] = useState('');
  const [explanation, setExplanation] = useState('');
  const [example, setExample] = useState(false);
  const [englishDone, setEnglishDone] = useState(false);
  const [seedPrediction, setSeedPrediction] = useState('');
  const [initialSeedPrediction, setInitialSeedPrediction] = useState('');
  const [control, setControl] = useState(false);
  const [controlFeedback, setControlFeedback] = useState('');
  const [conclusionFeedback, setConclusionFeedback] = useState('');
  const [scienceDone, setScienceDone] = useState(false);
  const finish = (kind: Subject, achievement: string) => {
    if (!completed.current[kind]) { completed.current[kind] = true; onComplete?.({ stage: 'primary', kind, achievement }); }
  };
  return <section className="primary-inquiry" aria-label={subject === 'english' ? 'English inquiry' : 'Science inquiry'}>
    {subject === 'english' ? <div>
      <p className="primary-inquiry__eyebrow">Read · find evidence · explain</p><h3>A schoolyard surprise</h3>
      <blockquote>At break, Mira saw a small bird hopping near the school garden. It carried a dry leaf in its beak. Then it flew to a nest in the tree.</blockquote>
      <fieldset><legend>What might the bird be doing?</legend><p>Choose an idea. More than one prediction can start a discussion.</p><div className="primary-inquiry__choices">{['Building or repairing its nest', 'Looking for food', 'Playing with a leaf'].map(item => <button type="button" key={item} aria-pressed={prediction === item} onClick={() => setPrediction(item)}>{item}</button>)}</div></fieldset>
      {prediction && <fieldset><legend>Which detail helps you think about your idea?</legend><p>Find a clue that connects the leaf with the nest.</p><div className="primary-inquiry__choices"><button type="button" disabled={evidence} onClick={() => { setEvidence(true); setEvidenceFeedback(prediction === 'Building or repairing its nest' ? 'That detail supports your idea: the bird carried a leaf to the nest.' : 'That detail connects the leaf and the nest. Does it make you want to revise your idea? We cannot know for certain from this short scene.'); }}>It carried a leaf, then flew to a nest.</button><button type="button" disabled={evidence} onClick={() => setEvidenceFeedback('That tells us where Mira was. Look for what the bird did with the leaf.')}>Mira was near the school garden.</button></div><p role="status" className="primary-inquiry__feedback">{evidenceFeedback}</p></fieldset>}
      {evidence && <div className="primary-inquiry__step"><h4>Explain your thinking</h4><p>Tell someone, or write: “I think … because the story says …” You can change your first idea after looking at the clue.</p><label htmlFor="primary-english-explanation">Write your idea (optional)</label><textarea id="primary-english-explanation" value={explanation} onChange={event => setExplanation(event.target.value)} rows={2} placeholder="I think … because …"/><button type="button" className="primary-inquiry__text-button" onClick={() => setExample(value => !value)} aria-expanded={example}>{example ? 'Hide example' : 'Show an example'}</button>{example && <p className="primary-inquiry__example">I think the bird might be building its nest because it carried a leaf to the nest.</p>}<button type="button" className="primary-inquiry__action" onClick={() => { setEnglishDone(true); finish('english', 'Selected a story clue and reflected on an explanation'); }}>Finish my explanation</button>{englishDone && <p className="primary-inquiry__reflection" role="status">What other clue would help you feel more certain? Stories leave room for questions.</p>}</div>}
    </div> : <div>
      <p className="primary-inquiry__eyebrow">Predict · compare · explain</p><h3>What might a seedling need?</h3><p>Two similar seedlings are grown for seven days. One gets sunlight; the other is kept in a shaded place. What do you think might happen to their leaves?</p>
      <fieldset><legend>Make a prediction</legend><p>There is no wrong prediction. You can revisit it later.</p><div className="primary-inquiry__choices">{['The sunny seedling may grow more leaves', 'They may grow the same number', 'The shaded seedling may grow more leaves'].map(item => <button type="button" key={item} aria-pressed={seedPrediction === item} onClick={() => { setSeedPrediction(item); if (!initialSeedPrediction) setInitialSeedPrediction(item); }}>{item}</button>)}</div></fieldset>
      {seedPrediction && <fieldset><legend>How can we make the comparison fair?</legend><div className="primary-inquiry__choices"><button type="button" disabled={control} onClick={() => { setControl(true); setControlFeedback('Yes. Keep the water, soil and starting conditions the same, and change the light.'); }}>Use similar seedlings, soil and water; change only the light.</button><button type="button" disabled={control} onClick={() => setControlFeedback('If water changes too, it is harder to tell what made the difference. Try again.')}>Give the sunny seedling more water as well.</button></div><p role="status" className="primary-inquiry__feedback">{controlFeedback}</p></fieldset>}
      {control && <div className="primary-inquiry__step"><h4>Compare these example results</h4><p>These are hypothetical counts for the activity, not results from an actual experiment.</p><table><caption>Number of leaves</caption><thead><tr><th scope="col">Seedling</th><th scope="col">Day 1</th><th scope="col">Day 7</th></tr></thead><tbody><tr><th scope="row">Sunlight</th><td>2</td><td>4</td></tr><tr><th scope="row">Shade</th><td>2</td><td>2</td></tr></tbody></table><fieldset><legend>What do these results show?</legend><div className="primary-inquiry__choices"><button type="button" disabled={scienceDone} onClick={() => { setConclusionFeedback('Yes. In this example the sunny seedling had 4 leaves on Day 7, and the shaded one had 2.'); setScienceDone(true); finish('science', 'Chose a fair comparison and interpreted example seedling leaf counts'); }}>In this example, the sunny seedling had more leaves on Day 7.</button><button type="button" disabled={scienceDone} onClick={() => setConclusionFeedback('Look again at the Day 7 column: compare 4 leaves with 2 leaves.')}>Both seedlings had the same number of leaves on Day 7.</button><button type="button" disabled={scienceDone} onClick={() => setConclusionFeedback('These example results describe just this comparison. More observations would help us learn more.')}>Every plant always grows exactly four leaves in sunlight.</button></div><p role="status" className="primary-inquiry__feedback">{conclusionFeedback}</p></fieldset>{scienceDone && <p className="primary-inquiry__reflection"><strong>Your first prediction:</strong> {initialSeedPrediction}. {initialSeedPrediction === 'The sunny seedling may grow more leaves' ? 'These example counts support that prediction: the sunny seedling had 4 leaves and the shaded one had 2 on Day 7.' : 'These example counts suggest a different result: the sunny seedling had 4 leaves and the shaded one had 2 on Day 7.'} Would you keep or change your prediction? What would you observe next?</p>}</div>}
    </div>}
  </section>;
}
