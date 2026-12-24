import React, { useEffect, useRef, useState } from 'react';
import { say } from '../../games/feedback';
import { BOX_COLOURS } from './DragDrop';
import { fitText, flashSlots, shuffle, SIZE, type FlashCard, type FlashData } from './model';
import { phonicsSound, splitWord } from './phonics';
import { playClip, stopClip } from './sound';

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
/** Enter and Space work like a tap. */
const press = (action: () => void) => ({
  onClick: (event: React.MouseEvent) => { event.stopPropagation(); action(); },
  onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); action(); } },
});

interface FaceProps { card: FlashCard; parts: string[]; w: number; h: number; colour: string; lit: number; onSound: (part: number) => void; onAll: () => void; onWord: () => void }

/** Front: only sounds to hear. A dot is one letter, a bar is letters that make one sound together. */
const Front: React.FC<FaceProps> = ({ parts, w, h, colour, lit, onSound, onAll }) => {
  const r = Math.min(w * 0.27, h * 0.23), weights = parts.map((part) => (part.length > 1 ? 1.5 : 1)), all = weights.reduce((sum, weight) => sum + weight, 0);
  // A bar needs more room than a dot, so the row is shared out by weight and never reaches the card's edge.
  const step = Math.min((w - 28) / all, h * 0.27), size = Math.min(step * 0.33, h * 0.062);
  const middle = (i: number) => w / 2 + (weights.slice(0, i).reduce((sum, weight) => sum + weight, 0) + weights[i] / 2 - all / 2) * step;
  return <>
    <rect width={w} height={h} rx="26" fill={colour} />
    <g className="act-button" role="button" tabIndex={0} aria-label="Hear all the sounds" transform={`translate(${w / 2} ${h * 0.36})`} {...press(onAll)}>
      <circle r={r} fill="#fff" />
      <g transform={`scale(${r / 19})`} fill="none" stroke={colour} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round"><path d="M-10-4h5l6-5V9l-6-5h-5zM5-5a7 7 0 0 1 0 10M8.5-8.5a12 12 0 0 1 0 17" /></g>
    </g>
    {parts.map((part, i) => <g key={i} className="act-button" role="button" tabIndex={0} aria-label={`Sound ${i + 1} of ${parts.length}`} data-part={i} data-lit={lit === i || undefined}
      transform={`translate(${middle(i)} ${h * 0.79})`} {...press(() => onSound(i))}>
      <rect x={(-step * weights[i]) / 2} y={-h * 0.14} width={step * weights[i]} height={h * 0.28} fill="transparent" />
      <rect className="act-dot" x={part.length > 1 ? -size * 1.5 : -size} y={-size} width={size * (part.length > 1 ? 3 : 2)} height={size * 2} rx={size} fill={lit === i ? '#17324D' : '#fff'} style={{ transform: lit === i ? 'scale(1.35)' : undefined }} />
    </g>)}
  </>;
};

/** Back: the picture and the word. Each part of the word can still be tapped to hear it. */
const Back: React.FC<FaceProps> = ({ card, parts, w, h, colour, lit, onSound, onWord }) => {
  const word = parts.join(''), size = card.image ? fitText(word, w - 40, h * 0.24) : fitText(word, w - 40, h * 0.36), y = card.image ? h * 0.78 : h * 0.5;
  // The letters are placed by measured width, so wide and narrow letters both sit naturally.
  const letters = useRef<(SVGTextElement | null)[]>([]), [widths, setWidths] = useState<number[]>([]);
  useEffect(() => { setWidths(parts.map((_, i) => letters.current[i]?.getComputedTextLength() ?? 0)); }, [parts, size]);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let x = (w - total) / 2;
  return <>
    <rect x="3" y="3" width={w - 6} height={h - 6} rx="24" fill="#fff" stroke={colour} strokeWidth="6" />
    {card.image && <image className="act-button" href={card.image} x={w * 0.08} y={h * 0.05} width={w * 0.84} height={h * 0.57} preserveAspectRatio="xMidYMid meet" role="button" tabIndex={0} aria-label={`Hear the word ${word}`} {...press(onWord)} />}
    {parts.map((part, i) => {
      const width = widths[i] ?? 0, left = x;
      x += width;
      return <g key={i} className="act-button" role="button" tabIndex={0} aria-label={`Hear ${part}`} data-part={i} data-lit={lit === i || undefined} opacity={widths.length ? 1 : 0} {...press(() => onSound(i))}>
        <rect x={left} y={y - size * 0.62} width={width} height={size * 1.4} fill={lit === i ? '#FFE9A8' : 'transparent'} rx="8" />
        <text ref={(el) => { letters.current[i] = el; }} x={left} y={y} dominantBaseline="central" fontSize={size} fontWeight="700" fill="#17324D">{part}</text>
        <rect x={left + (part.length > 1 ? width * 0.12 : width / 2 - size * 0.055)} y={y + size * 0.62} width={part.length > 1 ? width * 0.76 : size * 0.11} height={size * 0.11} rx={size * 0.055} fill={colour} />
      </g>;
    })}
  </>;
};

/** Hear the sounds, say the word, then turn the card over to check. */
export const FlashCards: React.FC<{ data: FlashData }> = ({ data }) => {
  const [cards, setCards] = useState(data.cards), [single, setSingle] = useState(data.view === 'one'), [index, setIndex] = useState(0);
  const [open, setOpen] = useState<string[]>([]), [lit, setLit] = useState<{ id: string; part: number } | null>(null);
  // Every new sound cancels the one before it, so fast tapping never leaves two running.
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; stopClip(); }, []);
  const quiet = () => { turn.current++; stopClip(); globalThis.speechSynthesis?.cancel(); setLit(null); return turn.current; };

  const sounds = async (card: FlashCard, from: number, to: number) => {
    const mine = quiet(), parts = splitWord(card.word);
    for (let part = from; part <= to; part++) {
      setLit({ id: card.id, part });
      // The light stays on long enough to be seen, even for a quick "t" or a sound with no recording.
      await Promise.all([playClip(phonicsSound(parts[part]), false), wait(480)]);
      if (turn.current !== mine) return;
      if (part < to) { setLit(null); await wait(220); if (turn.current !== mine) return; }
    }
    setLit(null);
  };
  const word = (card: FlashCard) => { quiet(); if (card.sound) void playClip(card.sound); else say(splitWord(card.word).join('')); };
  // Updates build on the latest state: two children may turn two cards at the same moment.
  const flip = (card: FlashCard) => {
    if (open.includes(card.id)) { quiet(); setOpen((now) => now.filter((id) => id !== card.id)); }
    else { setOpen((now) => [...now, card.id]); word(card); }
  };
  const move = (step: number) => { quiet(); setOpen([]); setIndex((index + step + cards.length) % cards.length); };
  const restart = () => { quiet(); setOpen([]); setIndex(0); setCards(shuffle(cards)); };
  const change = (next: boolean) => { quiet(); setSingle(next); };

  const slots = flashSlots(single ? 1 : cards.length), shown = single ? cards.slice(index, index + 1) : cards;
  const pill = (x: number, width: number, label: string, on: boolean, action: () => void, pressed?: boolean) => <g className="act-button" role="button" tabIndex={0} aria-label={label} aria-pressed={pressed} transform={`translate(${x} 18)`} {...press(action)}>
    <rect width={width} height="48" rx="24" fill={on ? '#17324D' : '#fff'} stroke="#17324D" strokeWidth="2" /><text x={width / 2} y="25" dominantBaseline="central" textAnchor="middle" fontSize="20" fontWeight="700" fill={on ? '#fff' : '#17324D'}>{label}</text></g>;
  return <svg className="act-svg" viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} aria-label={data.title || 'Flash cards'}>
    <rect width={SIZE.width} height={SIZE.height} rx="34" fill="#F3F9FD" stroke="#CFE3F0" strokeWidth="3" />
    {data.title && <text x="34" y="52" fontSize={fitText(data.title, 700, 32)} fontWeight="700" fill="#17324D">{data.title}</text>}
    {cards.length > 1 && <>{pill(762, 124, 'All cards', !single, () => change(false), !single)}{pill(894, 124, 'One card', single, () => change(true), single)}{pill(1052, 118, 'Mix', false, restart)}</>}
    {shown.map((card, i) => {
      const at = slots[i], up = open.includes(card.id), parts = splitWord(card.word), colour = BOX_COLOURS[data.cards.indexOf(card) % BOX_COLOURS.length][1];
      const face = { card, parts, w: at.w, h: at.h, colour, lit: lit?.id === card.id ? lit.part : -1, onSound: (part: number) => void sounds(card, part, part), onAll: () => void sounds(card, 0, parts.length - 1), onWord: () => word(card) };
      return <g key={card.id} transform={`translate(${at.x} ${at.y})`} role="group" aria-label={up ? `Card: ${parts.join('')}` : 'Card, sounds only'} data-flash={card.id} data-open={up || undefined} style={{ cursor: 'pointer' }} onClick={() => flip(card)}>
        <rect y="7" width={at.w} height={at.h} rx="26" fill="#17324D" opacity=".14" />
        <g key={String(up)} className="act-turn">{up ? <Back {...face} /> : <Front {...face} />}</g>
        <g className="act-button" role="button" tabIndex={0} aria-label={up ? 'Turn back' : 'Turn over'} transform={`translate(${at.w - 34} 34)`} {...press(() => flip(card))}>
          <circle r="24" fill={up ? colour : '#fff'} /><path d="M-9 3A9.5 9.5 0 1 0-6-7M-7-13v7h7" fill="none" stroke={up ? '#fff' : colour} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>;
    })}
    {single && cards.length > 1 && <>
      {[-1, 1].map((step) => <g key={step} className="act-button" role="button" tabIndex={0} aria-label={step < 0 ? 'Card before' : 'Next card'} transform={`translate(${step < 0 ? 150 : SIZE.width - 150} 330)`} {...press(() => move(step))}>
        <circle r="46" fill="#1687BE" /><path d={step < 0 ? 'M9-17-9 0 9 17' : 'M-9-17 9 0-9 17'} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /></g>)}
      <text x={SIZE.width - 150} y="420" textAnchor="middle" fontSize="24" fontWeight="700" fill="#5A7186">{index + 1} / {cards.length}</text>
    </>}
  </svg>;
};
