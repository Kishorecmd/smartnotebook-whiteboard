import type { ToolSettings, ToolType } from '../../types';
import { isLayerHidden, objectsInLayer } from '../../art/layers';
import type { ArtPreferences, ArtSlice, ArtTool, BrushKind, PencilKind, SizedArtTool, SliceCreator } from '../types';

const KEY = 'jhw_art_studio';
const MAX_RECENT = 6;

const DEFAULTS: ArtPreferences = {
  line: '#1e293b',
  paint: '#f97316',
  sizes: { pencil: 4, crayon: 20, brush: 24, eraser: 28, shape: 4 },
  pencilKind: 'pencil',
  brushKind: 'brush',
  eraserMode: 'area',
  recent: [],
};

const PENCILS: PencilKind[] = ['pencil', 'charcoal'];
const BRUSHES: BrushKind[] = ['brush', 'watercolour', 'spray', 'grass', 'flowers', 'stars', 'leaves', 'smudge'];
const PATTERNS: BrushKind[] = ['grass', 'flowers', 'stars', 'leaves'];
const known = <T,>(list: T[], value: unknown, usual: T): T => list.includes(value as T) ? value as T : usual;

const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** Anything missing or damaged falls back to the usual setting, one value at a time. */
export function readArtPreferences(saved: string | null): ArtPreferences {
  let value: Partial<ArtPreferences> = {};
  try { value = JSON.parse(saved ?? '{}') ?? {}; } catch { /* Damaged settings are simply replaced. */ }
  const sizes = { ...DEFAULTS.sizes };
  for (const tool of Object.keys(sizes) as SizedArtTool[]) {
    const size = value.sizes?.[tool];
    if (typeof size === 'number' && size >= 1 && size <= 80) sizes[tool] = size;
  }
  return {
    line: isColour(value.line) ? value.line : DEFAULTS.line,
    paint: isColour(value.paint) ? value.paint : DEFAULTS.paint,
    sizes,
    pencilKind: known(PENCILS, value.pencilKind, 'pencil'),
    brushKind: known(BRUSHES, value.brushKind, 'brush'),
    eraserMode: known<ArtPreferences['eraserMode']>(['area', 'stroke', 'soft'], value.eraserMode, 'area'),
    recent: Array.isArray(value.recent) ? value.recent.filter(isColour).slice(0, MAX_RECENT) : [],
  };
}

const load = (): ArtPreferences => {
  try { return readArtPreferences(localStorage.getItem(KEY)); } catch { return readArtPreferences(null); }
};
const save = (preferences: ArtPreferences) => {
  try { localStorage.setItem(KEY, JSON.stringify(preferences)); } catch { /* Preferences are best-effort. */ }
};

const PENS: ArtTool[] = ['pencil', 'crayon', 'brush'];
/** Tools that draw with the line colour; the rest use the paint colour. */
const drawsLines = (tool: ArtTool) => tool === 'pencil' || tool === 'shape';

/** Charcoal shades broadly, and a flower needs room to look like one, so the same size button means more for them. */
export const strokeSize = (tool: SizedArtTool, size: number, pencil: PencilKind, brush: BrushKind): number =>
  tool === 'pencil' && pencil === 'charcoal' ? size * 4 : tool === 'brush' && PATTERNS.includes(brush) ? size * 2 : size;

/** Which Art Studio tool the board's own settings amount to, so a keyboard shortcut never leaves the wrong button lit. */
export const artToolOf = (settings: ToolSettings): ArtTool | null => {
  if (settings.tool === 'smudge') return 'brush';
  if (settings.tool === 'pen') {
    if (settings.activePenId === 'crayon') return 'crayon';
    return PENCILS.some((kind) => kind === settings.activePenId) ? 'pencil' : BRUSHES.some((kind) => kind === settings.activePenId) ? 'brush' : null;
  }
  return (['fill', 'eraser', 'shape', 'eyedropper', 'select'] as const).find((tool) => tool === settings.tool) ?? null;
};

export const createArtSlice: SliceCreator<ArtSlice> = (set, get) => {
  /** The teacher's usual tools, put back when Art Studio closes. */
  let usual: ToolSettings | null = null;

  /** Art Studio works on the board's live settings only; the teacher's saved pens and grouping are left alone. */
  const apply = (changes: Partial<ToolSettings>) => {
    set({ toolSettings: { ...get().toolSettings, ...changes } });
    get().engine?.updateToolSettings(changes);
  };
  const remember = (changes: Partial<ArtPreferences>) => {
    const artPreferences = { ...get().artPreferences, ...changes };
    set({ artPreferences });
    save(artPreferences);
  };
  const settingsFor = (tool: ArtTool): Partial<ToolSettings> => {
    const { line, paint, sizes, eraserMode, pencilKind, brushKind } = get().artPreferences;
    if (tool === 'brush' && brushKind === 'smudge') return { tool: 'smudge', color: paint, brushWidth: sizes.brush * 1.4 };
    const color = drawsLines(tool) ? line : paint;
    const isPen = PENS.includes(tool);
    return {
      tool: (isPen ? 'pen' : tool) as ToolType,
      color,
      ...(isPen ? {
        activePenId: tool === 'pencil' ? pencilKind : tool === 'brush' ? brushKind : tool,
        penSizeOverride: strokeSize(tool as SizedArtTool, sizes[tool as SizedArtTool], pencilKind, brushKind),
        penColorOverride: color,
        penOpacityOverride: tool === 'brush' ? 1 : undefined,
      } : {}),
      ...(tool === 'eraser' ? { eraserWidth: sizes.eraser, eraserMode: eraserMode === 'soft' ? 'area' as const : eraserMode } : {}),
      ...(tool === 'shape' ? { shapeStrokeWidth: sizes.shape, shapeFillColor: 'transparent', shapeStrokeStyle: 'solid' as const } : {}),
    };
  };
  /** Drawing on a hidden layer would vanish as the pen lifts, so the layer in use is always shown. */
  const show = (layer: NonNullable<ToolSettings['art']>['layer']) => {
    const { engine } = get();
    if (!engine) return;
    const objects = engine.getObjects();
    if (isLayerHidden(objects, layer)) {
      engine.changeObjects(objectsInLayer(objects, layer).map((object) => object.id), { visible: true }, 'Show layer');
    }
  };

  return {
    artOpen: false,
    artPreferences: load(),
    artReturnTool: 'pencil',

    openArtStudio: () => {
      if (get().artOpen) return;
      usual = get().toolSettings;
      set({ artOpen: true });
      apply({ autoGrouping: 'off', holdForShape: false, art: { layer: 'outline', erase: 'all' } });
      get().chooseArtTool('pencil');
    },

    closeArtStudio: () => {
      if (!get().artOpen) return;
      set({ artOpen: false });
      if (usual) apply({ ...usual, art: undefined });
      usual = null;
    },

    chooseArtTool: (tool) => {
      const { toolSettings } = get();
      const art = toolSettings.art ?? { layer: 'outline', erase: 'all' };
      if (tool === 'eyedropper') {
        const current = artToolOf(toolSettings);
        // A colour picked while rubbing out or moving is wanted for painting.
        set({ artReturnTool: current && !['eyedropper', 'eraser', 'select'].includes(current) ? current : 'crayon' });
      }
      // Lines go on the outline layer and colouring under it, without anyone having to think about layers.
      // Corrections stay on the teacher's layer until another layer is chosen.
      const shades = tool === 'pencil' && get().artPreferences.pencilKind === 'charcoal';
      const usualLayer = tool === 'crayon' || tool === 'brush' || shades ? 'colour' : drawsLines(tool) ? 'outline' : art.layer;
      const layer = art.layer === 'teacher' ? 'teacher' : usualLayer;
      apply({ ...settingsFor(tool), art: { ...art, layer, soft: tool === 'eraser' && get().artPreferences.eraserMode === 'soft' } });
      if (tool === 'fill') show('colour');
      else if (PENS.includes(tool) || tool === 'shape') show(layer);
    },

    setArtColour: (colour) => {
      const tool = artToolOf(get().toolSettings);
      const { recent } = get().artPreferences;
      remember({
        [tool && drawsLines(tool) ? 'line' : 'paint']: colour,
        recent: [colour, ...recent.filter((other) => other !== colour)].slice(0, MAX_RECENT),
      });
      // A colour is no use to a smudging finger, so go back to painting.
      if (tool === 'brush' && get().artPreferences.brushKind === 'smudge') remember({ brushKind: 'brush' });
      // Choosing a colour while rubbing out or moving means the teacher wants to paint with it.
      get().chooseArtTool(tool && tool !== 'eraser' && tool !== 'select' && tool !== 'eyedropper' ? tool : 'crayon');
    },

    takeArtColour: (colour) => {
      get().chooseArtTool(get().artReturnTool);
      get().setArtColour(colour);
    },

    setArtSize: (size) => {
      const tool = artToolOf(get().toolSettings);
      if (!tool || !(tool in DEFAULTS.sizes)) return;
      remember({ sizes: { ...get().artPreferences.sizes, [tool]: size } });
      apply(settingsFor(tool));
    },

    setArtEraser: ({ mode, target }) => {
      if (mode) remember({ eraserMode: mode });
      const art = get().toolSettings.art;
      apply({ ...settingsFor('eraser'), ...(art ? { art: { ...art, erase: target ?? art.erase, soft: get().artPreferences.eraserMode === 'soft' } } : {}) });
    },

    setArtKind: ({ pencil, brush }) => {
      if (pencil) { remember({ pencilKind: pencil }); get().chooseArtTool('pencil'); }
      if (brush) { remember({ brushKind: brush }); get().chooseArtTool('brush'); }
    },

    setArtOptions: (options) => {
      const art = get().toolSettings.art;
      if (art) apply({ art: { ...art, ...options } });
    },

    setArtLayer: (layer) => {
      const art = get().toolSettings.art;
      if (!art || layer === 'reference') return;
      apply({ art: { ...art, layer } });
      show(layer);
    },
  };
};
