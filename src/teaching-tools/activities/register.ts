import { GalleryHorizontalEnd, PenLine, Shapes } from 'lucide-react';
import type { Point, TeachingToolObject } from '../../types';
import { generateId } from '../../utils';
import { TeachingToolRegistry } from '../TeachingToolRegistry';
import { layoutLetters, letterScale, LINES, LINES_TOP, STROKE_WIDTH } from './letterStrokes';
import { splitWord } from './phonics';
import { DRAG_DROP_ID, EXAMPLES, FLASH_EXAMPLE, FLASH_ID, flashSlots, readFlash, boxHeader, layoutBoard, readDragDrop, readTracing, SIZE, TRACING_ID, traySlot, fitText } from './model';

const create = (toolId: string, toolData: Record<string, any>) => (center: Point): TeachingToolObject => {
  const now = Date.now(), width = 1000, height = (width * SIZE.height) / SIZE.width;
  return { id: generateId('activity'), type: 'teaching-tool', toolId, toolData, x: center.x - width / 2, y: center.y - height / 2, width, height, rotation: 0, zIndex: 0, visible: true, locked: false, createdAt: now, updatedAt: now };
};

const inside = (obj: TeachingToolObject, point: Point) => {
  const dx = point.x - obj.x - obj.width / 2, dy = point.y - obj.y - obj.height / 2, cos = Math.cos(-(obj.rotation || 0)), sin = Math.sin(-(obj.rotation || 0));
  return Math.abs(dx * cos - dy * sin) <= obj.width / 2 && Math.abs(dx * sin + dy * cos) <= obj.height / 2;
};

/** The still picture used for page thumbnails, exports and print. On the board the live activity covers it. */
function still(ctx: CanvasRenderingContext2D, obj: TeachingToolObject, draw: () => void) {
  const scale = Math.min(obj.width / SIZE.width, obj.height / SIZE.height);
  ctx.translate(obj.x + (obj.width - SIZE.width * scale) / 2, obj.y + (obj.height - SIZE.height * scale) / 2);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  draw();
}
const panel = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, line?: string) => {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = 3; ctx.stroke(); }
};
const write = (ctx: CanvasRenderingContext2D, label: string, x: number, y: number, size: number, align: CanvasTextAlign = 'center') => {
  ctx.font = `bold ${size}px Inter, Arial, sans-serif`; ctx.textAlign = align; ctx.fillStyle = '#17324D'; ctx.fillText(label, x, y);
};

function drawTracing(ctx: CanvasRenderingContext2D, obj: TeachingToolObject) {
  const data = readTracing(obj.toolData), { strokes, width } = layoutLetters(data.letters);
  still(ctx, obj, () => {
    panel(ctx, 0, 0, SIZE.width, SIZE.height, 34, '#D6F1FD');
    write(ctx, 'Trace the letter', 34, 46, 27, 'left');
    const slots = data.pupils === 1 ? 2 : data.pupils, slotW = (SIZE.width - 60) / slots, scale = letterScale(data.letters, width, slotW - 16, 416);
    const top = 84 - LINES_TOP * scale;
    ctx.strokeStyle = '#5AAED8'; ctx.lineWidth = 3;
    for (const y of [LINES.ascender, LINES.middle, LINES.base]) {
      ctx.setLineDash(y === LINES.middle ? [11, 9] : []);
      ctx.beginPath(); ctx.moveTo(30, top + y * scale); ctx.lineTo(SIZE.width - 30, top + y * scale); ctx.stroke();
    }
    for (let slot = 0; slot < slots; slot++) for (const stroke of strokes) {
      ctx.save();
      ctx.translate(30 + slotW * slot + (slotW - width * scale) / 2 + stroke.offsetX * scale, top); ctx.scale(scale, scale);
      const path = new Path2D(stroke.d), model = data.pupils === 1 && slot === 0;
      ctx.setLineDash([]); ctx.strokeStyle = model ? '#32BDF7' : '#B4E6FC'; ctx.lineWidth = STROKE_WIDTH; ctx.stroke(path);
      if (!model) { ctx.setLineDash([4, 4.5]); ctx.strokeStyle = '#6F93A6'; ctx.lineWidth = 2.1; ctx.stroke(path); }
      ctx.restore();
    }
  });
}

const pictures = new Map<string, HTMLImageElement>();
/** Draws a stored picture if it is ready; the first request starts loading it for the next draw. */
function picture(ctx: CanvasRenderingContext2D, source: string, x: number, y: number, w: number, h: number) {
  let image = pictures.get(source);
  if (!image) { image = new Image(); image.src = source; pictures.set(source, image); }
  if (!image.complete || !image.naturalWidth) return;
  const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight), iw = image.naturalWidth * scale, ih = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function drawDragDrop(ctx: CanvasRenderingContext2D, obj: TeachingToolObject) {
  const data = readDragDrop(obj.toolData), layout = layoutBoard(data);
  still(ctx, obj, () => {
    panel(ctx, 0, 0, SIZE.width, SIZE.height, 34, '#F3F9FD', '#CFE3F0');
    if (data.title) write(ctx, data.title, 34, 46, fitText(data.title, 990, 32), 'left');
    data.boxes.forEach((box, i) => {
      const at = layout.boxes[i];
      panel(ctx, at.x, at.y, at.w, at.h, 24, '#fff', '#2C9BD6');
      const header = boxHeader(at, data, i);
      if (box.image) picture(ctx, box.image, at.x + 12, at.y + 12, at.w - 24, header - (box.label ? 40 : 14));
      if (box.label) write(ctx, box.label, at.x + at.w / 2, at.y + (box.image ? header - 12 : 32), fitText(box.label, at.w - 24, 30));
    });
    panel(ctx, layout.tray.x, layout.tray.y, layout.tray.w, layout.tray.h, 22, '#E3EEF6');
    data.cards.forEach((_, i) => {
      // Shown back to front, so a printed page does not give the answers away.
      const card = data.cards[data.cards.length - 1 - i], at = traySlot(layout, i, data.cards.length);
      panel(ctx, at.x, at.y, at.w, at.h, 14, '#fff', '#C9D8E4');
      if (card.image) picture(ctx, card.image, at.x + 7, at.y + 7, at.w - 14, at.h - (card.label ? 44 : 14));
      if (!card.label && !card.image) write(ctx, '🔊', at.x + at.w / 2, at.y + at.h / 2, 44);
      if (card.label) write(ctx, card.label, at.x + at.w / 2, card.image ? at.y + at.h - 20 : at.y + at.h / 2, fitText(card.label, at.w - 16, card.image ? 24 : 40));
    });
  });
}

function drawFlash(ctx: CanvasRenderingContext2D, obj: TeachingToolObject) {
  const data = readFlash(obj.toolData), slots = flashSlots(data.cards.length);
  still(ctx, obj, () => {
    panel(ctx, 0, 0, SIZE.width, SIZE.height, 34, '#F3F9FD', '#CFE3F0');
    if (data.title) write(ctx, data.title, 34, 46, fitText(data.title, 990, 32), 'left');
    data.cards.forEach((card, i) => {
      const at = slots[i], word = splitWord(card.word).join('');
      panel(ctx, at.x, at.y, at.w, at.h, 26, '#fff', '#2C9BD6');
      if (card.image) picture(ctx, card.image, at.x + 16, at.y + 16, at.w - 32, at.h * 0.58);
      write(ctx, word, at.x + at.w / 2, at.y + at.h * (card.image ? 0.8 : 0.5), fitText(word, at.w - 40, at.h * 0.24));
    });
  });
}

export const registerActivityTools = () => {
  TeachingToolRegistry.register({
    id: TRACING_ID, name: 'Letter Tracing', icon: PenLine, category: 'CLASSROOM', type: 'canvas-object',
    description: 'Watch a letter being written, then trace it. Up to 3 children at once.',
    objectFactory: create(TRACING_ID, { letters: 's', pupils: 1 }), renderer: drawTracing, hitTest: inside,
  });
  TeachingToolRegistry.register({
    id: DRAG_DROP_ID, name: 'Drag and Drop', icon: Shapes, category: 'CLASSROOM', type: 'canvas-object',
    description: 'Sort, match or order cards. It checks the answers by itself.',
    objectFactory: create(DRAG_DROP_ID, EXAMPLES.sort), renderer: drawDragDrop, hitTest: inside,
  });
  TeachingToolRegistry.register({
    id: FLASH_ID, name: 'Flash Cards', icon: GalleryHorizontalEnd, category: 'CLASSROOM', type: 'canvas-object',
    description: 'Hear the sounds, say the word, then turn the card over.',
    objectFactory: create(FLASH_ID, FLASH_EXAMPLE), renderer: drawFlash, hitTest: inside,
  });
};
