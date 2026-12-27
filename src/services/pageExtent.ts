import type { WhiteboardPage } from '../types';
import { getCombinedBoundingBox } from '../utils';

export interface PageExtent { x: number; y: number; width: number; height: number }

/** A multiple of both the 40px grid and the 96px writing lines, so paper patterns still line up. */
const PAPER_STEP = 480;
const MARGIN = 24;
/** One object dragged far away must not turn an export into an unusably large picture. */
const MAX_GROWTH = 4;
const MAX_PIXELS = 16_000_000;

/**
 * The part of the board to export: the standard page, grown to hold everything on it. A 4K board writes far past
 * 1920x1080, and exports used to cut that writing off without saying so.
 */
export function pageExtent(page: WhiteboardPage): PageExtent {
  const width = page.width || 1920;
  const height = page.height || 1080;
  const visible = page.objects.filter((object) => object.visible !== false && object.type !== 'group');
  const box = getCombinedBoundingBox(visible, 0, page.objects);
  if (!box || ![box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite)) return { x: 0, y: 0, width, height };

  const x = box.minX < 0 ? Math.max(-width, Math.floor(box.minX / PAPER_STEP) * PAPER_STEP) : 0;
  const y = box.minY < 0 ? Math.max(-height, Math.floor(box.minY / PAPER_STEP) * PAPER_STEP) : 0;
  const right = box.maxX > width ? Math.min(width * MAX_GROWTH, box.maxX + MARGIN) : width;
  const bottom = box.maxY > height ? Math.min(height * MAX_GROWTH, box.maxY + MARGIN) : height;
  return { x, y, width: Math.ceil(right - x), height: Math.ceil(bottom - y) };
}

/** Grown pages are drawn a little smaller when needed, because phones and TVs refuse very large pictures. */
export function exportScale(extent: PageExtent, scale: number, page: WhiteboardPage): number {
  const grown = extent.width > (page.width || 1920) || extent.height > (page.height || 1080);
  return grown ? Math.min(scale, Math.sqrt(MAX_PIXELS / (extent.width * extent.height))) : scale;
}
