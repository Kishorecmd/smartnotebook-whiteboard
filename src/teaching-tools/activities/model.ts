import { cleanLetters } from './letterStrokes';
import { splitWord } from './phonics';

export const TRACING_ID = 'letter-tracing';
export const DRAG_DROP_ID = 'drag-drop';
export const FLASH_ID = 'flash-cards';
export const isActivityTool = (toolId: string) => [TRACING_ID, DRAG_DROP_ID, FLASH_ID].includes(toolId);

/** Both activities are drawn in this space and scaled to the size of the board object. */
export const SIZE = { width: 1200, height: 600 };

export interface TracingData { letters: string; pupils: 1 | 2 | 3; sound?: string }

/** sort: many cards in a box. match: one card for each box. order: boxes numbered 1, 2, 3… */
export type DragDropMode = 'sort' | 'match' | 'order';
export interface DropBox { id: string; label: string; image?: string }
export interface DragCard { id: string; boxId: string; label: string; image?: string; sound?: string }
export interface DragDropData { title: string; mode: DragDropMode; boxes: DropBox[]; cards: DragCard[] }

/** word keeps the teacher's dashes (s-o-ck): they say which letters make one sound. */
export interface FlashCard { id: string; word: string; image?: string; sound?: string }
export interface FlashData { title: string; view: 'all' | 'one'; cards: FlashCard[] }
export const MAX_FLASH = 6;

export const MAX_BOXES: Record<DragDropMode, number> = { sort: 4, match: 6, order: 6 };
export const MAX_CARDS = 12;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
/** Boards can come from anywhere, so only files stored inside the board are ever loaded. */
const dataUrl = (value: unknown, kind: 'image' | 'audio') =>
  typeof value === 'string' && value.startsWith(`data:${kind}/`) && !value.startsWith('data:image/svg') ? value : undefined;

export function readTracing(data: Record<string, any> | undefined): TracingData {
  const pupils = data?.pupils === 2 || data?.pupils === 3 ? data.pupils : 1;
  return { letters: cleanLetters(data?.letters) || 's', pupils, sound: dataUrl(data?.sound, 'audio') };
}

export function readDragDrop(data: Record<string, any> | undefined): DragDropData {
  const mode: DragDropMode = data?.mode === 'match' || data?.mode === 'order' ? data.mode : 'sort';
  const boxes: DropBox[] = (Array.isArray(data?.boxes) ? data.boxes : []).filter((box: any) => typeof box?.id === 'string').slice(0, MAX_BOXES[mode])
    .map((box: any, index: number) => ({ id: box.id, label: mode === 'order' ? String(index + 1) : text(box.label, 40), image: mode === 'order' ? undefined : dataUrl(box.image, 'image') }));
  const used = new Set<string>();
  const cards: DragCard[] = (Array.isArray(data?.cards) ? data.cards : []).filter((card: any) => {
    if (typeof card?.id !== 'string' || !boxes.some((box) => box.id === card.boxId)) return false;
    if (mode !== 'sort' && used.has(card.boxId)) return false;
    used.add(card.boxId);
    return true;
  }).slice(0, MAX_CARDS).map((card: any) => ({ id: card.id, boxId: card.boxId, label: text(card.label, 40), image: dataUrl(card.image, 'image'), sound: dataUrl(card.sound, 'audio') }));
  return { title: text(data?.title, 80), mode, boxes, cards };
}

export function readFlash(data: Record<string, any> | undefined): FlashData {
  return {
    title: text(data?.title, 80), view: data?.view === 'one' ? 'one' : 'all',
    cards: (Array.isArray(data?.cards) ? data.cards : []).filter((card: any) => typeof card?.id === 'string' && splitWord(card.word).length > 0).slice(0, MAX_FLASH)
      .map((card: any) => ({ id: card.id, word: text(card.word, 24), image: dataUrl(card.image, 'image'), sound: dataUrl(card.sound, 'audio') })),
  };
}

export const FLASH_EXAMPLE: FlashData = { title: 'What word can you hear?', view: 'all', cards: ['s-u-n', 's-o-ck', 'n-e-s-t', 's-t-i-ck'].map((word, i) => ({ id: `f${i + 1}`, word })) };

const words = (mode: DragDropMode, title: string, boxes: string[], cards: [label: string, box: number][]): DragDropData => ({
  title, mode,
  boxes: boxes.map((label, i) => ({ id: `b${i + 1}`, label })),
  cards: cards.map(([label, box], i) => ({ id: `c${i + 1}`, boxId: `b${box + 1}`, label })),
});

/** A ready-to-use example for each kind, so a new activity works before anything is typed. */
export const EXAMPLES: Record<DragDropMode, DragDropData> = {
  sort: words('sort', 'Put each word in the right box', ['Starts with s', 'Starts with t'], [['sun', 0], ['tap', 1], ['sock', 0], ['ten', 1], ['six', 0], ['top', 1]]),
  match: words('match', 'Match the small letter to the big letter', ['A', 'B', 'C', 'D'], [['a', 0], ['b', 1], ['c', 2], ['d', 3]]),
  order: words('order', 'Put them in order', ['1', '2', '3', '4'], [['seed', 0], ['shoot', 1], ['plant', 2], ['flower', 3]]),
};

/** Shuffles so the cards never start in the answer order (when there are enough to mix). */
export function shuffle<T>(cards: T[], random: () => number = Math.random): T[] {
  if (cards.length < 2) return [...cards];
  const mixed = [...cards];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed.every((card, i) => card === cards[i]) ? [...mixed.slice(1), mixed[0]] : mixed;
}

export const shuffleCards = (cards: DragCard[], random?: () => number) => shuffle(cards, random);

export interface Rect { x: number; y: number; w: number; h: number }
/** Flash cards: one row up to four, two rows after that, or a single large card. */
export function flashSlots(count: number): Rect[] {
  if (count === 1) return [{ x: SIZE.width / 2 - 260, y: 88, w: 520, h: 484 }];
  const rows = count > 4 ? 2 : 1, perRow = Math.ceil(count / rows), gap = 22;
  const w = Math.min(360, (SIZE.width - 60 - gap * (perRow - 1)) / perRow), h = rows === 2 ? 234 : 440;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow), inRow = row === rows - 1 ? count - perRow * row : perRow;
    return { x: (SIZE.width - inRow * w - (inRow - 1) * gap) / 2 + (i % perRow) * (w + gap), y: (rows === 2 ? 86 : 108) + row * (h + gap), w, h };
  });
}

export interface BoardLayout { boxes: Rect[]; tray: Rect; card: { w: number; h: number }; trayRows: number }

/** Boxes along the top, cards waiting underneath. */
export function layoutBoard(data: DragDropData): BoardLayout {
  const top = data.title ? 84 : 24, gap = 20, side = 30;
  const pictures = data.cards.some((card) => card.image);
  const trayRows = data.cards.length > 7 ? 2 : 1;
  const perRow = Math.max(1, Math.ceil(data.cards.length / trayRows));
  const trayH = trayRows === 2 ? 232 : pictures ? 180 : 130;
  const w = Math.min(170, (SIZE.width - side * 2 - 14 * (perRow - 1)) / perRow);
  const h = Math.min((trayH - 16) / trayRows - 8, pictures ? 156 : 96);
  const trayY = SIZE.height - trayH - 14;
  const count = Math.max(1, data.boxes.length);
  const boxW = Math.min(data.mode === 'sort' ? 560 : 300, (SIZE.width - side * 2 - gap * (count - 1)) / count);
  const left = (SIZE.width - boxW * count - gap * (count - 1)) / 2;
  return {
    boxes: data.boxes.map((_, i) => ({ x: left + i * (boxW + gap), y: top, w: boxW, h: trayY - top - 18 })),
    tray: { x: side, y: trayY, w: SIZE.width - side * 2, h: trayH }, card: { w, h }, trayRows,
  };
}

export function traySlot(layout: BoardLayout, index: number, total: number): Rect {
  const perRow = Math.ceil(total / layout.trayRows), row = Math.floor(index / perRow);
  const inRow = row === layout.trayRows - 1 ? total - perRow * row : perRow;
  const { w, h } = layout.card, rowH = layout.tray.h / layout.trayRows;
  const left = (SIZE.width - inRow * w - (inRow - 1) * 14) / 2;
  return { x: left + (index % perRow) * (w + 14), y: layout.tray.y + row * rowH + (rowH - h) / 2, w, h };
}

/** Where the box's own picture or label ends and the cards begin. */
export function boxHeader(box: Rect, data: DragDropData, index: number): number {
  return data.boxes[index].image ? box.h * (data.mode === 'match' ? 0.52 : 0.4) : data.boxes[index].label ? 56 : 12;
}

/** A dropped card's place in its box: as large as possible while every card of that box still fits. */
export function boxSlot(layout: BoardLayout, data: DragDropData, boxIndex: number, position: number): Rect {
  const box = layout.boxes[boxIndex], header = boxHeader(box, data, boxIndex);
  const total = data.mode === 'sort' ? Math.max(1, data.cards.filter((card) => card.boxId === data.boxes[boxIndex].id).length) : 1;
  const areaW = box.w - 24, areaH = box.h - header - 12, ratio = layout.card.w / layout.card.h;
  let best = { w: 0, h: 0, columns: 1 };
  for (let columns = 1; columns <= total; columns++) {
    const rows = Math.ceil(total / columns);
    const w = Math.min((areaW - 10 * (columns - 1)) / columns, ((areaH - 10 * (rows - 1)) / rows) * ratio, layout.card.w * 1.15);
    if (w > best.w) best = { w, h: w / ratio, columns };
  }
  const rows = Math.ceil(total / best.columns), row = Math.floor(position / best.columns);
  const x0 = box.x + (box.w - best.columns * best.w - 10 * (best.columns - 1)) / 2;
  const y0 = box.y + header + (areaH - rows * best.h - 10 * (rows - 1)) / 2;
  return { x: x0 + (position % best.columns) * (best.w + 10), y: y0 + row * (best.h + 10), w: best.w, h: best.h };
}

/** The box under a point, with a little forgiveness for small hands. */
export function boxAt(layout: BoardLayout, x: number, y: number): number {
  return layout.boxes.findIndex((box) => x > box.x - 9 && x < box.x + box.w + 9 && y > box.y - 9 && y < box.y + box.h + 9);
}

/** Largest text that fits the width (rough average letter width, so no measuring is needed). */
export const fitText = (label: string, width: number, max: number) => Math.max(11, Math.min(max, width / Math.max(1, label.length * 0.58)));
