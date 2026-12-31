import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { Reading } from './logic';

/** What one model remembers while it is out of sight, and what is saved with an experiment. */
export interface Memory {
  /** The model's own settings and progress. Only plain values, so they can be saved. */
  values: Record<string, unknown>;
  /** The same settings in words, for records and reports. */
  said: Record<string, string>;
  /** How many of the stages the model has already acted on. */
  steps: number;
  touched: boolean;
  /** What Record would write down, kept so that saving works while the model is out of sight. */
  reading: Reading | null;
}
export const newMemory = (): Memory => ({ values: {}, said: {}, steps: 0, touched: false, reading: null });
export const MemoryContext = createContext<{ memory: Memory; paused: boolean } | null>(null);

/** Like useState, but the value is still there when the class comes back to the model. */
export function useKept<T>(name: string, first: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const memory = useContext(MemoryContext)?.memory;
  const [value, setValue] = useState<T>(() => memory && name in memory.values ? memory.values[name] as T : first instanceof Function ? first() : first);
  useLayoutEffect(() => {
    if (!memory) return;
    if (name in memory.values && memory.values[name] !== value) memory.touched = true;
    memory.values[name] = value;
  }, [memory, name, value]);
  return [value, setValue];
}
/** Says the model's settings in words. */
export function useSettings(settings: Record<string, string>) {
  const memory = useContext(MemoryContext)?.memory, text = JSON.stringify(settings);
  useLayoutEffect(() => { if (memory) memory.said = JSON.parse(text) as Record<string, string>; }, [memory, text]);
}
/** Runs once for each step the teacher shows, and never again for steps shown before the model was hidden. */
export function useSteps(step: number, act: (step: number) => void) {
  const memory = useContext(MemoryContext)?.memory, seen = useRef(memory?.steps ?? 0), latest = useRef(act);
  useEffect(() => { latest.current = act; });
  useEffect(() => { while (seen.current < step) latest.current(++seen.current); if (memory) memory.steps = seen.current; }, [step, memory]);
}
export const usePaused = () => useContext(MemoryContext)?.paused ?? false;
