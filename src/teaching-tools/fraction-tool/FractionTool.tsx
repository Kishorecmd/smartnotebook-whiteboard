import { compareParts } from '../maths';
import React, { useState } from 'react';
import { PieChart, Plus, Minus } from 'lucide-react';
import { TeachingToolRegistry } from '../TeachingToolRegistry';
import { DraggableOverlay } from '../components/DraggableOverlay';
import { LabLink } from '../../maths-lab/register';

export const FractionTool: React.FC = () => {
  const [denominator, setDenominator] = useState(4);
  const [numerator, setNumerator] = useState(1);

  const [compare, setCompare] = useState(false);
  const [other, setOther] = useState([2, 8]);
  const relation = compareParts(numerator, denominator, other[0], other[1]);
  const chart = (n: number, d: number, second: boolean) => {
    const change = (next: number, parts: number) => {
      const shaded = Math.min(next, parts);
      if (second) setOther([shaded, parts]);
      else { setNumerator(shaded); setDenominator(parts); }
    };
    const control = (top: boolean) => {
      const value = top ? n : d;
      const name = (second ? 'second ' : '') + (top ? 'numerator' : 'denominator');
      const adjust = (delta: number) => top ? change(n + delta, d) : change(n, d + delta);
      return <div className="flex items-center justify-center gap-1">
        <button aria-label={'Decrease ' + name} disabled={value === (top ? 0 : 1)} onClick={() => adjust(-1)} style={btnStyle}><Minus size={16}/></button>
        <strong className="w-8 text-center text-xl">{value}</strong>
        <button aria-label={'Increase ' + name} disabled={value === (top ? d : 24)} onClick={() => adjust(1)} style={btnStyle}><Plus size={16}/></button>
      </div>;
    };
    return <div className="flex flex-col items-center gap-2">
      <svg role="img" aria-label={n + ' of ' + d + ' parts shaded'} width={compare ? '100%' : 190}
        style={{maxWidth: compare ? 150 : 190}} viewBox="-2 -2 204 204">{getSlices(n, d, second)}</svg>
      {control(true)}<div className="w-12 border-b-2 border-slate-600"/>{control(false)}
    </div>;
  };
  // Generate SVG pie slices
  const getSlices = (numerator: number, denominator: number, second: boolean) => {
    const slices = [];
    const angle = 360 / denominator;
    
    for (let i = 0; i < denominator; i++) {
      const startAngle = i * angle;
      const endAngle = (i + 1) * angle;
      const isFilled = i < numerator;
      
      const startX = 100 + 100 * Math.cos((startAngle - 90) * (Math.PI / 180));
      const startY = 100 + 100 * Math.sin((startAngle - 90) * (Math.PI / 180));
      const endX = 100 + 100 * Math.cos((endAngle - 90) * (Math.PI / 180));
      const endY = 100 + 100 * Math.sin((endAngle - 90) * (Math.PI / 180));
      
      const largeArcFlag = angle > 180 ? 1 : 0;
      
      const pathData = denominator === 1 
        ? `M 100 0 A 100 100 0 1 1 99.9 0 Z`
        : `M 100 100 L ${startX} ${startY} A 100 100 0 ${largeArcFlag} 1 ${endX} ${endY} Z`;
        
      slices.push(
        <path
          key={i}
          d={pathData}
          fill={isFilled ? (second ? '#0d9488' : '#6366f1') : '#f1f5f9'}
          stroke="#1e293b"
          strokeWidth="2"
        />
      );
    }
    
    return slices;
  };

  return (
    <DraggableOverlay toolId="fraction-tool" title="Fractions">
      <div className="flex flex-col items-center gap-3 text-slate-800" style={{width: compare ? 'min(360px, 80vw)' : 220}}>
        <LabLink tool="pieces">Pieces that move</LabLink>
        <button aria-pressed={compare} className="rounded-xl bg-indigo-100 px-4 py-3 font-bold text-indigo-900"
          onClick={() => setCompare(!compare)}>{compare ? 'Single fraction' : 'Compare fractions'}</button>
        {compare && <output aria-live="polite" className="text-xl font-bold">
          {numerator}/{denominator} {relation} {other[0]}/{other[1]}{relation === '=' && ' · Equivalent'}
        </output>}
        <div className="flex w-full justify-evenly gap-2">
          {chart(numerator, denominator, false)}
          {compare && chart(other[0], other[1], true)}
        </div>
        {compare && <button className="rounded-xl bg-teal-100 px-3 py-2 font-bold text-teal-900"
          onClick={() => setOther([numerator * 2, denominator * 2])} disabled={denominator > 12}
          style={{opacity:denominator > 12 ? 0.5 : 1}}>{denominator > 12 ? 'Double up to 12 parts' : 'Show equivalent ×2'}</button>}
      </div>
    </DraggableOverlay>
  );
};

const btnStyle: React.CSSProperties = {
  width: '40px',
  height: '40px',
  borderRadius: '50%',
  border: 'none',
  backgroundColor: '#e2e8f0',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  cursor: 'pointer',
  color: '#334155'
};

export const registerFractionTool = () => {
  TeachingToolRegistry.register({
    id: 'fraction-tool',
    name: 'Fractions',
    icon: PieChart,
    category: 'MATHEMATICS',
    type: 'overlay-ui',
    description: 'Shade, compare and find equivalent fractions.',
    component: FractionTool,
  });
};
