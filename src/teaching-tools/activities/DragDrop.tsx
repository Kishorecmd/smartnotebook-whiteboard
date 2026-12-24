import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playFinish, playRight, playTryAgain } from '../../games/feedback';
import { boxAt, boxHeader, boxSlot, fitText, layoutBoard, shuffleCards, SIZE, traySlot, type DragCard, type DragDropData, type Rect } from './model';
import { playClip } from './sound';

export const BOX_COLOURS = [['#FFF3D6', '#E9A820'], ['#DDF1FC', '#2C9BD6'], ['#FDE3E8', '#DD5670'], ['#DFF4E6', '#3C9A62'], ['#ECE5FB', '#7C5CD0'], ['#FDE8DA', '#DB7430']];

const CardFace: React.FC<{ card: DragCard; w: number; h: number; lifted: boolean; chosen: boolean; done: boolean }> = ({ card, w, h, lifted, chosen, done }) => {
  const labelH = card.image ? (card.label ? Math.min(34, h * 0.24) : 0) : h;
  const size = fitText(card.label, w - 16, card.image ? labelH * 0.78 : Math.min(44, h * 0.5));
  return <>
    <rect y={lifted ? 9 : 4} width={w} height={h} rx={Math.min(16, h * 0.14)} fill="#17324D" opacity={lifted ? 0.24 : 0.14} />
    <rect width={w} height={h} rx={Math.min(16, h * 0.14)} fill="#fff" stroke={chosen ? '#1687BE' : done ? '#3C9A62' : '#C9D8E4'} strokeWidth={chosen ? 6 : 3} />
    {card.image && <image href={card.image} x="7" y="7" width={w - 14} height={h - labelH - 12} preserveAspectRatio="xMidYMid meet" />}
    {card.label && <text x={w / 2} y={card.image ? h - labelH / 2 - 1 : h / 2} dominantBaseline="central" textAnchor="middle" fontSize={size} fontWeight="700" fill="#17324D">{card.label}</text>}
    {/* A sound on its own is a listening card: a big speaker and nothing to read. */}
    {card.sound && !card.image && !card.label && <g transform={`translate(${w / 2} ${h / 2}) scale(${h / 34})`}><path d="M-10-4h5l6-5V9l-6-5h-5zM5-5a7 7 0 0 1 0 10M8.5-8.5a12 12 0 0 1 0 17" fill="none" stroke="#1687BE" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" /></g>}
    {card.sound && (card.image || card.label) && <g transform={`translate(${w - 32} 6)`}><circle cx="13" cy="13" r="13" fill="#1687BE" /><path d="M6 10.5h3l4-3.5v12l-4-3.5H6zM16 9.5a5 5 0 0 1 0 7" fill="#fff" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" /></g>}
  </>;
};

/** Cards are dragged (or tapped, then the box is tapped) into boxes. A wrong card goes back to try again. */
export const DragDrop: React.FC<{ data: DragDropData }> = ({ data }) => {
  const layout = useMemo(() => layoutBoard(data), [data]);
  const svg = useRef<SVGSVGElement>(null);
  const [cards, setCards] = useState(() => shuffleCards(data.cards));
  const [placed, setPlaced] = useState<string[]>([]);
  // Keyed by card, so several children can each drag a card at the same time.
  const [drags, setDrags] = useState<Record<string, { x: number; y: number }>>({});
  const live = useRef(new Map<number, { id: string; startX: number; startY: number; grabX: number; grabY: number; moved: boolean }>());
  const [chosen, setChosen] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const wrongTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(wrongTimer.current), []);
  const finished = data.cards.length > 0 && placed.length === data.cards.length;

  const home = (card: DragCard): Rect => {
    const box = data.boxes.findIndex((item) => item.id === card.boxId);
    if (placed.includes(card.id)) return boxSlot(layout, data, box, placed.filter((id) => data.cards.find((item) => item.id === id)?.boxId === card.boxId).indexOf(card.id));
    return traySlot(layout, cards.indexOf(card), cards.length);
  };
  const point = (event: React.PointerEvent) => new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());

  const drop = (id: string, boxIndex: number) => {
    setChosen(null);
    const card = data.cards.find((item) => item.id === id);
    if (!card || boxIndex < 0 || placed.includes(id)) return;
    if (data.boxes[boxIndex].id === card.boxId) {
      const next = [...placed, id];
      setPlaced((current) => (current.includes(id) ? current : [...current, id]));
      if (next.length === data.cards.length) playFinish(); else playRight();
    } else {
      playTryAgain();
      setWrong(id);
      window.clearTimeout(wrongTimer.current);
      wrongTimer.current = window.setTimeout(() => setWrong(null), 600);
    }
  };
  const restart = () => { live.current.clear(); setDrags({}); setPlaced([]); setChosen(null); setWrong(null); setCards(shuffleCards(data.cards)); };
  const pick = (card: DragCard) => { void playClip(card.sound, false); if (!placed.includes(card.id)) setChosen((current) => (current === card.id ? null : card.id)); };

  const down = (event: React.PointerEvent, card: DragCard) => {
    if ([...live.current.values()].some((drag) => drag.id === card.id)) return;
    // Captured by the whole activity: lifting a card to the front moves its element, which would drop its own capture.
    svg.current!.setPointerCapture(event.pointerId);
    const { x, y } = point(event), at = home(card);
    live.current.set(event.pointerId, { id: card.id, startX: x, startY: y, grabX: x - at.x, grabY: y - at.y, moved: false });
  };
  const move = (event: React.PointerEvent) => {
    const drag = live.current.get(event.pointerId);
    if (!drag || placed.includes(drag.id)) return;
    const { x, y } = point(event);
    if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < 10) return;
    drag.moved = true;
    setDrags((current) => ({ ...current, [drag.id]: { x: x - drag.grabX, y: y - drag.grabY } }));
  };
  const up = (event: React.PointerEvent, cancelled = false) => {
    const drag = live.current.get(event.pointerId);
    if (!drag) return;
    live.current.delete(event.pointerId);
    setDrags(({ [drag.id]: _, ...rest }) => rest);
    if (cancelled) return;
    if (!drag.moved) { const card = data.cards.find((item) => item.id === drag.id); if (card) pick(card); return; }
    const { x, y } = point(event);
    // The card's middle counts as well as the finger, whichever is in a box.
    const finger = boxAt(layout, x, y);
    drop(drag.id, finger >= 0 ? finger : boxAt(layout, x - drag.grabX + layout.card.w / 2, y - drag.grabY + layout.card.h / 2));
  };

  const order = [...cards].sort((a, b) => Number(a.id in drags) - Number(b.id in drags));
  return <svg ref={svg} className="act-svg" viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} aria-label={data.title || 'Drag and drop activity'}
    onPointerMove={move} onPointerUp={(event) => up(event)} onPointerCancel={(event) => up(event, true)}>
    <rect width={SIZE.width} height={SIZE.height} rx="34" fill="#F3F9FD" stroke="#CFE3F0" strokeWidth="3" />
    {data.title && <text x="34" y="54" fontSize={fitText(data.title, 990, 32)} fontWeight="700" fill="#17324D">{data.title}</text>}
    {data.boxes.map((box, i) => {
      const at = layout.boxes[i], [fill, line] = BOX_COLOURS[i % BOX_COLOURS.length], header = boxHeader(at, data, i);
      return <g key={box.id} transform={`translate(${at.x} ${at.y})`} role="button" tabIndex={chosen ? 0 : -1} aria-label={`Box ${box.label || i + 1}`} style={{ cursor: chosen ? 'pointer' : 'default' }}
        onClick={() => chosen && drop(chosen, i)} onKeyDown={(event) => { if (chosen && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); drop(chosen, i); } }}>
        <rect width={at.w} height={at.h} rx="24" fill={fill} stroke={line} strokeWidth={chosen ? 6 : 4} strokeDasharray={chosen ? '14 10' : undefined} />
        {box.image ? <><rect x="12" y="12" width={at.w - 24} height={header - (box.label ? 40 : 14)} rx="14" fill="#fff" />
          <image href={box.image} x="16" y="15" width={at.w - 32} height={header - (box.label ? 46 : 20)} preserveAspectRatio="xMidYMid meet" />
          {box.label && <text x={at.w / 2} y={header - 12} dominantBaseline="central" textAnchor="middle" fontSize={fitText(box.label, at.w - 24, 24)} fontWeight="700" fill="#17324D">{box.label}</text>}</>
          : <text x={at.w / 2} y="32" dominantBaseline="central" textAnchor="middle" fontSize={fitText(box.label, at.w - 24, 32)} fontWeight="700" fill="#17324D">{box.label}</text>}
      </g>;
    })}
    <rect x={layout.tray.x} y={layout.tray.y} width={layout.tray.w} height={layout.tray.h} rx="22" fill="#E3EEF6" />
    {finished && <g className="act-pop"><text x={SIZE.width / 2} y={layout.tray.y + layout.tray.h / 2} dominantBaseline="central" textAnchor="middle" fontSize="46" fontWeight="700" fill="#2E7D4F">⭐ Well done! ⭐</text></g>}
    {order.map((card) => {
      const at = home(card), drag = drags[card.id], done = placed.includes(card.id);
      const w = drag ? layout.card.w : at.w, h = drag ? layout.card.h : at.h;
      return <g key={card.id} role="button" tabIndex={0} aria-label={`${card.label || (card.image ? 'Picture card' : 'Sound card')}${done ? ', placed' : ''}`} aria-pressed={chosen === card.id} data-card={card.id}
        className={drag ? 'act-card act-lifted' : 'act-card'} style={{ transform: `translate(${drag?.x ?? at.x}px, ${drag?.y ?? at.y}px)`, cursor: done ? 'default' : 'grab' }}
        onPointerDown={(event) => down(event, card)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(card); } }}>
        <g className={wrong === card.id ? 'act-shake' : undefined}><CardFace card={card} w={w} h={h} lifted={!!drag} chosen={chosen === card.id} done={done} /></g>
      </g>;
    })}
    <g className="act-button" role="button" tabIndex={0} aria-label="Start again" transform={`translate(${SIZE.width - 156} 18)`} onClick={restart}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); restart(); } }}>
      <rect width="130" height="48" rx="24" fill={data.title ? '#17324D' : '#17324DCC'} /><text x="65" y="25" dominantBaseline="central" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff">Start again</text>
    </g>
  </svg>;
};
