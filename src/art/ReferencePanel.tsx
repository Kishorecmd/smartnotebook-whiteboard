import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, ImagePlus, Lock, Move, PanelLeft, PencilLine, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { AssetManager } from '../assets/AssetManager';
import { FileImportService } from '../services';
import { useWhiteboardStore } from '../store';
import { artToolOf } from '../store/slices/artSlice';
import type { ImageObject, WhiteboardObject } from '../types';
import { visibleWorldBox } from '../utils';
import { FloatingPanel } from './FloatingPanel';
import { isPaintFill, isPanelPicture } from './layers';

const FADE = 0.35;
const isTracing = (object: WhiteboardObject): object is ImageObject =>
  object.type === 'image' && object.artLayer === 'reference' && !isPanelPicture(object);

const choosePicture = (): Promise<File | null> => new Promise((resolve) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => resolve(input.files?.[0] ?? null);
  input.addEventListener('cancel', () => resolve(null), { once: true });
  input.click();
});

/** The example, big enough for a class to see. With the colour picker in hand, a tap takes the colour under it. */
const Example: React.FC<{ picture: ImageObject; width: number }> = ({ picture, width }) => {
  const picking = useWhiteboardStore((s) => artToolOf(s.toolSettings) === 'eyedropper');
  const takeArtColour = useWhiteboardStore((s) => s.takeArtColour);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null, gone = false;
    if (picture.assetId) void AssetManager.getImageUrl(picture.assetId).then((next) => {
      if (gone) { if (next) URL.revokeObjectURL(next); return; }
      made = next;
      setUrl(next);
    });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [picture.assetId]);
  const source = picture.assetId ? url : picture.dataUrl || picture.src;
  if (!source) return <p>Opening the picture…</p>;

  const pick = (event: React.MouseEvent<HTMLImageElement>) => {
    if (!picking) return;
    const image = event.currentTarget, box = image.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image, -Math.floor((event.clientX - box.left) / box.width * image.naturalWidth),
      -Math.floor((event.clientY - box.top) / box.height * image.naturalHeight));
    try {
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      if (a) takeArtColour(`#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`);
    } catch { /* A picture kept on another site cannot be read. */ }
  };
  return <img className="art-example" src={source} alt="Example to draw from" draggable={false} style={{ width, cursor: picking ? 'crosshair' : undefined }} onClick={pick} />;
};

export const ReferencePanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const engine = useWhiteboardStore((s) => s.engine);
  const objects = useWhiteboardStore((s) => s.document.pages[s.activePageIndex]?.objects) ?? [];
  const chooseArtTool = useWhiteboardStore((s) => s.chooseArtTool);
  const showToast = useWhiteboardStore((s) => s.showToast);
  const [width, setWidth] = useState(260);
  const [busy, setBusy] = useState(false);
  const example = objects.find(isPanelPicture) as ImageObject | undefined;
  const tracing = objects.find(isTracing);
  // A picture already on the page, as in many lessons, can be traced without finding the file again.
  const onPage = objects.filter((object): object is ImageObject =>
    object.type === 'image' && object.visible && !object.artLayer && !isPaintFill(object) && !isPanelPicture(object))
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];

  const fadeFrom = useRef<number | null>(null);

  const add = async (place: 'beside' | 'under') => {
    if (!engine) return;
    const file = await choosePicture();
    if (!file) return;
    const page = useWhiteboardStore.getState().activePageIndex;
    setBusy(true);
    try {
      const board = engine.getCanvas().getBoundingClientRect();
      const view = engine.getTransformer();
      const picture = await FileImportService.importImageBlob(file, view.screenToWorld({ x: board.width / 2, y: board.height / 2 }),
        visibleWorldBox(view.getZoom(), board.width, board.height));
      if (useWhiteboardStore.getState().activePageIndex !== page) { showToast('The page was turned, so the picture was not added.'); return; }
      engine.addObject(place === 'beside'
        ? { ...picture, artLayer: 'reference', visible: false, locked: true, metadata: { ...picture.metadata, artPanel: true } }
        : { ...picture, artLayer: 'reference', opacity: FADE, locked: true });
    } catch {
      showToast('That picture could not be opened. Try a PNG or JPEG.');
    } finally {
      setBusy(false);
    }
  };

  /** Moves a picture between the panel and the page, under everything already drawn. */
  const turnInto = (picture: ImageObject, place: 'beside' | 'under') => {
    if (!engine) return;
    const { artPanel: _, ...metadata } = picture.metadata ?? {};
    const common = { ...picture, artLayer: 'reference' as const, locked: true };
    if (place === 'beside') engine.placeOnLayer({ ...common, visible: false, opacity: undefined, metadata: { ...metadata, artPanel: true } }, 'Show beside the drawing');
    else engine.placeOnLayer({ ...common, visible: true, opacity: FADE, metadata }, 'Trace picture');
  };

  const fade = (value: number) => {
    if (!engine || !tracing) return;
    fadeFrom.current ??= tracing.opacity ?? 1;
    engine.updateObjectsSilently([{ ...tracing, opacity: value }]);
    setFadeShown(value);
  };
  const [fadeShown, setFadeShown] = useState<number | null>(null);
  /** One undo step for the whole slide, back to where it began. */
  const fadeDone = () => {
    if (!engine || !tracing || fadeFrom.current === null || fadeShown === null) return;
    engine.updateObjectsSilently([{ ...tracing, opacity: fadeFrom.current }]);
    engine.changeObjects([tracing.id], { opacity: fadeShown } as Partial<ImageObject>, 'Fade picture');
    fadeFrom.current = null;
    setFadeShown(null);
  };

  const unlock = () => {
    if (!engine || !tracing) return;
    if (tracing.locked) {
      engine.changeObjects([tracing.id], { locked: false }, 'Move picture');
      chooseArtTool('select');
      engine.setSelectedIds([tracing.id]);
    } else {
      engine.changeObjects([tracing.id], { locked: true }, 'Lock picture');
      chooseArtTool('pencil');
    }
  };

  const strength = fadeShown ?? tracing?.opacity ?? 1;
  return (
    <FloatingPanel title="Reference" className="art-reference" onClose={onClose}>
      {example && <section>
        <Example picture={example} width={width} />
        <div className="art-row">
          <button type="button" aria-label="Smaller example" disabled={width <= 180} onClick={() => setWidth(width - 80)}><ZoomOut size={19} /></button>
          <button type="button" aria-label="Bigger example" disabled={width >= 500} onClick={() => setWidth(width + 80)}><ZoomIn size={19} /></button>
          {!tracing && <button type="button" onClick={() => turnInto(example, 'under')}><PencilLine size={18} />Trace it</button>}
          <button type="button" aria-label="Remove example" onClick={() => engine?.deleteObject(example.id)}><Trash2 size={18} /></button>
        </div>
      </section>}

      {tracing && <section>
        <h3>Tracing picture</h3>
        <label className="art-slider">Faint<input type="range" min={5} max={100} value={Math.round(strength * 100)} aria-label="How strongly the picture shows"
          onChange={(event) => fade(Number(event.target.value) / 100)} onPointerUp={fadeDone} onKeyUp={fadeDone} onBlur={fadeDone} />Clear</label>
        <div className="art-row">
          <button type="button" aria-pressed={!tracing.visible} onClick={() => engine?.changeObjects([tracing.id], { visible: !tracing.visible }, tracing.visible ? 'Hide picture' : 'Show picture')}>
            {tracing.visible ? <><EyeOff size={18} />Hide</> : <><Eye size={18} />Show</>}</button>
          <button type="button" aria-pressed={!tracing.locked} disabled={!tracing.visible} onClick={unlock}>{tracing.locked ? <><Move size={18} />Move</> : <><Lock size={18} />Lock</>}</button>
          {!example && <button type="button" onClick={() => turnInto(tracing, 'beside')}><PanelLeft size={18} />Beside</button>}
          <button type="button" aria-label="Remove tracing picture" onClick={() => engine?.deleteObject(tracing.id)}><Trash2 size={18} /></button>
        </div>
      </section>}

      <section className="art-add">
        {!example && !tracing && <p>Show a picture beside the drawing to copy, or put a faded one under it to trace.</p>}
        {!example && <button type="button" disabled={busy} onClick={() => void add('beside')}><ImagePlus size={20} />Show a picture beside</button>}
        {!tracing && <button type="button" disabled={busy} onClick={() => void add('under')}><PencilLine size={20} />Trace a new picture</button>}
        {!tracing && onPage && <button type="button" onClick={() => turnInto(onPage, 'under')}><PencilLine size={20} />Trace the picture on this page</button>}
      </section>
    </FloatingPanel>
  );
};
