import { Howler } from 'howler';

type AudioSessionLike = {
  type: 'auto' | 'playback' | 'transient' | 'ambient';
};

export class AudioManager {
  private unlocked = false;
  private muted = false;
  private readonly handleVisibilityChange: () => void;

  constructor() {
    this.handleVisibilityChange = () => {
      if (document.hidden) {
        Howler.mute(true);
      } else {
        Howler.mute(this.muted);
      }
    };
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  /** Must be called inside a user gesture (click / tap) to satisfy iOS Safari autoplay policy. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    const nav = navigator as Navigator & { audioSession?: AudioSessionLike };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // Ignore unsupported audioSession mutation
      }
    }

    if (Howler.ctx && Howler.ctx.state === 'suspended') {
      void Howler.ctx.resume().catch(() => {
        // Ignore resume failure if gesture expired
      });
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted || document.hidden);
  }

  dispose(): void {
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );
  }
}
