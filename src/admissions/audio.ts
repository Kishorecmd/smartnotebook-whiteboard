export type AudioLike = Pick<HTMLAudioElement, 'play' | 'pause' | 'currentTime' | 'onended' | 'onerror' | 'onplaying' | 'onpause'>;
/** One foreground voice at a time. Cancellation settles pending activity sequences. */
export class PresentationAudio {
  private current: AudioLike | null = null;
  private settle: ((played: boolean) => void) | null = null;
  private epoch = 0;
  constructor(private factory: (src: string) => AudioLike = src => new Audio(src)) {}
  stop() {
    this.epoch++;
    const old = this.current; this.current = null;
    if (old) { old.onended = old.onerror = old.onplaying = old.onpause = null; old.pause(); old.currentTime = 0; }
    this.settle?.(false); this.settle = null;
  }
  async play(src: string, status?: (state: 'playing' | 'ended' | 'error') => void) {
    this.stop(); const epoch = this.epoch;
    const track = this.factory(src); this.current = track;
    return new Promise<boolean>(resolve => {
      this.settle = resolve;
      const finish = (success: boolean) => {
        if (epoch !== this.epoch) return;
        status?.(success ? 'ended' : 'error'); this.current = null; this.settle = null;
        track.onended = track.onerror = track.onplaying = null; resolve(success);
      };
      track.onplaying = () => { if (epoch === this.epoch) status?.('playing'); };
      track.onended = () => finish(true); track.onerror = () => finish(false);
      try { void track.play().catch(() => finish(false)); } catch { finish(false); }
    });
  }
}
