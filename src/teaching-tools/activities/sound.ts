import { playRight, soundOn } from '../../games/feedback';

let current: { audio: HTMLAudioElement; end: () => void } | null = null;

export function stopClip() { current?.audio.pause(); current?.end(); }

/** Plays a sound, or a gentle chime when there is none. Never overlaps itself. Settles when the sound has ended or was stopped. */
export function playClip(source: string | undefined, chime = true): Promise<void> {
  if (!source) { if (chime) playRight(); return Promise.resolve(); }
  if (!soundOn()) return Promise.resolve();
  stopClip();
  return new Promise((resolve) => {
    const audio = new Audio(source);
    const clip = { audio, end: () => { if (current === clip) current = null; resolve(); } };
    current = clip;
    audio.onended = audio.onerror = clip.end;
    void audio.play().catch(clip.end);
  });
}
