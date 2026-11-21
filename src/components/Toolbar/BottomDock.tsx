import React, { useEffect, useRef, useState } from 'react';
import { MainToolbar } from './MainToolbar';
import { AutoGroupingControl } from './AutoGroupingControl';
import { PageNavigationFooter } from '../Pages/PageNavigationFooter';
import { ZoomControls } from '../Zoom/ZoomControls';
import { useWhiteboardStore } from '../../store';
import { Palette } from 'lucide-react';

export const BottomDock: React.FC = () => {
  const { childFriendlyMode, isPresenterMode, toolSettings, togglePageDrawer } = useWhiteboardStore();
  const drawing = ['pen', 'pencil', 'brush', 'crayon', 'marker'].includes(toolSettings.tool);
  // While ink is going down the dock steps aside, so writing near the bottom of a
  // big board is never hidden behind it and a resting palm cannot press its buttons.
  const inks = drawing || toolSettings.tool === 'eraser';
  const [inking, setInking] = useState(false);
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!inks) { setInking(false); return; }
    const down = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('canvas')) return;
      clearTimeout(release.current);
      setInking(true);
    };
    // A beat after the pen lifts, so the next stroke of a word does not make the dock flicker.
    const up = () => { clearTimeout(release.current); release.current = setTimeout(() => setInking(false), 450); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      clearTimeout(release.current);
    };
  }, [inks]);
  if (childFriendlyMode || isPresenterMode) return null;
  const hint = toolSettings.tool === 'select' ? 'Click an object, or drag around several to select.'
    : toolSettings.tool === 'pan' ? 'Drag to move around your page.'
    : toolSettings.tool === 'text' ? 'Click anywhere on the page to type.'
    : toolSettings.tool === 'shape' ? 'Choose a shape, then drag to draw it.'
    : toolSettings.tool === 'eraser' ? 'Drag over the writing you want to erase.'
    : toolSettings.tool === 'laser' ? 'Draw a temporary pointer. It fades automatically.'
    : toolSettings.tool === 'spotlight' || toolSettings.tool === 'magic_pen' ? 'Drag to move the focus. Choose Select to close it.'
    : 'Make room for your next idea.';
  return <div className={`wb-dock wb-ui${inking ? ' is-inking' : ''}`}>
    <div className="wb-dock-context">
      <div className="wb-page-controls"><PageNavigationFooter /><button className="wb-background-button" title="Page background and paper styles" aria-label="Page background" onClick={togglePageDrawer}><Palette size={16} /><span>Background</span></button></div>
      <div className="wb-tool-help">{drawing ? <AutoGroupingControl /> : <span>{hint}</span>}</div>
      <ZoomControls />
    </div>
    <MainToolbar />
    <div className="wb-dock-caption">YOUR SPACE TO THINK, WRITE & DISCOVER</div>
  </div>;
};
