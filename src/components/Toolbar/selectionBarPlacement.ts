export type Box = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };
export type BarPlacement = { left: number; top: number; side: 'above' | 'below' | 'inside' };

const GAP = 10;
const EDGE = 8;

/**
 * Where the selection menu goes. It sits beside the selected object, so the hand does not
 * have to travel across a large board: above it when there is room, else below it, else
 * tucked inside the top of the free area (the selection is bigger than the space around it).
 * It is centred on the selection and then pulled back inside the free area, which is the
 * canvas between the header and the bottom toolbar.
 */
export function placeSelectionBar(selection: Box, bar: Size, area: Box): BarPlacement {
  const centre = (selection.left + selection.right) / 2;
  const maxLeft = Math.max(area.left + EDGE, area.right - bar.width - EDGE);
  const left = Math.round(Math.min(Math.max(centre - bar.width / 2, area.left + EDGE), maxLeft));

  const above = selection.top - GAP - bar.height;
  if (above >= area.top + EDGE) return { left, top: Math.round(above), side: 'above' };

  const below = selection.bottom + GAP;
  if (below + bar.height <= area.bottom - EDGE) return { left, top: Math.round(below), side: 'below' };

  return { left, top: Math.round(area.top + EDGE), side: 'inside' };
}

/** The part of the selection a person can see, so a selection scrolled half off screen still gets a nearby menu. */
export function visiblePart(selection: Box, area: Box): Box {
  const left = Math.min(Math.max(selection.left, area.left), area.right);
  const right = Math.min(Math.max(selection.right, area.left), area.right);
  const top = Math.min(Math.max(selection.top, area.top), area.bottom);
  const bottom = Math.min(Math.max(selection.bottom, area.top), area.bottom);
  return { left, right: Math.max(left, right), top, bottom: Math.max(top, bottom) };
}

/** Keep the bar steady. Try the space beyond the bar, then the sides of the selection. */
export function placeMoreMenu(selection: Box, bar: Box, menu: Size, area: Box) {
  const clampX = (x: number) => Math.max(area.left + EDGE, Math.min(x, area.right - menu.width - EDGE));
  const clampY = (y: number) => Math.max(area.top + EDGE, Math.min(y, area.bottom - menu.height - EDGE));
  const left = clampX(bar.right - menu.width);
  const above = bar.top - menu.height - EDGE;
  const below = bar.bottom + EDGE;
  const top = clampY((bar.top + bar.bottom - menu.height) / 2);
  const rightSide = Math.max(selection.right, bar.right) + EDGE;
  const leftSide = Math.min(selection.left, bar.left) - menu.width - EDGE;
  const choices = [
    {left, top:above}, {left, top:below},
    {left:rightSide, top}, {left:leftSide, top},
    {left, top:selection.bottom + EDGE}, {left, top:selection.top - menu.height - EDGE},
    {left:selection.right + EDGE, top:clampY(below)}, {left:selection.left - menu.width - EDGE, top:clampY(below)},
    {left:selection.right + EDGE, top:clampY(above)}, {left:selection.left - menu.width - EDGE, top:clampY(above)},
  ];
  const overlaps = (x: number, y: number, box: Box) =>
    x < box.right && x + menu.width > box.left && y < box.bottom && y + menu.height > box.top;
  for (const point of choices) {
    const x = clampX(point.left), y = clampY(point.top);
    if (!overlaps(x,y,selection) && !overlaps(x,y,bar)) return {left:x, top:y};
  }
  return {left, top:clampY(bar.top - area.top > area.bottom - bar.bottom ? above : below)};
}
