import type { ArtLayer, BoundingBox, ToolSettings, WhiteboardObject } from '../types';
import { boxesIntersect, getObjectBoundingBox } from '../utils';
import { nextZIndex } from '../engine/commands/zIndex';

/** Top to bottom, as the teacher sees them in the Layers panel. */
export const ART_LAYERS: { id: ArtLayer; name: string; hint: string }[] = [
  { id: 'teacher', name: 'Teacher corrections', hint: 'Marks on top of the drawing' },
  { id: 'outline', name: 'Outlines', hint: 'Pencil lines and shapes' },
  { id: 'colour', name: 'Colouring', hint: 'Always stays under the outlines' },
  { id: 'reference', name: 'Tracing picture', hint: 'Faded picture to draw over' },
];

const RANK = { picture: 0, reference: 1, colour: 2, outline: 3, teacher: 4 } as const;

/** An example shown beside the drawing. It is saved with the page but is not part of the drawing. */
export const isPanelPicture = (object: WhiteboardObject): boolean =>
  object.type === 'image' && object.metadata?.artPanel === true;

/** The hidden finished picture on an activity page. */
export const isAnswer = (object: WhiteboardObject): boolean => object.artNote === 'answer';

/** Colouring that has been smudged. It is kept as a picture, clear wherever there is no paint. */
export const isSmudged = (object: WhiteboardObject): boolean =>
  object.type === 'image' && object.metadata?.artSmudge === true;

/** Brushes made of many small marks. Rubbing part of one out must not shuffle the rest. */
export const isScattered = (object: WhiteboardObject): boolean =>
  object.type === 'stroke' && ['watercolour', 'spray', 'stamp'].includes(object.penSettings?.renderMode ?? '');

/** Colour poured with the paint bucket. */
export const isPaintFill = (object: WhiteboardObject): boolean =>
  object.type === 'image' && object.metadata?.artFill === true;

/**
 * Work made outside Art Studio has no layer: its lines count as outlines. Its media and solid shapes, such as the
 * white drawing frame on a lesson page, count as pictures, because colour put under them would never be seen.
 */
const rankOf = (object: WhiteboardObject): number => {
  if (object.artLayer) return RANK[object.artLayer];
  if (object.type === 'group') return RANK.picture;
  if (object.type === 'shape' && object.fillColor && object.fillColor !== 'transparent') return RANK.picture;
  return ['stroke', 'shape', 'text', 'circle', 'arc'].includes(object.type) ? RANK.outline : RANK.picture;
};

export const layerOf = (object: WhiteboardObject): ArtLayer | null => {
  if (isPanelPicture(object) || object.type === 'group') return null;
  if (object.artLayer) return object.artLayer;
  return rankOf(object) === RANK.outline ? 'outline' : null;
};

export const objectsInLayer = (objects: WhiteboardObject[], layer: ArtLayer): WhiteboardObject[] =>
  objects.filter((object) => layerOf(object) === layer && !isAnswer(object));

/** A layer is hidden when everything on it is; an empty layer is showing. */
export const isLayerHidden = (objects: WhiteboardObject[], layer: ArtLayer): boolean => {
  const own = objectsInLayer(objects, layer);
  return own.length > 0 && own.every((object) => !object.visible);
};

const overlaps = (a: BoundingBox, b: BoundingBox) => boxesIntersect(a, b);

/**
 * Puts a drawing where its layer belongs, so colour goes under the outlines however late it is added.
 * The screen draws in list order and exports draw by zIndex, so both are kept in step. Work added over a
 * picture that sits higher up still has to land above that picture, or it would not be seen.
 */
export function insertInLayer(list: WhiteboardObject[], object: WhiteboardObject): WhiteboardObject[] {
  const rank = rankOf(object);
  let at = list.findIndex((other) => rankOf(other) > rank);
  if (at === -1) at = list.length;
  if (object.artLayer) {
    const box = getObjectBoundingBox(object);
    for (let i = list.length - 1; i >= at; i--) {
      if (rankOf(list[i]) === RANK.picture && list[i].type !== 'group' && list[i].visible && overlaps(getObjectBoundingBox(list[i]), box)) { at = i + 1; break; }
    }
  }
  const zIndex = at === list.length ? nextZIndex(list) : list[at].zIndex;
  return [...list.slice(0, at), { ...object, zIndex }, ...list.slice(at)];
}

/** What the Art Studio eraser may rub out: never a locked object or the tracing picture. */
export function canErase(object: WhiteboardObject, art: ToolSettings['art']): boolean {
  if (!art) return true;
  if (object.locked || !object.visible || (art.step && (object.artStep ?? 0) > art.step)) return false;
  const layer = layerOf(object);
  if (!layer || layer === 'reference') return false;
  return art.erase === 'all' || art.erase === layer;
}
