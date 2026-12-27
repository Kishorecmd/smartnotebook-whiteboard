import React from 'react';
import { X } from 'lucide-react';
import { ColorPalette } from './ColorPalette';
import { InsertMediaPanel, type InsertChoice } from './InsertMediaPanel';
import { StrokeWidthPicker } from './StrokeWidthPicker';
import { ShapePicker } from './ShapePicker';
import { TextPicker } from './TextPicker';
import './compact-pens.css';
import { PenContextBar } from './PenContextBar';
import { useWhiteboardStore } from '../../store';
import { drawingColour } from '../../store/slices/toolSlice';

export type PopoverType = 'none' | 'color' | 'width' | 'shape' | 'text' | 'media' | 'pens' | 'eraser';

const TITLES: Record<Exclude<PopoverType, 'none'>, string> = {
  color: 'Colour', width: 'Marker', shape: 'Shapes', text: 'Text', media: 'Add to the board', pens: 'Pens', eraser: 'Eraser',
};

interface ContextToolbarProps {
  activePopover: PopoverType;
  onClose: () => void;
  onMediaInsert: (kind: InsertChoice) => void;
}

export const ContextToolbar: React.FC<ContextToolbarProps> = ({ activePopover, onClose, onMediaInsert }) => {
  const { toolSettings, updateToolSettings, setTool, setPenColor } = useWhiteboardStore();

  if (activePopover === 'none') return null;
  if (activePopover === 'pens') return (
    <div className="context-toolbar-popover compact-pens fixed z-40 pointer-events-auto" role="group" aria-label="Pens">
      <PenContextBar onClose={onClose} />
    </div>
  );

  return (
    <div
      data-panel={activePopover}
      className="context-toolbar-popover scrollbar-none fixed left-1/2 z-40 animate-fade-in pointer-events-auto"
    >
      {activePopover !== 'shape' && <div className="wb-pop-head">
        <span>{TITLES[activePopover]}</span>
        <button type="button" onClick={onClose} className="context-toolbar-close" aria-label="Close tool options" title="Close tool options">
          <X className="h-5 w-5" />
        </button>
      </div>}
      {activePopover === 'color' && (
        <ColorPalette
          selectedColor={drawingColour(toolSettings)}
          onSelectColor={(color) => {
            updateToolSettings({ color, textColor: color });
            // Each pen remembers its own colour, so the pen has to be told as well.
            if (['pen', 'eraser', 'pan'].includes(toolSettings.tool)) setPenColor(color);
            if (toolSettings.tool === 'eraser' || toolSettings.tool === 'pan') {
              setTool('pen');
            }
          }}
        />
      )}

      {activePopover === 'shape' && (
        <ShapePicker
          onClose={onClose}
          currentShape={toolSettings.shapeType || 'rectangle'}
          currentColor={toolSettings.color}
          fillColor={toolSettings.shapeFillColor || 'transparent'}
          strokeStyle={toolSettings.shapeStrokeStyle || 'solid'}
          strokeWidth={toolSettings.shapeStrokeWidth || 3}
          onSelectShape={(shapeType) => {
            updateToolSettings({ shapeType });
            if (toolSettings.tool !== 'shape') setTool('shape');
          }}
          onSelectStrokeColor={(color) => updateToolSettings({ color })}
          onSelectFillColor={(shapeFillColor) => updateToolSettings({ shapeFillColor })}
          onSelectStrokeStyle={(shapeStrokeStyle) => updateToolSettings({ shapeStrokeStyle })}
          onSelectStrokeWidth={(shapeStrokeWidth) => updateToolSettings({ shapeStrokeWidth })}
        />
      )}

      {activePopover === 'text' && (
        <TextPicker
          fontSize={toolSettings.textFontSize || 28}
          fontFamily={toolSettings.textFontFamily || 'Inter, sans-serif'}
          fontWeight={toolSettings.textFontWeight || 'normal'}
          fontStyle={toolSettings.textFontStyle || 'normal'}
          underline={toolSettings.textUnderline || false}
          textAlign={toolSettings.textAlign || 'left'}
          textColor={toolSettings.textColor || toolSettings.color || '#0f172a'}
          onChangeFontSize={(textFontSize) => updateToolSettings({ textFontSize })}
          onChangeFontFamily={(textFontFamily) => updateToolSettings({ textFontFamily })}
          onChangeFontWeight={(textFontWeight) => updateToolSettings({ textFontWeight })}
          onChangeFontStyle={(textFontStyle) => updateToolSettings({ textFontStyle })}
          onChangeUnderline={(textUnderline) => updateToolSettings({ textUnderline })}
          onChangeTextAlign={(textAlign) => updateToolSettings({ textAlign })}
          onChangeTextColor={(textColor) => updateToolSettings({ textColor, color: textColor })}
        />
      )}

      {activePopover === 'eraser' && (
        <StrokeWidthPicker
          tool={'eraser'}
          penWidth={toolSettings.penWidth}
          markerWidth={toolSettings.markerWidth}
          eraserWidth={toolSettings.eraserWidth}
          eraserMode={toolSettings.eraserMode}
          currentColor={toolSettings.color}
          onChangeWidth={(width) => updateToolSettings({ eraserWidth: width })}
          onChangeEraserMode={(eraserMode) => {
            updateToolSettings({ eraserMode });
            if (toolSettings.tool !== 'eraser') setTool('eraser');
          }}
        />
      )}

      {activePopover === 'width' && toolSettings.tool === 'marker' && (
        <StrokeWidthPicker
          tool={'marker'}
          penWidth={toolSettings.penWidth}
          markerWidth={toolSettings.markerWidth}
          eraserWidth={toolSettings.eraserWidth}
          eraserMode={toolSettings.eraserMode}
          currentColor={toolSettings.color}
          onChangeWidth={(width) => updateToolSettings({ markerWidth: width })}
          onChangeEraserMode={() => {}}
        />
      )}

      {activePopover === 'media' && (
        <InsertMediaPanel onInsert={(kind) => onMediaInsert(kind)} />
      )}
    </div>
  );
};
