import { createPrng } from '../sim/prng';

/** A stroke is over once it falls to this part of its start (-54 dB). */
const SILENCE = 0.002;
/** One-shots end in silence even when a stroke reaches past the end [s]. */
const FADE_OUT = 0.04;
const WAVE_SIZE = 1024;

/**
 * Mono sound built from simple strokes, the way the textures are drawn on
 * a canvas. In a loop, strokes that reach past the end go on at the start, so it
 * repeats without a seam. All times are in seconds.
 */
export class SoundSketch {
  readonly prng = createPrng(1);
  private readonly samples: Float32Array<ArrayBuffer>;
  private readonly sampleRate: number;
  private readonly isLoop: boolean;

  constructor(seconds: number, sampleRate: number, isLoop = false) {
    this.samples = new Float32Array(Math.round(seconds * sampleRate));
    this.sampleRate = sampleRate;
    this.isLoop = isLoop;
  }

  private add(index: number, value: number): void {
    const { length } = this.samples;
    if (index >= 0 && index < length) {
      this.samples[index] += value;
    } else if (this.isLoop) {
      this.samples[(index + length) % length] += value;
    }
  }

  private sampleCount(decay: number): number {
    return Math.ceil(-Math.log(SILENCE) * decay * this.sampleRate);
  }

  /** Something struck: a pure tone that dies away. */
  ring(at: number, hz: number, gain: number, decay: number): void {
    const start = Math.round(at * this.sampleRate);
    const length = this.sampleCount(decay);
    const turn = (2 * Math.PI * hz) / this.sampleRate;
    const damping = Math.exp(-1 / (decay * this.sampleRate));
    // A resonator needs no sine per sample
    const feedback1 = 2 * damping * Math.cos(turn);
    const feedback2 = damping * damping;
    let previous = 0;
    let current = gain * damping * Math.sin(turn);
    for (let i = 1; i < length; i += 1) {
      this.add(start + i, current);
      const next = feedback1 * current - feedback2 * previous;
      previous = current;
      current = next;
    }
  }

  /** Burst of noise around one frequency; the higher the q, the narrower. */
  hiss(
    at: number,
    hz: number,
    q: number,
    gain: number,
    decay: number,
    attack = 0.001,
  ): void {
    const start = Math.round(at * this.sampleRate);
    const length = this.sampleCount(decay);
    const filter = this.createBandPass(hz, q, gain);
    for (let i = 0; i < length; i += 1) {
      const t = i / this.sampleRate;
      const envelope = Math.min(1, t / attack) * Math.exp(-t / decay);
      this.add(start + i, filter(this.prng.range(-1, 1)) * envelope);
    }
  }

  /** Steady noise around one frequency through the whole loop. */
  rumble(hz: number, q: number, gain: number): void {
    const filter = this.createBandPass(hz, q, gain);
    const noise = this.samples.map(() => this.prng.range(-1, 1));
    // The first pass brings the filter to the state it has at the loop's end
    for (const value of noise) {
      filter(value);
    }
    noise.forEach((value, i) => {
      this.add(i, filter(value));
    });
  }

  /**
   * Reed, whistle or squealing rubber. `hzAt` and `gainAt` get the played part
   * of the stroke, 0 to 1.
   */
  sing(
    at: number,
    seconds: number,
    harmonics: readonly number[],
    hzAt: (part: number) => number,
    gainAt: (part: number) => number,
  ): void {
    const wave = Float32Array.from({ length: WAVE_SIZE }, (_, i) =>
      harmonics.reduce(
        (sum, gain, k) =>
          sum + gain * Math.sin((2 * Math.PI * (k + 1) * i) / WAVE_SIZE),
        0,
      ),
    );
    const start = Math.round(at * this.sampleRate);
    const length = Math.round(seconds * this.sampleRate);
    let phase = 0;
    for (let i = 0; i < length; i += 1) {
      const part = i / length;
      const value = wave[Math.floor(phase * WAVE_SIZE) % WAVE_SIZE];
      this.add(start + i, value * gainAt(part));
      phase += hzAt(part) / this.sampleRate;
    }
  }

  /** The gain is the RMS level of filtered white noise. */
  private createBandPass(
    hz: number,
    q: number,
    gain: number,
  ): (value: number) => number {
    const turn = (2 * Math.PI * hz) / this.sampleRate;
    const alpha = Math.sin(turn) / (2 * q);
    const feedback1 = (2 * Math.cos(turn)) / (1 + alpha);
    const feedback2 = (1 - alpha) / (1 + alpha);
    // Narrow bands and high sample rates let through less noise
    const level = gain * Math.sqrt((3 * this.sampleRate * q) / (Math.PI * hz));
    const input = (level * alpha) / (1 + alpha);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    return (x) => {
      const y = input * (x - x2) + feedback1 * y1 - feedback2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    };
  }

  /** The finished sound with its loudest sample at 1. */
  finish(): Float32Array<ArrayBuffer> {
    const { samples } = this;
    let peak = 0;
    for (const value of samples) {
      peak = Math.max(peak, Math.abs(value));
    }
    const fade = FADE_OUT * this.sampleRate;
    for (let i = 0; i < samples.length; i += 1) {
      const left = samples.length - 1 - i;
      samples[i] *= (this.isLoop ? 1 : Math.min(1, left / fade)) / peak;
    }
    return samples;
  }
}
