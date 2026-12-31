import { CORAL, GOLD, GREEN, INK, LINE, Sheet, SheetButton, Words } from '../maths-lab/kit';
import { along, growDay, healthWord, leafWord, plantLooks, plantNote, SEED, stemWord, type Light, type Plant, type Water } from './logic';
import { Labeller, LEAF, Pick, SKY, Slide, SOIL, Sun, Tag, useBeat, useReading, WATER, type Model } from './kit';
import { useKept, useSettings, useSteps } from './memory';

/** A bean plant drawn from its measurements: 9 units for each cm. */
const leafColour = (plant: Plant) => plant.health < 25 ? '#a58b52' : plant.green < 45 ? '#d8dc8c' : plant.green < 90 ? '#8cc07a' : LEAF;
export const Bean = ({ plant }: { plant: Plant }) => {
  const { height, health, sprouted, day } = plant, pale = plant.green < 45, top = -height * 9, green = leafColour(plant), droop = health < 45 ? 14 : 0, leaves = Math.min(7, Math.floor(height / 3.6));
  if (sprouted === null) return <ellipse cx={0} cy={26} rx={13} ry={9} fill="#c9a06a" stroke={INK} strokeWidth={2} />;
  return <g><path d={`M0 20 C-22 36 -26 44 -34 52 M0 20 V56 M0 20 C20 36 24 44 34 50`} stroke="#e9dcc3" strokeWidth={4} fill="none" strokeLinecap="round" /><path d={`M0 22 C8 ${top * 0.3} -8 ${top * 0.7} ${droop} ${top}`} stroke={green} strokeWidth={3 + plant.stem / 20} fill="none" strokeLinecap="round" />
    {Array.from({ length: leaves }, (_, i) => { const y = top * (i + 1) / (leaves + 0.6), way = i % 2 ? 1 : -1; return <ellipse key={i} cx={way * 24} cy={y + droop} rx={pale ? 15 : 24} ry={pale ? 6 : 10} fill={green} stroke={INK} strokeWidth={1.5} transform={`rotate(${way * (droop ? 32 : -22)} ${way * 6} ${y})`} />; })}
    <g transform={`translate(${droop} ${top})`}><ellipse cx={-11} cy={-4} rx={13} ry={7} fill={green} transform="rotate(24)" /><ellipse cx={11} cy={-4} rx={13} ry={7} fill={green} transform="rotate(-24)" /></g>
    {height >= 20 && health > 50 && day < 30 && [0.55, 0.78].map((f, i) => <g key={f} transform={`translate(${i ? 30 : -30} ${top * f})`}>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={0} cy={-8} rx={5} ry={8} fill="#f7f0ff" stroke="#a78bc0" transform={`rotate(${a})`} />)}<circle r={4} fill={GOLD} /></g>)}
    {height >= 24 && health > 50 && day >= 30 && [0.45, 0.62, 0.8].map((f, i) => <path key={f} d={`M${i % 2 ? 6 : -6} ${top * f} q${i % 2 ? 28 : -28} 8 ${i % 2 ? 24 : -24} 52`} stroke="#6cb35c" strokeWidth={11} fill="none" strokeLinecap="round" />)}
  </g>;
};
const WATERS: [Water, string][] = [[0, 'No water'], [1, 'Water'], [2, 'Too much']], LIGHTS: [Light, string][] = [[0, 'Dark'], [1, 'Shade'], [2, 'Sun']];

const grow: Model = {
  id: 'grow', name: 'Grow a plant', group: 'plants', grades: [2, 7], moves: true,
  ask: 'What will happen if one plant has sunlight and the other is kept in the dark?',
  stages: ['Germination: the seed takes in water and swells. A root grows down first.', 'Seedling: the shoot pushes up to find light. In the dark it stretches and stays pale and thin.', 'Young plant: in light, green leaves make food. In the dark, a plant uses up its stored food and gets weak.', 'Flower: a healthy plant with light and water makes flowers.', 'Fruit: the flowers turn into bean pods with new seeds inside.'],
  quiz: [['What does a seed need to start growing?', 'Water', ['Sunlight', 'Music', 'Leaves'], 'A seed needs water, air and warmth. It can start growing in the dark soil.'], ['Which part grows out of the seed first?', 'Root', ['Flower', 'Fruit', 'Leaf'], 'The root grows first. It holds the plant and takes in water.'], ['Why does a plant kept in the dark turn pale and weak?', 'It cannot make food', ['It is asleep', 'It is too clean', 'It is too warm'], 'Leaves need light to make food.', 4], ['After 7 days the plant in the dark is taller. Is it healthier?', 'No, it is pale and weak', ['Yes, taller is healthier', 'Yes, its leaves are greener'], 'It stretched to look for light. Look at the leaves and stem, not only the height.', 3], ['To test if light matters, what should we change?', 'Only the light', ['Light and water', 'Everything', 'Nothing'], 'In a fair test we change one thing and keep the rest the same.', 5]],
  View: ({ t, stage, labels, read }) => {
    const [set, setSet] = useKept<{ water: Water; light: Light }[]>('set', [{ water: 1, light: 2 }, { water: 1, light: 0 }]), [pots, setPots] = useKept<Plant[]>('pots', [SEED, SEED]);
    const on = (days: number) => setPots((all) => all.map((one, i) => { let next = one; for (let k = 0; k < days; k++) next = growDay(next, set[i].water, set[i].light); return next; })), day = pots[0].day;
    useBeat(t, 1, () => { if (day < 40) on(1); });
    useSteps(stage, (k) => { const to = [3, 6, 14, 22, 32][k - 1]; setPots(set.map((one) => { let next = SEED; while (next.day < to) next = growDay(next, one.water, one.light); return next; })); });
    useSettings(Object.fromEntries(set.map((one, i) => [`Plant ${i ? 'B' : 'A'}`, `${WATERS[one.water][1]}, ${LIGHTS[one.light][1].toLowerCase()}`])));
    useReading(read, `Day ${day}`, { 'Plant A': pots[0].height, 'Plant B': pots[1].height }, 'cm', { looks: { 'Plant A': plantLooks(pots[0]), 'Plant B': plantLooks(pots[1]) }, note: plantNote(pots, set.map((one) => one.light)) });
    return <Sheet label={`Day ${day}. ${pots.map((one, i) => `Plant ${i ? 'B' : 'A'} is ${one.height} cm. ${plantLooks(one)}.`).join(' ')}`}>
      {pots.map((plant, i) => { const x = i * 500, { light, water } = set[i]; return <g key={i} transform={`translate(${x} 0)`}>
        <rect x={12} y={8} width={476} height={398} rx={22} fill={['#5d6573', '#c3d3da', SKY][light]} />{light > 0 && <g opacity={light === 1 ? 0.45 : 1}><Sun x={306} y={46} r={20} /></g>}
        <path d="M192 340 H308 L296 402 H204 Z" fill="#d5dde0" opacity={0.65} stroke={INK} strokeWidth={3} /><path d="M196 350 H304 L294 400 H206 Z" fill={SOIL} opacity={0.75} />{water === 2 && <path d="M196 348 H304 L302 356 H198 Z" fill={WATER} />}
        <g transform="translate(250 340)"><Bean plant={plant} /></g>
        <g>{Array.from({ length: 7 }, (_, k) => <g key={k}><path d={`M352 ${340 - k * 45} h18`} stroke={light ? INK : '#fff'} strokeWidth={3} /><Words x={378} y={340 - k * 45} at="start" size={20} colour={light ? INK : '#fff'}>{k * 5}</Words></g>)}<path d="M352 340 V70" stroke={light ? INK : '#fff'} strokeWidth={3} /><Words x={378} y={44} at="start" size={18} colour={light ? INK : '#fff'}>cm</Words></g>
        <rect x={22} y={18} width={172} height={plant.sprouted === null ? 74 : 184} rx={14} fill="#fff" /><Words x={108} y={39} size={22}>{`Plant ${i ? 'B' : 'A'}`}</Words><Words x={108} y={69} size={25} colour={GREEN}>{`${plant.height} cm`}</Words>
        {plant.sprouted !== null && <>
          <path d="M32 90 H184" stroke={LINE} strokeWidth={2} /><ellipse cx={46} cy={110} rx={14} ry={8} fill={leafColour(plant)} stroke={INK} strokeWidth={1.5} transform="rotate(-20 46 110)" />{labels && <Words x={68} y={111} at="start" size={18}>{leafWord(plant)}</Words>}
          <path d="M46 130 V158" stroke={leafColour(plant)} strokeWidth={3 + plant.stem / 12} strokeLinecap="round" />{labels && <Words x={68} y={145} at="start" size={18}>{stemWord(plant)}</Words>}
          <path d="M46 191 C22 174 34 160 46 171 C58 160 70 174 46 191Z" fill={{ Healthy: GREEN, 'A little weak': GOLD, Weak: CORAL, Dead: CORAL }[healthWord(plant)]} />{labels && <Words x={68} y={179} at="start" size={18}>{healthWord(plant)}</Words>}</>}
        <Pick x={250} y={434} w={112} name={`Plant ${i ? 'B' : 'A'}`} options={WATERS} value={water} onPick={(to) => setSet(set.map((one, k) => k === i ? { ...one, water: to } : one))} /><Pick x={250} y={490} w={112} name={`Plant ${i ? 'B' : 'A'}`} options={LIGHTS} value={light} onPick={(to) => setSet(set.map((one, k) => k === i ? { ...one, light: to } : one))} /></g>; })}
      <rect x={436} y={214} width={128} height={104} rx={16} fill="#fff" stroke={LINE} strokeWidth={3} /><Words x={500} y={240} size={26}>{`Day ${day}`}</Words><SheetButton x={500} y={286} w={112} on onTap={() => { if (day < 40) on(1); }}>Next day</SheetButton>
    </Sheet>;
  },
};

const PARTS = [{ name: 'Flower', x: 800, y: 70, at: [560, 95] as [number, number], say: 'The flower makes seeds.' }, { name: 'Fruit', x: 340, y: 170, at: [462, 205] as [number, number], say: 'The fruit holds the seeds and protects them.' }, { name: 'Leaf', x: 800, y: 235, at: [620, 262] as [number, number], say: 'Leaves make food using sunlight.' }, { name: 'Stem', x: 340, y: 320, at: [518, 325] as [number, number], say: 'The stem holds the plant up and carries water.' }, { name: 'Roots', x: 800, y: 440, at: [560, 450] as [number, number], say: 'Roots hold the plant in the soil and take in water.' }];
const parts: Model = {
  id: 'parts', puzzle: true, name: 'Parts of a plant', group: 'plants', grades: [1, 5], ask: 'What does each part of a plant do?', stages: PARTS.map((one) => one.say),
  quiz: [['Which part takes in water from the soil?', 'Roots', ['Flower', 'Leaf', 'Fruit'], 'Roots take in water and hold the plant.'], ['Which part makes food for the plant?', 'Leaf', ['Roots', 'Fruit', 'Flower'], 'Leaves use sunlight to make food.', 3], ['Where are the seeds?', 'In the fruit', ['In the roots', 'In the leaf', 'In the stem'], 'Cut a fruit open and you can find its seeds.'], ['Which part carries water up to the leaves?', 'Stem', ['Flower', 'Fruit', 'Petal'], 'Water moves up through the stem.', 3]],
  View: ({ stage, labels }) => <Labeller stage={stage} labels={labels} spots={PARTS} seed={5}>
    <rect x={230} y={8} width={760} height={390} rx={20} fill={SKY} /><rect x={230} y={386} width={760} height={126} rx={16} fill={SOIL} />
    <path d="M520 390 C512 440 470 440 452 486 M520 390 C522 440 524 460 518 496 M520 390 C530 430 580 440 596 484" stroke="#ead9b8" strokeWidth={9} fill="none" strokeLinecap="round" />
    <path d="M520 392 C512 300 530 200 535 120" stroke={LEAF} strokeWidth={15} fill="none" strokeLinecap="round" />
    <path d="M524 290 C570 220 660 230 676 268 C630 300 570 304 524 290Z M518 350 C480 300 410 310 392 344 C430 372 490 372 518 350Z" fill={LEAF} stroke={INK} strokeWidth={3} /><path d="M524 290 Q600 262 676 268 M518 350 Q460 334 392 344" stroke="#2f7040" strokeWidth={3} fill="none" />
    <path d="M526 232 Q490 180 462 182" stroke={LEAF} strokeWidth={7} fill="none" /><circle cx={460} cy={206} r={26} fill="#d9472f" stroke={INK} strokeWidth={3} />
    <g transform="translate(535 95)">{Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx={0} cy={-36} rx={15} ry={28} fill="#f08ab0" stroke={INK} strokeWidth={2} transform={`rotate(${i * 45})`} />)}<circle r={18} fill={GOLD} stroke={INK} strokeWidth={2} /></g>
  </Labeller>,
};

const photosynthesis: Model = {
  id: 'photosynthesis', name: 'How leaves make food', group: 'plants', grades: [5, 7], moves: true, ask: 'Plants do not eat. So how do they get their food?',
  stages: ['Roots take in water. It travels up the stem to the leaves.', 'Carbon dioxide from the air goes in through tiny holes in the leaf.', 'The green part of the leaf, chlorophyll, traps sunlight.', 'With light, the leaf turns water and carbon dioxide into sugar: food for the plant.', 'Oxygen goes out into the air. People and animals breathe it.'],
  quiz: [['What does a leaf need to make food?', 'Light, water and carbon dioxide', ['Soil and stones', 'Oxygen and sugar', 'Only water'], 'This is called photosynthesis.'], ['Which gas do leaves give out when they make food?', 'Oxygen', ['Carbon dioxide', 'Steam', 'Smoke'], 'We breathe in the oxygen.'], ['What gives leaves their green colour?', 'Chlorophyll', ['Sugar', 'Soil', 'Oxygen'], 'Chlorophyll traps light.'], ['What happens to this work at night?', 'It stops', ['It gets faster', 'It stays the same', 'It makes light'], 'Without light, a leaf cannot make food.']],
  View: ({ t, stage, labels, read }) => {
    const [light, setLight] = useKept('light', 3), rate = light * 4, flow = (n: number, speed: number, k: number) => (t * speed + k / n) % 1, all = stage === 0;
    useSettings({ Sunlight: ['Dark', 'Dim light', 'Cloudy', 'Sunny', 'Bright sun'][light] });
    useReading(read, ['Dark', 'Dim light', 'Cloudy', 'Sunny', 'Bright sun'][light], { 'Oxygen bubbles': rate }, 'bubbles a minute');
    const stream = (key: string, path: [number, number][], text: string, fill: string, n: number, speed: number) => Array.from({ length: n }, (_, k) => { const p = along(path, flow(n, speed, k)); return <g key={key + k} transform={`translate(${p.x} ${p.y})`}><circle r={18} fill={fill} stroke={INK} strokeWidth={2} /><Words x={0} y={1} size={14}>{text}</Words></g>; });
    return <Sheet label="A leaf making food">
      <rect x={8} y={8} width={984} height={404} rx={20} fill={['#4a5568', '#8fa3b5', '#b9cfdc', SKY, '#e3f2fb'][light]} /><rect x={8} y={404} width={984} height={48} fill={SOIL} />
      {light > 0 && <g opacity={0.25 + light * 0.19}><Sun x={150} y={86} r={44} />{(all || stage >= 3) && [0, 1, 2].map((i) => <path key={i} d={`M${205 + i * 14} ${120 - i * 24} L${400 + i * 40} ${205 - i * 14}`} stroke="#f7c640" strokeWidth={7} strokeDasharray="22 16" strokeDashoffset={-t * 50} strokeLinecap="round" />)}</g>}
      <path d="M470 430 C464 360 474 320 500 290" stroke={LEAF} strokeWidth={24} fill="none" /><path d="M470 420 C450 436 430 436 414 448 M470 420 C484 436 510 436 526 448" stroke="#ead9b8" strokeWidth={8} fill="none" />
      <path d="M480 300 C500 150 720 110 850 190 C790 330 610 360 480 300Z" fill={light ? '#58ab5d' : '#44734a'} stroke={INK} strokeWidth={4} /><path d="M480 300 Q650 220 850 190 M570 262 Q590 210 620 180 M660 232 Q690 190 730 160 M600 252 Q650 290 690 300 M700 218 Q750 240 790 252" stroke="#2f7040" strokeWidth={4} fill="none" />
      {(all || stage >= 1) && stream('w', [[470, 430], [470, 350], [500, 290], [640, 235]], 'H₂O', '#a9d6f2', 4, light ? 0.16 : 0.03)}
      {light > 0 && (all || stage >= 2) && stream('c', [[960, 60], [840, 120], [730, 200]], 'CO₂', '#d5dadd', 3, 0.05 + light * 0.05)}
      {light > 0 && (all || stage >= 5) && stream('o', [[700, 270], [820, 330], [965, 350]], 'O₂', '#fbe3a1', 3, 0.05 + light * 0.05)}
      {light > 0 && (all || stage >= 4) && <g transform={`translate(630 225) scale(${1 + Math.sin(t * 3) * 0.05})`}><rect x={-46} y={-24} width={92} height={48} rx={12} fill="#fff" stroke={GOLD} strokeWidth={4} /><Words x={0} y={1} size={24}>Sugar</Words></g>}
      <Tag x={330} y={370} tx={462} ty={380} show={labels}>Water in</Tag><Tag x={870} y={40} tx={905} ty={92} show={labels && light > 0}>Carbon dioxide in</Tag><Tag x={870} y={385} tx={900} ty={345} show={labels && light > 0}>Oxygen out</Tag><Tag x={330} y={245} tx={300} ty={150} show={labels && light > 0}>Sunlight</Tag>
      <Slide x={330} y={484} w={400} min={0} max={4} value={light} onSlide={setLight} label="Sunlight" left="Dark" right="Bright sun" /><Words x={122} y={484} size={19} colour={GREEN}>{`${rate} bubbles a minute`}</Words>
    </Sheet>;
  },
};

const Bloom = ({ fruit }: { fruit: number }) => <g>
  <path d="M0 60 V230" stroke={LEAF} strokeWidth={14} />
  {fruit < 1 && <g opacity={1 - fruit}><path d="M0 60 C-90 40 -140 -40 -110 -100 C-60 -80 -20 0 0 60Z M0 60 C90 40 140 -40 110 -100 C60 -80 20 0 0 60Z" fill="#f08ab0" stroke={INK} strokeWidth={3} /><path d="M-10 40 L-52 -52 M10 40 L52 -52" stroke="#d6e3a0" strokeWidth={6} /><ellipse cx={-54} cy={-60} rx={13} ry={20} fill={GOLD} stroke={INK} strokeWidth={2.5} /><ellipse cx={54} cy={-60} rx={13} ry={20} fill={GOLD} stroke={INK} strokeWidth={2.5} /><path d="M0 40 V-66" stroke="#8fc878" strokeWidth={10} /><ellipse cx={0} cy={-70} rx={17} ry={9} fill="#6fae58" stroke={INK} strokeWidth={2.5} /></g>}
  <ellipse cx={0} cy={48} rx={26 + fruit * 38} ry={32 + fruit * 34} fill={fruit ? '#e0622f' : '#a9d18e'} stroke={INK} strokeWidth={3} />{[-10, 10].map((x) => <ellipse key={x} cx={x * (1 + fruit)} cy={50} rx={6 + fruit * 3} ry={9 + fruit * 4} fill={fruit ? '#6b4526' : '#fff'} stroke={INK} strokeWidth={2} />)}
</g>;
const flower: Model = {
  id: 'flower', name: 'Flowers and seeds', group: 'plants', grades: [6, 7], moves: true, auto: true, ask: 'How does a flower become a fruit with seeds?',
  stages: ['Bright petals and sweet nectar attract a bee.', 'Pollen from the anther sticks to the bee.', 'Pollination: the bee carries pollen to the stigma of another flower.', 'Fertilisation: the pollen joins with an ovule inside the ovary.', 'The petals fall. The ovary grows into a fruit and the ovules become seeds.', 'Dispersal: wind, water and animals carry the seeds to new places.'],
  quiz: [['What is it called when pollen reaches the stigma?', 'Pollination', ['Germination', 'Digestion', 'Evaporation'], 'Bees, other insects, birds and wind can all do this.'], ['Which part makes the pollen?', 'Anther', ['Stigma', 'Ovary', 'Petal'], 'The anther is at the top of the stamen.'], ['What does the ovary become?', 'A fruit', ['A leaf', 'A root', 'A petal'], 'The ovules inside become the seeds.'], ['Why must seeds travel away from the parent plant?', 'To have space, light and water', ['To find the bee', 'To stay warm', 'To become petals'], 'Seeds that fall together must share light and water.']],
  View: ({ t, stage, labels }) => {
    const from = { x: 300, y: 180 }, to = { x: 720, y: 180 }, hover = Math.sin(t * 6) * 6, bee = stage < 1 ? { x: 90, y: 80 } : stage === 1 ? { x: 220, y: 70 } : stage === 2 ? { x: from.x + 54, y: from.y - 92 } : stage < 5 ? { x: to.x, y: to.y - 108 } : { x: 930, y: 60 }, fruit = stage >= 5 ? 1 : 0;
    return <Sheet label="A bee and two flowers"><rect x={8} y={8} width={984} height={410} rx={20} fill={SKY} /><rect x={8} y={404} width={984} height={108} rx={16} fill="#a8cf8c" />
      <g transform={`translate(${from.x} ${from.y})`}><Bloom fruit={0} /></g><g transform={`translate(${to.x} ${to.y})`}><Bloom fruit={fruit} /></g>
      {(stage === 3 || stage === 4) && [0, 1, 2].map((i) => <circle key={i} cx={to.x - 8 + i * 8} cy={stage === 4 ? to.y + 30 + i * 6 : to.y - 80} r={5} fill="#e39a12" className="ml-swing" />)}
      {stage >= 6 && [0, 1, 2, 3].map((i) => <g key={i} transform={`translate(${130 + ((t * 40 + i * 190) % 800)} ${120 + i * 50 + Math.sin(t * 2 + i) * 18})`}><path d="M0 0 V-22 M0 -22 L-13 -36 M0 -22 L0 -40 M0 -22 L13 -36" stroke="#7a6a55" strokeWidth={2.5} /><ellipse rx={5} ry={9} fill="#6b4526" /></g>)}
      <g className="ml-move" style={{ transform: `translate(${bee.x}px, ${bee.y + hover}px)` }}><ellipse cx={-8} cy={-18} rx={10} ry={17} fill="#fff" opacity={0.85} stroke={INK} transform="rotate(-18)" /><ellipse cx={12} cy={-18} rx={10} ry={17} fill="#fff" opacity={0.85} stroke={INK} transform="rotate(18)" /><ellipse rx={27} ry={17} fill={GOLD} stroke={INK} strokeWidth={3} /><path d="M-8 -16 V16 M6 -16 V16" stroke={INK} strokeWidth={6} /><circle cx={24} cy={-3} r={3.5} fill={INK} />{stage >= 2 && stage < 5 && [-14, 0, 14].map((x) => <circle key={x} cx={x} cy={18} r={5} fill="#e39a12" />)}</g>
      <Tag x={90} y={200} tx={205} ty={150} show={labels}>Petal</Tag><Tag x={480} y={60} tx={354} ty={118} show={labels}>Anther</Tag><Tag x={510} y={125} tx={318} ty={110} show={labels}>Stigma</Tag><Tag x={500} y={250} tx={322} ty={232} show={labels}>Ovary</Tag><Tag x={120} y={300} tx={288} ty={234} show={labels}>Ovules</Tag><Tag x={890} y={290} tx={760} ty={245} show={labels && fruit > 0}>Fruit</Tag>
      <Words x={500} y={468} size={22}>{stage ? '' : 'Press Play or Next step.'}</Words></Sheet>;
  },
};
export const PLANTS: Model[] = [grow, parts, photosynthesis, flower];
