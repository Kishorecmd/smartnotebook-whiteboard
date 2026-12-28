import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { Rng } from '../games/random';
import type { Point } from '../types';
import type { Grade, Question } from './logic';

/** Every tool draws on the same sheet, which grows and shrinks with the window. */
export const W = 1000, H = 520;
export const INK = '#1f3a34', GREEN = '#2f7d57', GOLD = '#f2b134', BLUE = '#3b82c4', CORAL = '#e5674f', PALE = '#e7efe4', LINE = '#b9c9bb';

export interface ViewProps<D> { q: Question<D>; step: number; shown: boolean; grade: Grade }
export type Category = 'numbers' | 'arithmetic' | 'place' | 'fractions' | 'geometry' | 'measure' | 'everyday' | 'data';
export interface Tool { id: string; name: string; category: Category; grades: [Grade, Grade]; make: (grade: Grade, rng: Rng) => Question; View: ComponentType<ViewProps<unknown>> }
/** Keeps each tool's question and picture in step, then lets the list hold them all. */
export const tool = <D,>(one: Omit<Tool, 'make' | 'View'> & { make: (grade: Grade, rng: Rng) => Question<D>; View: ComponentType<ViewProps<D>> }): Tool => one as unknown as Tool;

export const sheetPoint = (svg: SVGSVGElement, clientX: number, clientY: number): Point => {
  const box = svg.getBoundingClientRect(), scale = Math.min(box.width / W, box.height / H) || 1;
  return { x: (clientX - box.left - (box.width - W * scale) / 2) / scale, y: (clientY - box.top - (box.height - H * scale) / 2) / scale };
};

export const Sheet = ({ label, children }: { label: string; children: ReactNode }) => <svg className="ml-sheet" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>{children}</svg>;

type MovableProps = { x: number; y: number; label: string; onMove?: (to: Point) => void; onDrop?: (at: Point) => void; onTap?: () => void; children: ReactNode; quick?: boolean };
/** Something a child can pick up. Several children can each hold one, and arrow keys move it too. */
export function Movable({ x, y, label, onMove, onDrop, onTap, children, quick }: MovableProps) {
  const held = useRef<{ id: number; dx: number; dy: number; from: Point; moved: boolean } | null>(null);
  const [lifted, setLifted] = useState(false);
  const inside = (p: Point) => ({ x: Math.max(12, Math.min(W - 12, p.x)), y: Math.max(12, Math.min(H - 12, p.y)) });
  const release = () => { held.current = null; setLifted(false); };
  return <g className="ml-move" data-lifted={lifted} data-quick={quick} style={{ transform: `translate(${x}px, ${y}px)` }} role="button" tabIndex={0} aria-label={label}
    onPointerDown={(event) => {
      if (event.button || held.current) return;
      const at = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY);
      held.current = { id: event.pointerId, dx: x - at.x, dy: y - at.y, from: at, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId); setLifted(true);
    }}
    onPointerMove={(event) => {
      const hold = held.current;
      if (hold?.id !== event.pointerId) return;
      const at = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY);
      if (!hold.moved && Math.hypot(at.x - hold.from.x, at.y - hold.from.y) < 6) return;
      hold.moved = true;
      onMove?.(inside({ x: at.x + hold.dx, y: at.y + hold.dy }));
    }}
    onPointerUp={(event) => {
      const hold = held.current;
      if (hold?.id !== event.pointerId) return;
      const at = sheetPoint(event.currentTarget.ownerSVGElement!, event.clientX, event.clientY);
      release();
      if (hold.moved) onDrop?.(inside({ x: at.x + hold.dx, y: at.y + hold.dy })); else onTap?.();
    }}
    onPointerCancel={() => { if (held.current?.moved) onDrop?.({ x, y }); release(); }}
    onKeyDown={(event) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (way) { event.preventDefault(); const to = inside({ x: x + way[0] * 25, y: y + way[1] * 25 }); onMove?.(to); onDrop?.(to); }
      else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onTap?.(); }
    }}>{children}</g>;
}

/** A part of the drawing that is tapped, not moved. */
export const Tap = ({ label, onTap, on, children }: { label: string; onTap: () => void; on?: boolean; children: ReactNode }) => <g className="ml-tap" role="button" tabIndex={0} aria-label={label} aria-pressed={on}
  onClick={onTap} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onTap(); } }}>{children}</g>;

type WordsProps = { x: number; y: number; size?: number; colour?: string; at?: 'start' | 'middle' | 'end'; bold?: boolean; children: ReactNode };
export const Words = ({ x, y, size = 26, colour = INK, at = 'middle', bold = true, children }: WordsProps) => <text x={x} y={y} fontSize={size} fill={colour} textAnchor={at} dominantBaseline="central" fontWeight={bold ? 700 : 500}>{children}</text>;

/** A button drawn on the sheet, big enough for small fingers. */
export const SheetButton = ({ x, y, w = 110, label, onTap, on, children }: { x: number; y: number; w?: number; label?: string; onTap: () => void; on?: boolean; children: string }) => <Tap label={label ?? children} onTap={onTap} on={on}>
  <rect x={x - w / 2} y={y - 24} width={w} height={48} rx={14} fill={on ? GREEN : '#fff'} stroke={on ? GREEN : LINE} strokeWidth={2} /><Words x={x} y={y} size={children.length < 3 ? 28 : Math.min(20, (w - 14) / children.length / 0.58)} colour={on ? '#fff' : INK}>{children}</Words></Tap>;

/** Runs once for each step the teacher shows, after the picture is on the screen. */
export function useSteps(step: number, act: (step: number) => void) {
  const seen = useRef(0), latest = useRef(act);
  useEffect(() => { latest.current = act; });
  useEffect(() => { while (seen.current < step) latest.current(++seen.current); }, [step]);
}

export const Picture = ({ children, size = 60 }: { children: string; size?: number }) => <text fontSize={size} textAnchor="middle" dominantBaseline="central">{children}</text>;
export interface Thing { id: number; x: number; y: number }
export const spread = (count: number, across: number, x: number, y: number, gap: number, down = gap): Thing[] => Array.from({ length: count }, (_, i) => ({ id: i, x: x + i % across * gap, y: y + Math.floor(i / across) * down }));
export const moveTo = <T extends Thing>(list: T[], id: number, to: Partial<T>): T[] => list.map((one) => one.id === id ? { ...one, ...to } : one);
