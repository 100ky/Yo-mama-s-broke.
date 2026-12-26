import { Howl, Howler } from 'howler';
import type { WorldSnapshot } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { type Cue, getCues } from './cues';
import { type PlayedSound, RaceMixer } from './RaceMixer';
import type { DrawnSound } from './soundWorker';
import { SOUNDS, type SoundName } from './toySounds';

type AudioSessionLike = {
  type: 'auto' | 'playback' | 'transient' | 'ambient';
};

function createHowl({ name, wav }: DrawnSound): Howl {
  const { isLoop = false, volume } = SOUNDS[name];
  const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
  return new Howl({
    src: url,
    format: 'wav',
    loop: isLoop,
    volume: isLoop ? 0 : volume,
    onload: () => URL.revokeObjectURL(url),
  });
}

/** Plays what the race and the game state call for. */
export class AudioManager {
  private readonly worker = new Worker(
    new URL('./soundWorker.ts', import.meta.url),
    { type: 'module' },
  );
  /** Fills up shortly after the page has loaded. */
  private readonly howls = new Map<SoundName, Howl>();
  private mixer = new RaceMixer(useGameStore.getState().racers);
  /** Howler ids of the loops that play. */
  private readonly loopIds = new Map<PlayedSound, number>();
  private readonly lastLoopState = new Map<
    PlayedSound,
    { volume: number; rate: number; pan: number }
  >();
  private readonly unsubscribe: () => void;
  private readonly handleVisibilityChange: () => void;
  private muted = false;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<DrawnSound>) => {
      this.howls.set(data.name, createHowl(data));
    };
    Howler.volume(1); // Creates the audio context
    // Resampling would leave a click where the loops repeat
    this.worker.postMessage(Howler.ctx?.sampleRate ?? 44100);

    this.unsubscribe = useGameStore.subscribe((state, previous) => {
      if (state.racers !== previous.racers) {
        this.mixer = new RaceMixer(state.racers);
        this.loopIds.clear();
        this.lastLoopState.clear();
        this.unlock();
      }
      if (state.raceId !== previous.raceId)
        this.mixer.reset(state.track.waterY);
      if (state.track !== previous.track) this.unlock();
      if (state.phase !== previous.phase && state.phase !== 'finished') {
        // The player pressed a button, so nothing old may sound any more
        this.unlock();
        for (const howl of this.howls.values()) {
          howl.stop();
        }
        this.loopIds.clear();
        this.lastLoopState.clear();
      }
      for (const cue of getCues(state, previous)) {
        this.play(cue);
      }
    });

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
    const nav = navigator as Navigator & { audioSession?: AudioSessionLike };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // Ignore unsupported audioSession mutation
      }
    }

    // A phone call can suspend it again
    if (Howler.ctx && Howler.ctx.state !== 'running') {
      void Howler.ctx.resume().catch(() => {
        // Ignore resume failure if gesture expired
      });
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted || document.hidden);
  }

  /** Follows the race; the engine calls it after every simulated tick. */
  playTick(snapshot: WorldSnapshot): void {
    // Until then Howler would queue the calls of every tick
    if (Howler.ctx?.state !== 'running') return;

    const { mixer } = this;
    mixer.update(snapshot, useGameStore.getState().phase === 'racing');
    for (const loop of mixer.loops) {
      const howl = this.howls.get(loop.sound);
      if (howl?.state() !== 'loaded') continue;
      const rawVolume = loop.volume * SOUNDS[loop.sound].volume;
      const targetVolume = rawVolume < 0.001 ? 0 : rawVolume;
      let id = this.loopIds.get(loop);
      if (id === undefined) {
        if (targetVolume <= 0.002) continue;
        id = howl.play();
        this.loopIds.set(loop, id);
        const state = { volume: targetVolume, rate: loop.rate, pan: loop.pan };
        this.lastLoopState.set(loop, state);
        howl.volume(state.volume, id);
        howl.rate(state.rate, id);
        howl.stereo(state.pan, id);
        continue;
      }
      const prev = this.lastLoopState.get(loop);
      if (!prev) continue;
      if (
        Math.abs(targetVolume - prev.volume) >= 0.003 ||
        (targetVolume === 0 && prev.volume !== 0)
      ) {
        prev.volume = targetVolume;
        howl.volume(targetVolume, id);
      }
      if (Math.abs(loop.rate - prev.rate) >= 0.003) {
        prev.rate = loop.rate;
        howl.rate(loop.rate, id);
      }
      if (Math.abs(loop.pan - prev.pan) >= 0.003) {
        prev.pan = loop.pan;
        howl.stereo(loop.pan, id);
      }
    }
    for (const hit of mixer.hits) {
      this.play(hit);
    }
  }

  private play({ sound, volume = 1, rate = 1, pan }: Cue): void {
    const howl = this.howls.get(sound);
    if (!howl) return;
    const id = howl.play();
    howl.volume(volume * SOUNDS[sound].volume, id);
    howl.rate(rate, id);
    if (pan !== undefined) howl.stereo(pan, id);
  }

  dispose(): void {
    this.worker.terminate();
    this.unsubscribe();
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );
    for (const howl of this.howls.values()) {
      howl.unload();
    }
  }
}
