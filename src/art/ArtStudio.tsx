import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Brush, Check, Circle, Diamond, Eraser, Eye, EyeOff, Image as ImageIcon, Layers, Minus, PaintBucket,
  Pencil, Puzzle, Redo2, Shapes, Sparkles, Square, Star, Triangle, Undo2, X,
} from 'lucide-react';
import { PageNavigationFooter } from '../components/Pages/PageNavigationFooter';
import { ToolButton } from '../components/Toolbar/ToolButton';
import { isInkTool, useInking } from '../components/Toolbar/useInking';
import { ZoomControls } from '../components/Zoom/ZoomControls';
import { StrokeRenderer } from '../canvas/StrokeRenderer';
import { PenRegistry } from '../drawing/pens';
import { createStrokeObject } from '../models';
import { useWhiteboardStore } from '../store';
import { artToolOf, strokeSize } from '../store/slices/artSlice';
import type { ArtTool, BrushKind, PencilKind, SizedArtTool } from '../store/types';
import type { ShapeType } from '../types';
import { ActivitiesDialog, ActivityPanel, Gallery } from './ActivityPanels';
import { activityOf, PAGE, zoneColours } from './activities';
import { ColourPanel } from './ColourPanel';
import { MorePanel, ReplayPanel, StepsPanel } from './Demonstrate';
import { ART_LAYERS, isLayerHidden, objectsInLayer } from './layers';
import { ReferencePanel } from './ReferencePanel';
import './art-studio.css';

const Crayon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d="M9 9h6v12H9zM9 9l2-5h2l2 5M9 13h6M9 17h6" />
  </svg>
);

const TOOLS: { tool: ArtTool; label: string; icon: React.ReactNode }[] = [
  { tool: 'pencil', label: 'Pencil', icon: <Pencil /> },
  { tool: 'crayon', label: 'Crayon', icon: <Crayon /> },
  { tool: 'brush', label: 'Brush', icon: <Brush /> },
  { tool: 'fill', label: 'Fill', icon: <PaintBucket /> },
  { tool: 'eraser', label: 'Eraser', icon: <Eraser /> },
];

const SHAPES: { shape: ShapeType; label: string; icon: React.ReactNode }[] = [
  { shape: 'circle', label: 'Circle', icon: <Circle /> }, { shape: 'ellipse', label: 'Oval', icon: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="12" rx="10" ry="6" /></svg> },
  { shape: 'rectangle', label: 'Rectangle', icon: <Square /> }, { shape: 'triangle', label: 'Triangle', icon: <Triangle /> }, { shape: 'star', label: 'Star', icon: <Star /> }, { shape: 'diamond', label: 'Diamond', icon: <Diamond /> },
  { shape: 'line', label: 'Line', icon: <Minus /> }, { shape: 'arrow', label: 'Arrow', icon: <ArrowRight /> },
];

const SIZES: Record<SizedArtTool, [string, number][]> = {
  pencil: [['Thin', 2], ['Medium', 4], ['Thick', 8], ['Extra thick', 14]],
  crayon: [['Thin', 12], ['Medium', 20], ['Thick', 32], ['Extra thick', 50]],
  brush: [['Thin', 12], ['Medium', 24], ['Thick', 40], ['Extra thick', 64]],
  eraser: [['Small', 16], ['Medium', 28], ['Large', 48], ['Extra large', 76]],
  shape: [['Thin', 2], ['Medium', 4], ['Thick', 8], ['Extra thick', 14]],
};

const PENCILS: { kind: PencilKind; label: string }[] = [{ kind: 'pencil', label: 'Pencil' }, { kind: 'charcoal', label: 'Charcoal' }];
const BRUSHES: { kind: BrushKind; label: string }[] = [
  { kind: 'brush', label: 'Paint' }, { kind: 'watercolour', label: 'Watercolour' }, { kind: 'spray', label: 'Spray' }, { kind: 'smudge', label: 'Smudge' },
  { kind: 'grass', label: 'Grass' }, { kind: 'flowers', label: 'Flowers' }, { kind: 'stars', label: 'Stars' }, { kind: 'leaves', label: 'Leaves' },
];

/** A real stroke of the tool, so what the teacher sees here is what lands on the page. */
const StrokePreview: React.FC<{ tool: SizedArtTool; size: number; colour: string; pencil: PencilKind; brush: BrushKind }> = ({ tool, size, colour, pencil, brush }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 240, 84);
    const preset = PenRegistry.getOrDefault(tool === 'shape' ? 'fine' : tool === 'pencil' ? pencil : tool === 'brush' ? brush : tool);
    const points = Array.from({ length: 40 }, (_, i) => ({ x: 40 + i * 4.1, y: 42 - Math.sin(i / 39 * Math.PI * 2) * 10, pressure: 0.5 }));
    StrokeRenderer.renderStroke(ctx, {
      ...createStrokeObject({ tool: preset.legacyTool, points, color: colour, width: strokeSize(tool, size, pencil, brush), opacity: 1 }),
      penId: preset.id, penSettings: { ...preset, textureSeed: 7 },
    });
  }, [tool, size, colour, pencil, brush]);
  return <canvas ref={canvas} className="art-preview" width={240} height={84} aria-hidden="true" />;
};

type Open = 'options' | 'layers' | 'more' | null;
type Showing = 'replay' | 'steps' | 'activities' | 'gallery' | null;

export const ArtStudio: React.FC = () => {
  const { toolSettings: settings, artPreferences, chooseArtTool, closeArtStudio, setArtSize, setArtEraser, setArtLayer, setArtKind, setArtOptions,
    updateToolSettings, engine, undo, redo, history } = useWhiteboardStore();
  const objects = useWhiteboardStore((s) => s.document.pages[s.activePageIndex]?.objects) ?? [];
  const [open, setOpen] = useState<Open>(null);
  const [colours, setColours] = useState(false);
  const [reference, setReference] = useState(false);
  const [showing, setShowing] = useState<Showing>(null);
  const pageId = useWhiteboardStore((s) => s.document.pages[s.activePageIndex]?.id);
  const activity = activityOf(objects);
  const { pencilKind, brushKind } = artPreferences;
  const bar = useRef<HTMLDivElement>(null);
  const tool = artToolOf(settings);
  const inking = useInking(isInkTool(settings.tool));
  const art = settings.art ?? { layer: 'outline' as const, erase: 'all' as const };

  // Tapping the page puts options away; the colour and reference panels stay until they are closed.
  useEffect(() => {
    const away = (event: PointerEvent) => { if (!bar.current?.contains(event.target as Node)) setOpen(null); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, []);

  // Each page starts plain: no mirror or steps left over from the last one. Some activities set themselves up.
  useEffect(() => {
    const page = useWhiteboardStore.getState().document.pages.find((one) => one.id === pageId);
    const now = activityOf(page?.objects ?? []);
    const children = (page?.objects.filter((object) => object.artNote === 'divider').length ?? 0) + 1;
    setArtOptions({ symmetry: undefined, step: now === 'shapes' ? 1 : undefined, together: now === 'mural', zones: now === 'mural' ? { width: PAGE.width, colours: zoneColours(children) } : undefined });
    setShowing((was) => was === 'replay' || was === 'steps' ? null : was);
  }, [pageId, setArtOptions]);

  const choose = (next: ArtTool) => {
    // Tapping the tool in hand opens its sizes; choosing another just takes it.
    if (tool === next && next !== 'fill') setOpen(open === 'options' ? null : 'options');
    else { chooseArtTool(next); setOpen(next === 'shape' ? 'options' : null); }
  };
  const sized = tool && tool in SIZES ? tool as SizedArtTool : null;
  const size = sized ? artPreferences.sizes[sized] : 0;

  const hint = tool === 'fill' ? 'Tap inside a closed shape to colour it.'
    : tool === 'eyedropper' ? 'Tap any colour on the page or in the example.'
    : tool === 'select' ? 'Drag the picture, or pull its corners.'
    : tool === 'eraser' && art.soft ? 'Rub gently to make shading lighter. Rub again to lighten more.'
    : tool === 'brush' && brushKind === 'smudge' ? 'Rub over colouring or charcoal to blend it.'
    : art.symmetry ? (art.symmetry.kind === 'mirror' ? 'Draw on one side. The other side draws itself.' : 'Draw in one part. The rest draw themselves.')
    : art.together ? 'Everyone can draw at the same time.'
    : tool === 'eraser' ? (art.erase === 'all' ? 'Rub out lines, or tap a filled colour to lift it off.' : `Rubbing out ${art.erase === 'colour' ? 'colouring' : art.erase === 'teacher' ? 'corrections' : 'outlines'} only.`)
    : art.layer === 'teacher' ? 'Drawing on the corrections layer.'
    : tool === 'crayon' || tool === 'brush' ? 'Your colouring stays under the outlines.'
    : 'Tap a tool again for its sizes.';

  return <>
    {colours && <ColourPanel onClose={() => setColours(false)} />}
    {showing === 'replay' && <ReplayPanel onClose={() => setShowing(null)} />}
    {showing === 'steps' && <StepsPanel onClose={() => setShowing(null)} />}
    {showing === 'activities' && <ActivitiesDialog onClose={() => setShowing(null)} onGallery={() => setShowing('gallery')} />}
    {showing === 'gallery' && <Gallery onClose={() => setShowing(null)} />}
    {activity && showing !== 'gallery' && <ActivityPanel key={pageId} activity={activity} onChoose={() => setShowing('activities')} />}
    {reference && <ReferencePanel onClose={() => setReference(false)} />}
    <div className={`wb-dock wb-ui art-dock${inking ? ' is-inking' : ''}`}>
      <div className="wb-dock-context">
        <div className="wb-page-controls"><PageNavigationFooter /></div>
        <div className="wb-tool-help"><span role="status">{hint}</span></div>
        <ZoomControls />
      </div>
      <div ref={bar} className="art-bar">
        {open === 'options' && sized && <div className="art-pop" role="group" aria-label={`${sized === 'shape' ? 'Shape' : sized} options`}>
          {sized === 'shape' && <div className="art-shapes">
            {SHAPES.map(({ shape: type, label: name, icon }) => <button key={type} type="button" aria-label={name} title={name} aria-pressed={settings.shapeType === type}
              onClick={() => updateToolSettings({ shapeType: type })}>{icon}</button>)}
          </div>}
          {(sized === 'pencil' || sized === 'brush') && <div className="art-kinds" role="group" aria-label={`Kind of ${sized}`}>
            {(sized === 'pencil' ? PENCILS : BRUSHES).map(({ kind, label }) => <button key={kind} type="button" aria-pressed={(sized === 'pencil' ? pencilKind : brushKind) === kind}
              onClick={() => setArtKind(sized === 'pencil' ? { pencil: kind as PencilKind } : { brush: kind as BrushKind })}>{label}</button>)}
          </div>}
          {sized === 'brush' && brushKind === 'smudge' ? <div className="art-eraser-dot"><i style={{ width: size, height: size }} /></div> : sized === 'eraser' ? <div className="art-eraser-dot"><i style={{ width: size, height: size }} /></div>
            : <StrokePreview tool={sized} size={size} colour={settings.color} pencil={pencilKind} brush={brushKind} />}
          <div className="art-sizes">
            {SIZES[sized].map(([name, value]) => <button key={value} type="button" aria-label={name} title={name} aria-pressed={size === value} onClick={() => setArtSize(value)}>
              <i style={{ width: 6 + value / SIZES[sized][3][1] * 26, height: 6 + value / SIZES[sized][3][1] * 26 }} /></button>)}
          </div>
          <input type="range" min={1} max={80} value={size} aria-label="Exact size" onChange={(event) => setArtSize(Number(event.target.value))} />
          {sized === 'eraser' && <>
            <div className="art-tabs" role="group" aria-label="How to rub out">
              <button type="button" aria-pressed={artPreferences.eraserMode === 'area'} onClick={() => setArtEraser({ mode: 'area' })}>Rub a little</button>
              <button type="button" aria-pressed={artPreferences.eraserMode === 'soft'} onClick={() => setArtEraser({ mode: 'soft' })}>Lighten</button>
              <button type="button" aria-pressed={artPreferences.eraserMode === 'stroke'} onClick={() => setArtEraser({ mode: 'stroke' })}>Whole line</button>
            </div>
            <div className="art-tabs" role="group" aria-label="What to rub out">
              {([['all', 'Everything'], ['outline', 'Outlines'], ['colour', 'Colouring'], ['teacher', 'Corrections']] as const).map(([target, name]) => (
                <button key={target} type="button" aria-pressed={art.erase === target} onClick={() => setArtEraser({ target })}>{name}</button>))}
            </div>
          </>}
        </div>}

        {open === 'more' && <MorePanel onReplay={() => { setOpen(null); setShowing('replay'); }} onSteps={() => { setOpen(null); setShowing('steps'); }} />}

        {open === 'layers' && <div className="art-pop art-layers" role="group" aria-label="Layers">
          {ART_LAYERS.map(({ id, name, hint: note }) => {
            const own = objectsInLayer(objects, id), hidden = isLayerHidden(objects, id);
            return <div key={id} className="art-layer" data-active={art.layer === id}>
              <button type="button" className="art-layer-name" disabled={id === 'reference'} aria-pressed={art.layer === id} onClick={() => setArtLayer(id)}>
                <b>{name}{art.layer === id && <Check size={16} aria-hidden="true" />}</b><small>{note}</small></button>
              <button type="button" className="art-layer-eye" disabled={!own.length} aria-label={`${hidden ? 'Show' : 'Hide'} ${name.toLowerCase()}`}
                onClick={() => engine?.changeObjects(own.map((object) => object.id), { visible: hidden }, hidden ? 'Show layer' : 'Hide layer')}>
                {hidden ? <EyeOff size={21} /> : <Eye size={21} />}</button>
            </div>;
          })}
        </div>}

        <div role="toolbar" aria-label="Art Studio tools" className="main-toolbar-strip art-strip">
          {TOOLS.map(({ tool: id, label, icon }) => <ToolButton key={id} icon={icon} label={label} isActive={tool === id} onClick={() => choose(id)} />)}
          <i className="art-divider" />
          <button type="button" className="wb-colour-tool art-colour-button" aria-label="Colour" title="Colour" aria-pressed={colours} onClick={() => setColours(!colours)}>
            <i style={{ backgroundColor: settings.color }} /><span>Colour</span></button>
          <ToolButton icon={<Shapes />} label="Shapes" isActive={tool === 'shape'} onClick={() => choose('shape')} />
          <ToolButton icon={<ImageIcon />} label="Reference" isActive={reference} onClick={() => setReference(!reference)} />
          <ToolButton icon={<Layers />} label="Layers" isActive={open === 'layers'} onClick={() => setOpen(open === 'layers' ? null : 'layers')} />
          <ToolButton icon={<Sparkles />} label="Create" isActive={open === 'more' || Boolean(art.symmetry)} onClick={() => setOpen(open === 'more' ? null : 'more')} />
          <ToolButton icon={<Puzzle />} label="Activities" isActive={showing === 'activities'} onClick={() => { setOpen(null); setShowing('activities'); }} />
          <i className="art-divider" />
          <ToolButton icon={<Undo2 />} label="Undo" isDisabled={!history.canUndo} onClick={undo} />
          <ToolButton icon={<Redo2 />} label="Redo" isDisabled={!history.canRedo} onClick={redo} />
          <ToolButton icon={<X />} label="Close" onClick={closeArtStudio} />
        </div>
      </div>
    </div>
  </>;
};
