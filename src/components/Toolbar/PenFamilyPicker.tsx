import React from 'react';
import { useWhiteboardStore } from '../../store';
import { PenRegistry } from '../../drawing/pens';

export const PenFamilyPicker: React.FC<{ onChoose: () => void }> = ({ onChoose }) => {
  const activeId = useWhiteboardStore(s => s.toolSettings.activePenId);
  const setActivePen = useWhiteboardStore(s => s.setActivePen);
  const childMode = useWhiteboardStore(s => s.childFriendlyMode);

  return (
    <div className="cp-types" role="group" aria-label="Pen types">
      {PenRegistry.getForMode(childMode).map(pen => (
        <button key={pen.id} type="button" aria-pressed={activeId === pen.id}
          onClick={() => { setActivePen(pen.id); onChoose(); }}>
          <span aria-hidden="true">{pen.icon}</span>{pen.name}
        </button>
      ))}
    </div>
  );
};
