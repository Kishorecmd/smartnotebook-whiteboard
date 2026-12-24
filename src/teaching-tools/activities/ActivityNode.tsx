import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Move, Pencil, Play } from 'lucide-react';
import type { TeachingToolObject } from '../../types';
import { useWhiteboardStore } from '../../store';
import { lmsModeFromLocation } from '../../lms/bridge';
import { ActivityEditor } from './ActivityEditor';
import { DragDrop } from './DragDrop';
import { FlashCards } from './FlashCards';
import { LetterTracing } from './LetterTracing';
import { DRAG_DROP_ID, FLASH_ID, readDragDrop, readFlash, readTracing, SIZE } from './model';
import { stopClip } from './sound';
import './activities.css';

const Body = React.memo<{ toolId: string; toolData: Record<string, any> }>(({ toolId, toolData }) => {
  const tracing = useMemo(() => readTracing(toolData), [toolData]), dragDrop = useMemo(() => readDragDrop(toolData), [toolData]), flash = useMemo(() => readFlash(toolData), [toolData]);
  if (toolId === FLASH_ID) return <FlashCards data={flash} />;
  return toolId === DRAG_DROP_ID ? <DragDrop data={dragDrop} /> : <LetterTracing data={tracing} />;
});

/**
 * An activity on the board. It is ready to use with a finger whatever tool is picked. Selecting it (Move)
 * hands touches back to the canvas, so it is moved, resized and deleted like any other object.
 */
export const ActivityNode: React.FC<{ object: TeachingToolObject }> = ({ object }) => {
  const engine = useWhiteboardStore((state) => state.engine);
  const presenting = useWhiteboardStore((state) => state.isPresenterMode);
  const selected = useWhiteboardStore((state) => state.toolSettings.tool === 'select' && state.selectedIds.includes(object.id));
  const [editing, setEditing] = useState(false);
  // A saved change, or opening the board again, starts the activity afresh; moving it does not.
  const seen = useRef({ data: object.toolData, round: 0 });
  if (seen.current.data !== object.toolData) seen.current = { data: object.toolData, round: seen.current.round + 1 };
  useEffect(() => stopClip, []);
  const teacher = lmsModeFromLocation() !== 'view' && !presenting && !object.locked;
  const select = () => { useWhiteboardStore.getState().setTool('select'); engine?.setSelectedIds([object.id]); };

  return <div className="act-node" data-activity={object.toolId} style={{ left: object.x, top: object.y, width: object.width, height: object.height, transform: `rotate(${object.rotation || 0}rad)`, pointerEvents: selected ? 'none' : 'auto' }}
    onContextMenu={(event) => event.preventDefault()} onKeyDown={(event) => event.stopPropagation()}>
    <Body key={seen.current.round} toolId={object.toolId} toolData={object.toolData} />
    {teacher && <div className={`act-tools${selected ? ' act-tools-on' : ''}`} style={{ fontSize: Math.max(9, (object.width / SIZE.width) * 15) }}>
      {selected
        ? <button type="button" onClick={() => engine?.setSelectedIds([])}><Play size="1.2em" />Use</button>
        : <button type="button" onClick={select} title="Move, resize or delete this activity"><Move size="1.2em" />Move</button>}
      <button type="button" onClick={() => setEditing(true)}><Pencil size="1.2em" />Edit</button>
    </div>}
    {editing && createPortal(<ActivityEditor toolId={object.toolId} toolData={object.toolData} onClose={() => setEditing(false)}
      onSave={(toolData) => { setEditing(false); engine?.getObjectManager().updateObject(object.id, { toolData } as Partial<TeachingToolObject>); }} />, document.body)}
  </div>;
};
