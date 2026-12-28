import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, X } from 'lucide-react';

const scale = () => Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;

interface FloatingPanelProps {
  title: string;
  className: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** Stays open while drawing, and moves out of the way by its title bar. */
export const FloatingPanel: React.FC<FloatingPanelProps> = ({ title, className, onClose, children }) => {
  const panel = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // A place chosen on one screen size may be off the edge on another, so a turned tablet starts afresh.
  useEffect(() => {
    const reset = () => setPlace(null);
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);

  const start = (event: React.PointerEvent) => {
    if ((event.target as Element).closest('button') || !panel.current) return;
    const box = panel.current.getBoundingClientRect();
    grab.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: React.PointerEvent) => {
    if (!grab.current || !panel.current) return;
    // The title bar must stay on screen, or the panel could never be brought back.
    const box = panel.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, event.clientX - grab.current.x), Math.max(8, window.innerWidth - box.width - 8));
    const top = Math.min(Math.max(8, event.clientY - grab.current.y), window.innerHeight - 64);
    setPlace({ left: left / scale(), top: top / scale() });
  };
  const stop = () => { grab.current = null; };

  return (
    <div ref={panel} role="dialog" aria-label={title} className={`art-panel ${className}`}
      style={place ? { left: place.left, top: place.top, right: 'auto', bottom: 'auto', maxHeight: `max(54px, calc(100dvh / var(--ui-scale, 1) - ${place.top + 8}px))` } : undefined}>
      <div className="art-panel-head" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
        <GripHorizontal size={18} aria-hidden="true" />
        <span>{title}</span>
        <button type="button" aria-label={`Close ${title}`} onClick={onClose}><X size={20} /></button>
      </div>
      <div className="art-panel-body">{children}</div>
    </div>
  );
};
