import { describe, expect, it } from 'vitest';
import { SoundSketch } from './SoundSketch';
import { drawSound, SOUND_NAMES, SOUNDS } from './toySounds';
import { encodeWav } from './wav';

const SAMPLE_RATE = 44100;

const energy = (samples: Float32Array) =>
  samples.reduce((sum, value) => sum + value * value, 0);

function largestStep(samples: Float32Array): number {
  let largest = 0;
  for (let i = 1; i < samples.length; i += 1) {
    largest = Math.max(largest, Math.abs(samples[i] - samples[i - 1]));
  }
  return largest;
}

describe('toy sounds', () => {
  it.each(SOUND_NAMES)('%s is audible and does not click', (name) => {
    const { seconds, isLoop } = SOUNDS[name];
    const samples = drawSound(name, SAMPLE_RATE);
    expect(samples.length).toBe(Math.round(seconds * SAMPLE_RATE));
    expect(samples.every(Number.isFinite)).toBe(true);
    const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    expect(peak).toBeCloseTo(1);
    expect(energy(samples) / samples.length).toBeGreaterThan(0.001);

    const end = samples[samples.length - 1];
    if (isLoop) {
      expect(Math.abs(samples[0] - end)).toBeLessThan(largestStep(samples));
    } else {
      expect(Math.abs(samples[0])).toBeLessThan(0.05);
      expect(end).toBeCloseTo(0);
    }
  });

  it('sounds the same every time', () => {
    expect(drawSound('scrape', 8000)).toEqual(drawSound('scrape', 8000));
  });
});

describe('SoundSketch', () => {
  it('rings at the given pitch', () => {
    const sketch = new SoundSketch(0.5, SAMPLE_RATE);
    sketch.ring(0, 440, 1, 1);
    const samples = sketch.finish();
    let rises = 0;
    for (let i = 1; i < samples.length; i += 1) {
      if (samples[i - 1] < 0 && samples[i] >= 0) rises += 1;
    }
    expect(Math.abs(rises - 220)).toBeLessThanOrEqual(1);
  });

  it('carries strokes over the end of a loop, but cuts them elsewhere', () => {
    const draw = (at: number, isLoop: boolean) => {
      const sketch = new SoundSketch(1, SAMPLE_RATE, isLoop);
      sketch.ring(at, 440, 1, 0.05);
      return sketch.finish();
    };
    const whole = energy(draw(0.2, true));
    expect(energy(draw(0.99, true))).toBeCloseTo(whole, 0);
    expect(energy(draw(0.99, false))).toBeLessThan(whole / 2);
  });
});

describe('encodeWav', () => {
  it('writes a header that matches the samples', () => {
    const view = new DataView(encodeWav(Float32Array.of(0, 1, -1), 48000));
    const text = (offset: number) =>
      String.fromCharCode(...new Uint8Array(view.buffer, offset, 4));
    expect(view.byteLength).toBe(50);
    expect([text(0), text(8), text(36)]).toEqual(['RIFF', 'WAVE', 'data']);
    expect(view.getUint32(4, true)).toBe(42);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(40, true)).toBe(6);
    expect([44, 46, 48].map((at) => view.getInt16(at, true))).toEqual([
      0, 32767, -32767,
    ]);
  });
});
