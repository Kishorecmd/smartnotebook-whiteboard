import React from 'react';
import { ChevronLeft, ChevronRight, Eraser, Flashlight, Highlighter, MousePointer2, PenTool, Undo2, Wand2, X } from 'lucide-react';
import { useWhiteboardStore } from '../../store';
import type { ToolType } from '../../types';
import { isInkTool, useInking } from './useInking';

const TOOLS: { tool: ToolType; label: string; icon: typeof PenTool; wide?: boolean }[] = [
  { tool: 'select', label: 'Select', icon: MousePointer2 },
  { tool: 'pen', label: 'Pen', icon: PenTool },
  { tool: 'marker', label: 'Marker', icon: Highlighter, wide: true },
  { tool: 'eraser', label: 'Eraser', icon: Eraser },
  { tool: 'laser', label: 'Laser pointer', icon: Wand2 },
  { tool: 'spotlight', label: 'Spotlight', icon: Flashlight, wide: true },
];

export const PresenterToolbar: React.FC = () => {
  const { toolSettings, setTool, activateLastPen, undo, history, activePageIndex, document: board, setActivePageIndex, setPresenterMode } = useWhiteboardStore();
  const inking = useInking(isInkTool(toolSettings.tool));
  const pages = board.pages.length;

  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch((err) => console.warn('Could not exit fullscreen:', err));
    setPresenterMode(false);
  };

  return (
    <div role="toolbar" aria-label="Presentation" className={`wb-present-bar${inking ? ' is-inking' : ''}`}>
      <button type="button" aria-label="Previous page" title="Previous page (Left arrow)" disabled={activePageIndex === 0} onClick={() => setActivePageIndex(activePageIndex - 1)}><ChevronLeft size={24} /></button>
      <span className="wb-present-page">{activePageIndex + 1} / {pages}</span>
      <button type="button" aria-label="Next page" title="Next page (Right arrow)" disabled={activePageIndex >= pages - 1} onClick={() => setActivePageIndex(activePageIndex + 1)}><ChevronRight size={24} /></button>
      <i />
      {TOOLS.map(({ tool, label, icon: Icon, wide }) => (
        <button key={tool} type="button" className={wide ? 'wb-present-wide' : undefined} aria-label={label} title={label} aria-pressed={toolSettings.tool === tool}
          onClick={() => (tool === 'pen' ? activateLastPen() : setTool(tool))}><Icon size={22} /></button>
      ))}
      <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={undo}><Undo2 size={22} /></button>
      <i />
      <button type="button" className="wb-present-exit" aria-label="Stop presenting" title="Stop presenting (Esc)" onClick={exit}><X size={24} /></button>
    </div>
  );
};
