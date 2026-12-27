import React from 'react';
import {
  Square, X,
  Circle,
  Triangle,
  Minus,
  ArrowRight,
  Star,
  Diamond,
  Ban,
  RectangleHorizontal,
} from 'lucide-react';
import { ShapeType, StrokeStyle } from '../../types';

import './compact-shapes.css';

interface ShapePickerProps {
  onClose: () => void;
  currentShape: ShapeType;
  currentColor: string;
  fillColor: string;
  strokeStyle: StrokeStyle;
  strokeWidth: number;
  onSelectShape: (shape: ShapeType) => void;
  onSelectStrokeColor: (color: string) => void;
  onSelectFillColor: (color: string) => void;
  onSelectStrokeStyle: (style: StrokeStyle) => void;
  onSelectStrokeWidth: (width: number) => void;
}

const SHAPES: { type: ShapeType; label: string; icon: React.ReactNode }[] = [
  { type: 'rectangle', label: 'Rectangle', icon: <Square className="w-5 h-5" /> },
  { type: 'rounded-rectangle', label: 'Rounded', icon: <RectangleHorizontal className="w-5 h-5" /> },
  { type: 'circle', label: 'Circle', icon: <Circle className="w-5 h-5" /> },
  { type: 'ellipse', label: 'Oval', icon: <svg width="23" height="20" viewBox="0 0 24 20"><ellipse cx="12" cy="10" rx="10" ry="6" fill="none" stroke="currentColor" strokeWidth="2" /></svg> },
  { type: 'triangle', label: 'Triangle', icon: <Triangle className="w-5 h-5" /> },
  { type: 'line', label: 'Line', icon: <Minus className="w-5 h-5" /> },
  { type: 'arrow', label: 'Arrow', icon: <ArrowRight className="w-5 h-5" /> },
  { type: 'star', label: 'Star', icon: <Star className="w-5 h-5" /> },
  { type: 'diamond', label: 'Diamond', icon: <Diamond className="w-5 h-5" /> },
];

const FILL_PALETTE = [
  { name: 'None', value: 'transparent' },
  { name: 'White', value: '#ffffff' },
  { name: 'Light Slate', value: '#f1f5f9' },
  { name: 'Sky Blue', value: '#bae6fd' },
  { name: 'Emerald Green', value: '#a7f3d0' },
  { name: 'Amber Yellow', value: '#fde68a' },
  { name: 'Rose Pink', value: '#fecdd3' },
  { name: 'Purple', value: '#e9d5ff' },
  { name: 'Dark Slate', value: '#1e293b' },
];

const STROKE_WIDTHS = [2, 3, 5, 8, 12];

const STROKE_STYLES: { type: StrokeStyle; label: string; dashClass: string }[] = [
  { type: 'solid', label: 'Solid', dashClass: 'border-solid' },
  { type: 'dashed', label: 'Dashed', dashClass: 'border-dashed' },
  { type: 'dotted', label: 'Dotted', dashClass: 'border-dotted' },
];

export const ShapePicker: React.FC<ShapePickerProps> = ({
  currentShape, currentColor, onClose, onSelectStrokeColor,
  fillColor,
  strokeStyle,
  strokeWidth,
  onSelectShape,
  onSelectFillColor,
  onSelectStrokeStyle,
  onSelectStrokeWidth,
}) => {
  const [panel, setPanel] = React.useState<'Shapes' | 'Fill' | 'Border'>('Shapes');
  const openLine = currentShape === 'line' || currentShape === 'arrow';
  return (
    <div className="shape-box">
      <div className="shape-nav">
        {(['Shapes', 'Fill', 'Border'] as const).map(label => (
          <button type="button" key={label} aria-pressed={panel === label}
            disabled={label === 'Fill' && openLine} onClick={() => setPanel(label)}>
            {label === 'Fill' && (fillColor === 'transparent' ? <Ban size={15} /> :
              <i style={{background:fillColor}} />)}
            {label === 'Border' && <i style={{background:currentColor}} />}
            {label}
          </button>
        ))}
        <button type="button" aria-label="Close tool options" className="context-toolbar-close" onClick={onClose}><X size={18} /></button>
      </div>
      {panel === 'Shapes' && <div className="shape-grid" role="group" aria-label="Choose shape">
        {SHAPES.map(item => (
          <button type="button" key={item.type} aria-pressed={currentShape === item.type}
            onClick={() => onSelectShape(item.type)}>{item.icon}{item.label}</button>
        ))}
      </div>}
      {panel === 'Fill' && <div className="shape-grid" role="group" aria-label="Fill colours">
        {FILL_PALETTE.map(c => (
          <button key={c.value} type="button" title={c.name} aria-label={c.name}
            aria-pressed={fillColor === c.value} onClick={() => onSelectFillColor(c.value)}>
            {c.value === 'transparent' ? <Ban size={22} /> : <i style={{background:c.value}} />}
          </button>
        ))}
        <label title="Custom fill"><input type="color" aria-label="Custom fill"
          value={fillColor === 'transparent' ? '#ffffff' : fillColor}
          onChange={e => onSelectFillColor(e.target.value)} />Custom</label>
      </div>}
      {panel === 'Border' && <div className="shape-border">
        <div role="group" aria-label="Border style">
          <label title="Border colour"><input type="color" aria-label="Border colour" value={currentColor}
            onChange={e => onSelectStrokeColor(e.target.value)} />Colour</label>
          {STROKE_STYLES.map(st => <button key={st.type} type="button" aria-pressed={strokeStyle === st.type}
            onClick={() => onSelectStrokeStyle(st.type)}>
            <span style={{borderTop: '3px ' + st.type + ' currentColor',width:32}} />{st.label}
          </button>)}
        </div>
        <div role="group" aria-label="Border width">
          {STROKE_WIDTHS.map(w => <button key={w} type="button" aria-pressed={strokeWidth === w}
            onClick={() => onSelectStrokeWidth(w)}>{w} px</button>)}
        </div>
      </div>}
    </div>
  );
};
