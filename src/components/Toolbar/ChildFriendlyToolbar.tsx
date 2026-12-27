import React from 'react';
import { Eraser, Redo2, Undo2 } from 'lucide-react';
import { useWhiteboardStore } from '../../store';
import { PenRegistry } from '../../drawing/pens';
import { isInkTool, useInking } from './useInking';

const COLOURS = [
  { name: 'Red', value: '#ef4444' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Yellow', value: '#eab308' },
  { name: 'Green', value: '#22c55e' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Black', value: '#000000' },
];

export const ChildFriendlyToolbar: React.FC = () => {
  const { toolSettings, setTool, setPenColor, undo, redo, history, setActivePen } = useWhiteboardStore();
  const inking = useInking(isInkTool(toolSettings.tool));
  // Child mode offers the gentler pens only, chosen through the same registry the teacher selector uses.
  const pens = PenRegistry.getForMode(true);
  const drawing = toolSettings.tool === 'pen';
  const colour = toolSettings.penColorOverride || PenRegistry.getOrDefault(toolSettings.activePenId).color || toolSettings.color;

  return (
    <div role="toolbar" aria-label="Drawing" className={`wb-kids${inking ? ' is-inking' : ''}`}>
      <div>
        {pens.map((pen) => (
          <button key={pen.id} type="button" className="wb-kids-pen" aria-label={pen.name} aria-pressed={drawing && toolSettings.activePenId === pen.id} onClick={() => setActivePen(pen.id)}>
            <span>{pen.icon}</span><span>{pen.name}</span>
          </button>
        ))}
        <button type="button" className="wb-kids-pen" aria-label="Eraser" aria-pressed={toolSettings.tool === 'eraser'} onClick={() => setTool('eraser')}><Eraser size={26} /><span>Eraser</span></button>
      </div>
      <div>
        {COLOURS.map(({ name, value }) => (
          <button key={value} type="button" className="wb-kids-colour" aria-label={name} aria-pressed={colour.toLowerCase() === value} style={{ backgroundColor: value }}
            onClick={() => { setPenColor(value); if (!drawing) setTool('pen'); }} />
        ))}
      </div>
      <div>
        <button type="button" className="wb-kids-pen" aria-label="Undo" disabled={!history.canUndo} onClick={undo}><Undo2 size={26} /><span>Undo</span></button>
        <button type="button" className="wb-kids-pen" aria-label="Redo" disabled={!history.canRedo} onClick={redo}><Redo2 size={26} /><span>Redo</span></button>
      </div>
    </div>
  );
};
