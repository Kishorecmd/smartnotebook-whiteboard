import React from 'react';
import { MainToolbar } from './MainToolbar';
import { AutoGroupingControl } from './AutoGroupingControl';
import { PageNavigationFooter } from '../Pages/PageNavigationFooter';
import { ZoomControls } from '../Zoom/ZoomControls';
import { useWhiteboardStore } from '../../store';
import { Palette } from 'lucide-react';
import { isInkTool, useInking } from './useInking';

export const BottomDock: React.FC = () => {
  const { childFriendlyMode, isPresenterMode, toolSettings, togglePageDrawer } = useWhiteboardStore();
  const magic = toolSettings.tool === 'pen' && toolSettings.activePenId === 'magic';
  const drawing = !magic && ['pen', 'pencil', 'brush', 'crayon', 'marker'].includes(toolSettings.tool);
  // While ink is going down the dock steps aside, so writing near the bottom of a
  // big board is never hidden behind it and a resting palm cannot press its buttons.
  const inking = useInking(isInkTool(toolSettings.tool));
  if (childFriendlyMode || isPresenterMode) return null;
  const focus = toolSettings.magicPenMode === 'spotlight' || toolSettings.magicPenMode === 'magnifier';
  const hint = magic && focus ? 'Drag to move it. Choose another pen or tool to close it.'
    : magic && toolSettings.magicPenMode === 'auto' ? 'Draw a circle or box, then hold still. Tap inside to close.'
    : magic ? (toolSettings.magicPenDuration > 0 ? 'This ink fades by itself.' : 'This ink stays on the page.')
    : toolSettings.tool === 'select' ? 'Tap an object, or drag around several.'
    : toolSettings.tool === 'pan' ? 'Drag to move around your page.'
    : toolSettings.tool === 'text' ? 'Tap anywhere on the page to type.'
    : toolSettings.tool === 'shape' ? 'Choose a shape, then drag to draw it.'
    : toolSettings.tool === 'eraser' ? 'Drag over the writing you want to erase.'
    : toolSettings.tool === 'laser' ? 'Draw a temporary pointer. It fades automatically.'
    : toolSettings.tool === 'spotlight' || toolSettings.tool === 'magic_pen' ? 'Drag to move the focus. Choose Select to close it.'
    : 'Tap a tool to begin.';
  return <div className={`wb-dock wb-ui${inking ? ' is-inking' : ''}`}>
    <div className="wb-dock-context">
      <div className="wb-page-controls"><PageNavigationFooter /><button className="wb-background-button" title="Page background and paper styles" aria-label="Page background" onClick={togglePageDrawer}><Palette size={16} /><span>Background</span></button></div>
      <div className="wb-tool-help">{drawing ? <AutoGroupingControl /> : <span>{hint}</span>}</div>
      <ZoomControls />
    </div>
    <MainToolbar />
  </div>;
};
