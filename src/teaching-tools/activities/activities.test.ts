import { describe, expect, it } from 'vitest';
import { cleanLetters, layoutLetters, letterScale, LETTER_STROKES } from './letterStrokes';
import { boxAt, boxSlot, EXAMPLES, layoutBoard, MAX_BOXES, readDragDrop, readTracing, shuffleCards, SIZE, traySlot, type DragDropData } from './model';
import { existsSync } from 'node:fs';
import { flashSlots, FLASH_EXAMPLE, MAX_FLASH, readFlash } from './model';
import { phonicsSound, splitWord } from './phonics';
import { dragDropProblem } from './ActivityEditor';
import { WhiteboardObjectSchema } from '../../models/DocumentModel';
import { registerActivityTools } from './register';
import { TeachingToolRegistry } from '../TeachingToolRegistry';

const inside = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.w <= b.x + b.w + 0.01 && a.y + a.h <= b.y + b.h + 0.01;

const board = (mode: DragDropData['mode'], boxes: number, cards: number, image?: string): DragDropData => ({
  title: 'Test', mode, boxes: Array.from({ length: boxes }, (_, i) => ({ id: `b${i}`, label: `Box ${i}` })),
  cards: Array.from({ length: cards }, (_, i) => ({ id: `c${i}`, boxId: `b${i % boxes}`, label: `card ${i}`, image })),
});

describe('letter tracing', () => {
  it('has all 26 letters and keeps only what can be traced', () => {
    expect(Object.keys(LETTER_STROKES).sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz');
    expect(cleanLetters(' SH! 1')).toBe('sh');
    expect(cleanLetters('train')).toBe('tra');
    expect(cleanLetters('constructor'.toUpperCase())).toBe('con');
  });
  it('sets letters side by side in order', () => {
    const { strokes, width } = layoutLetters('sh');
    expect(strokes).toHaveLength(2);
    expect(strokes[1].offsetX).toBeGreaterThan(strokes[0].offsetX);
    expect(width).toBeGreaterThan(layoutLetters('s').width);
  });
  it('makes letters as large as the space allows', () => {
    const s = layoutLetters('s').width;
    expect(letterScale('s', s, 560, 416)).toBeGreaterThan(letterScale('g', layoutLetters('g').width, 560, 416));
    for (const letters of [...Object.keys(LETTER_STROKES), 'mmm', 'sh']) for (const space of [560, 364]) {
      const { width } = layoutLetters(letters), scale = letterScale(letters, width, space, 416);
      expect(width * scale).toBeLessThanOrEqual(space + 0.01);
      expect(264 * scale - 50 * scale).toBeLessThanOrEqual(416.01);
    }
  });
  it('repairs missing or unsafe settings', () => {
    expect(readTracing(undefined)).toEqual({ letters: 's', pupils: 1, sound: undefined });
    expect(readTracing({ letters: 'T', pupils: 9, sound: 'https://example.com/a.mp3' })).toEqual({ letters: 't', pupils: 1, sound: undefined });
  });
});

describe('drag and drop', () => {
  it('only loads pictures and sounds stored in the board', () => {
    const data = readDragDrop({ mode: 'sort', boxes: [{ id: 'a', label: 'A', image: 'https://example.com/x.png' }], cards: [
      { id: '1', boxId: 'a', label: 'x', image: 'javascript:alert(1)', sound: 'data:audio/mpeg;base64,AA' }, { id: '2', boxId: 'missing', label: 'lost' }] });
    expect(data.boxes[0].image).toBeUndefined();
    expect(data.cards).toEqual([{ id: '1', boxId: 'a', label: 'x', image: undefined, sound: 'data:audio/mpeg;base64,AA' }]);
  });
  it.each(['match', 'order'] as const)('%s keeps one card for each box', (mode) => {
    expect(readDragDrop(board(mode, 3, 6)).cards).toHaveLength(3);
  });
  it('never starts a shuffled activity in the answer order', () => {
    const cards = board('order', 4, 4).cards;
    for (let i = 0; i < 50; i++) {
      const mixed = shuffleCards(cards);
      expect(mixed.map((card) => card.id)).not.toEqual(cards.map((card) => card.id));
      expect([...mixed].sort((a, b) => a.id.localeCompare(b.id))).toEqual(cards);
    }
    expect(shuffleCards(cards, () => 0.999)).not.toEqual(cards);
  });
  it('keeps every card and box on the activity for every allowed size', () => {
    const all = { x: 0, y: 0, w: SIZE.width, h: SIZE.height };
    for (const mode of ['sort', 'match', 'order'] as const) for (let boxes = 1; boxes <= MAX_BOXES[mode]; boxes++) for (const image of [undefined, 'data:image/webp;base64,AA']) {
      for (let count = mode === 'sort' ? 1 : boxes; count <= (mode === 'sort' ? 12 : boxes); count++) {
        const data = readDragDrop(board(mode, boxes, count, image)), layout = layoutBoard(data);
        layout.boxes.forEach((box) => { expect(inside(box, all)).toBe(true); expect(box.y + box.h).toBeLessThan(layout.tray.y); });
        data.cards.forEach((card, i) => {
          expect(inside(traySlot(layout, i, data.cards.length), layout.tray)).toBe(true);
          const box = data.boxes.findIndex((item) => item.id === card.boxId), place = data.cards.filter((item) => item.boxId === card.boxId).indexOf(card);
          const slot = boxSlot(layout, data, box, place);
          expect(inside(slot, layout.boxes[box])).toBe(true);
          expect(slot.w).toBeGreaterThan(40);
        });
      }
    }
  });
  it('finds the box under a finger', () => {
    const layout = layoutBoard(EXAMPLES.sort), box = layout.boxes[1];
    expect(boxAt(layout, box.x + 20, box.y + 20)).toBe(1);
    expect(boxAt(layout, 5, SIZE.height - 5)).toBe(-1);
  });
  it('tells the teacher what is missing, and accepts every example', () => {
    for (const example of Object.values(EXAMPLES)) { expect(dragDropProblem(example)).toBe(''); expect(readDragDrop(example)).toEqual({ ...example, boxes: example.boxes.map((b) => ({ ...b, image: undefined })), cards: example.cards.map((c) => ({ ...c, image: undefined, sound: undefined })) }); }
    expect(dragDropProblem({ ...EXAMPLES.sort, cards: [] })).toMatch(/at least one card/);
    expect(dragDropProblem({ ...EXAMPLES.sort, mode: 'match' })).toMatch(/exactly one/);
    expect(dragDropProblem({ ...EXAMPLES.match, boxes: [{ id: 'b1', label: ' ' }], cards: [EXAMPLES.match.cards[0]] })).toMatch(/every box/);
  });
});

describe('flash cards', () => {
  it('splits a word into its sounds', () => {
    expect(splitWord('s-o-ck')).toEqual(['s', 'o', 'ck']);
    expect(splitWord('Stick')).toEqual(['s', 't', 'i', 'ck']);
    expect(splitWord('sheep')).toEqual(['sh', 'ee', 'p']);
    expect(splitWord('-- 1')).toEqual([]);
  });
  it('has a recording for every letter and every sound it promises', () => {
    for (const sound of [...'abcdefghijklmnopqrstuvwxyz', 'ai', 'ch', 'ck', 'sh', 'th', 'ng', 'ss', 'll']) {
      expect(phonicsSound(sound), sound).toBeDefined();
      expect(existsSync(`public${phonicsSound(sound)}`), sound).toBe(true);
    }
    expect(phonicsSound('tra')).toBeUndefined();
  });
  it('keeps cards apart and on the activity', () => {
    for (let count = 1; count <= MAX_FLASH; count++) flashSlots(count).forEach((slot, i, all) => {
      expect(inside(slot, { x: 0, y: 80, w: SIZE.width, h: SIZE.height - 80 })).toBe(true);
      for (const other of all.slice(i + 1)) expect(slot.x + slot.w < other.x || slot.y + slot.h < other.y || other.x + other.w < slot.x).toBe(true);
    });
  });
  it('drops empty cards and outside files', () => {
    expect(readFlash({ cards: [{ id: 'a', word: 's-u-n', image: 'https://example.com/a.png' }, { id: 'b', word: '' }] }).cards).toEqual([{ id: 'a', word: 's-u-n', image: undefined, sound: undefined }]);
    expect(readFlash(FLASH_EXAMPLE).cards).toHaveLength(4);
  });
});

it('new activities are valid board objects that can be saved in a lesson', () => {
  registerActivityTools();
  for (const id of ['letter-tracing', 'drag-drop', 'flash-cards']) {
    const tool = TeachingToolRegistry.getTool(id)!, object: any = tool.objectFactory!({ x: 640, y: 360 });
    expect(WhiteboardObjectSchema.parse(object)).toEqual(object);
    expect(tool.hitTest!(object, { x: 640, y: 360 }, 1)).toBe(true);
    expect(tool.hitTest!(object, { x: 640, y: 720 }, 1)).toBe(false);
  }
});
