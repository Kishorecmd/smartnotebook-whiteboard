import React, { useState, useEffect, useRef } from 'react';
import { Dices } from 'lucide-react';
import { TeachingToolRegistry } from '../TeachingToolRegistry';
import { DraggableOverlay } from '../components/DraggableOverlay';
import { LabLink } from '../../maths-lab/register';

export const DiceTool: React.FC = () => {
  const [value, setValue] = useState(1);
  const [isRolling, setIsRolling] = useState(false);
  const [asking, setAsking] = useState(false);
  const [kind, setKind] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [question, answer] = ([[`${value} + ? = 10`, 10 - value], [`Double ${value} = ?`, value * 2], [`${value} + 5 = ?`, value + 5], [`${value} × 3 = ?`, value * 3]] as const)[kind];
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (intervalRef.current) clearInterval(intervalRef.current); }, []);

  const rollDice = () => {
    if (isRolling) return;
    setIsRolling(true);
    setShowAnswer(false);
    setKind(Math.floor(Math.random() * 4));
    
    let rolls = 0;
    const maxRolls = 10;
    const interval = setInterval(() => {
      setValue(Math.floor(Math.random() * 6) + 1);
      rolls++;
      if (rolls >= maxRolls) {
        clearInterval(interval);
        setIsRolling(false);
      }
    }, 50);
    intervalRef.current = interval;
  };

  const getDots = (val: number) => {
    const dots = [];
    if ([1, 3, 5].includes(val)) dots.push({ top: '50%', left: '50%' }); // Center
    if ([2, 3, 4, 5, 6].includes(val)) {
      dots.push({ top: '20%', left: '20%' }); // Top Left
      dots.push({ top: '80%', left: '80%' }); // Bottom Right
    }
    if ([4, 5, 6].includes(val)) {
      dots.push({ top: '20%', left: '80%' }); // Top Right
      dots.push({ top: '80%', left: '20%' }); // Bottom Left
    }
    if (val === 6) {
      dots.push({ top: '50%', left: '20%' }); // Middle Left
      dots.push({ top: '50%', left: '80%' }); // Middle Right
    }
    return dots;
  };

  return (
    <DraggableOverlay toolId="dice" title="Dice">
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', boxSizing: 'border-box', backgroundColor: '#f8fafc' }}>
        <button type="button" aria-label={`Roll dice. Current value ${value}`} disabled={isRolling}
          onClick={rollDice}
          style={{
            width: '120px',
            height: '120px',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 8px 16px rgba(0,0,0,0.1), inset 0 -4px 8px rgba(0,0,0,0.05)',
            position: 'relative',
            cursor: 'pointer',
            transform: isRolling ? 'scale(0.95) rotate(15deg)' : 'scale(1) rotate(0deg)',
            transition: 'transform 0.1s ease-in-out',
          }}
        >
          {getDots(value).map((dot, i) => (
            <div key={i} style={{
              position: 'absolute',
              width: '24px',
              height: '24px',
              backgroundColor: '#1e293b',
              borderRadius: '50%',
              top: dot.top,
              left: dot.left,
              transform: 'translate(-50%, -50%)'
            }} />
          ))}
        </button>
        <p style={{ marginTop: '20px', fontSize: '14px', color: '#64748b', fontWeight: '500' }}>
          {isRolling ? 'Rolling…' : `Rolled ${value} · Tap to roll`}
        </p>
        <div className="mt-3 grid w-56 gap-2 text-center text-slate-800">
          <button type="button" aria-pressed={asking} onClick={() => setAsking(!asking)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold">{asking ? 'Stop questions' : 'Ask a question each roll'}</button>
          {asking && !isRolling && <><b className="text-2xl" aria-live="polite">{showAnswer ? question.replace('?', String(answer)) : question}</b><button type="button" onClick={() => setShowAnswer(!showAnswer)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold">{showAnswer ? 'Hide answer' : 'Show answer'}</button></>}
          <LabLink tool="dice">Two dice and a graph</LabLink>
        </div>
      </div>
    </DraggableOverlay>
  );
};

export const registerDiceTool = () => {
  TeachingToolRegistry.register({
    id: 'dice',
    name: 'Dice',
    icon: Dices,
    category: 'GAMES',
    type: 'overlay-ui',
    description: 'Interactive dice for classroom games.',
    component: DiceTool,
  });
};
