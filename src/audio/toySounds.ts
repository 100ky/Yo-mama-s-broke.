import { SoundSketch } from './SoundSketch';

interface SoundRecipe {
  seconds: number;
  isLoop?: boolean;
  /** Volume at full strength; the drawn sound itself always peaks at 1. */
  volume: number;
  draw: (sketch: SoundSketch, seconds: number) => void;
}

/** How a struck material rings: frequency ratio, gain, decay [s]. */
type Material = readonly (readonly [number, number, number])[];

const WOOD: Material = [
  [1, 1, 0.022],
  [2.4, 0.5, 0.01],
  [4.1, 0.25, 0.005],
];
const TIN: Material = [
  [1, 1, 0.07],
  [1.65, 0.8, 0.055],
  [2.25, 0.7, 0.045],
  [3.24, 0.5, 0.03],
  [4.33, 0.4, 0.022],
  [5.6, 0.3, 0.015],
];
const COG: Material = [
  [1, 0.5, 0.0025],
  [1.62, 0.35, 0.0018],
  [2.47, 0.2, 0.0012],
  [0.35, 0.35, 0.005],
];
const MUSIC_BOX: Material = [
  [1, 1, 0.3],
  [2, 0.15, 0.15],
  [6.27, 0.12, 0.04],
];
const BELL: Material = [
  [1, 1, 0.35],
  [2.01, 0.5, 0.25],
  [2.76, 0.6, 0.2],
  [5.4, 0.3, 0.1],
];

function strike(
  sketch: SoundSketch,
  material: Material,
  at: number,
  hz: number,
  gain: number,
): void {
  for (const [ratio, level, decay] of material) {
    sketch.ring(at, hz * ratio, gain * level, decay);
  }
}

/** Notes as [time, frequency]. */
function playMusicBox(
  sketch: SoundSketch,
  notes: readonly (readonly [number, number])[],
): void {
  for (const [at, hz] of notes) {
    strike(sketch, MUSIC_BOX, at, hz, 1);
    sketch.hiss(at, 4500, 0.7, 0.05, 0.003);
  }
}

/** One line of a till receipt. */
function printLine(sketch: SoundSketch, at: number): void {
  for (let pin = 0; pin < 9; pin += 1) {
    sketch.hiss(at + pin * 0.0055, 3200, 1, 0.35, 0.0015);
    sketch.ring(at + pin * 0.0055, 1700, 0.25, 0.002);
  }
}

const C5 = 523.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;
const C7 = 2093;

/** The results: a second of printing, then the stamp, as in index.css. */
const STAMP_AT = 1.2;
const TUNE_AT = 1.4;

/**
 * The loops of the toys last four cycles of their animation at the speed they
 * are drawn for (DRAWN_SPEED in RaceMixer.ts), so they keep pace with it.
 */
const RECIPES = {
  /** Gears of the player's wind-up car. */
  clockwork: {
    seconds: 1,
    isLoop: true,
    volume: 0.27,
    draw: (sketch) => {
      const teeth = [1, 0.7, 0.85, 0.6, 0.95, 0.65, 0.8, 0.7];
      const count = teeth.length * 14;
      for (let i = 0; i < count; i += 1) {
        const at = (i + sketch.prng.range(-0.06, 0.06)) / count;
        const wobble = 1 + 0.15 * Math.sin((2 * Math.PI * 3 * i) / count);
        const gain = teeth[i % teeth.length] * wobble;
        sketch.ring(at, 430, gain * 0.3, 0.008);
        sketch.ring(at, 1080, gain * 0.5, 0.006);
        sketch.ring(at, 1750, gain * 0.25, 0.004);
        sketch.ring(at, 3100, gain * 0.12, 0.002);
      }
      sketch.rumble(700, 0.7, 0.12);
    },
  },
  /** Wooden duck on wheels: clacks from side to side on a dry axle. */
  clatter: {
    seconds: 1.27,
    isLoop: true,
    volume: 0.32,
    draw: (sketch, seconds) => {
      for (let i = 0; i < 8; i += 1) {
        const at = (i * seconds) / 8;
        const gain = sketch.prng.range(0.8, 1);
        strike(sketch, WOOD, at, i % 2 === 0 ? 620 : 540, gain);
        sketch.hiss(at + 0.07, 900, 0.8, 0.06, 0.02, 0.01);
        if (i % 2 === 1) {
          const hz = i % 4 === 1 ? 1900 : 2050;
          sketch.sing(
            at - 0.07,
            0.06,
            [1, 0.4, 0.2],
            (part) => hz * (1 + part * 0.2),
            (part) => 0.08 * Math.sin(Math.PI * part),
          );
        }
      }
    },
  },
  /** Steam engine: two chuffs per turn of its wheels. */
  chuff: {
    seconds: 1.04,
    isLoop: true,
    volume: 0.3,
    draw: (sketch, seconds) => {
      const beats = [1, 0.7, 0.85, 0.7];
      for (let i = 0; i < 8; i += 1) {
        const at = (i * seconds) / 8;
        const gain = beats[i % beats.length];
        sketch.hiss(at, 900, 0.6, gain * 0.35, 0.035, 0.008);
        sketch.ring(at, 180, gain * 0.2, 0.02);
        strike(sketch, WOOD, at + 0.065, 1250, 0.15);
      }
    },
  },
  /** Tin robot marching. */
  tramp: {
    seconds: 1.27,
    isLoop: true,
    volume: 0.36,
    draw: (sketch, seconds) => {
      for (let i = 0; i < 80; i += 1) {
        strike(sketch, COG, (i * seconds) / 80, 2900, 0.12);
      }
      for (let i = 0; i < 8; i += 1) {
        const gain = sketch.prng.range(0.8, 1);
        const at = (i * seconds) / 8;
        for (const [ratio, level, decay] of TIN) {
          const hz = (i % 2 === 0 ? 980 : 860) * ratio;
          sketch.ring(at, hz, gain * level, decay * 0.4);
        }
      }
    },
  },
  /** Little rubber tyres stuttering over the road in a drift. */
  skid: {
    seconds: 0.8,
    isLoop: true,
    volume: 0.32,
    draw: (sketch, seconds) => {
      const count = 60;
      for (let i = 0; i < count; i += 1) {
        const at = ((i + sketch.prng.range(-0.2, 0.2)) * seconds) / count;
        const hz = sketch.prng.range(1300, 1700);
        sketch.hiss(at, hz, 3, sketch.prng.range(0.2, 0.35), 0.006);
      }
      for (const hz of [1240, 1530]) {
        sketch.sing(
          0,
          seconds,
          [1, 0.35, 0.2],
          (part) =>
            hz +
            18 * Math.sin(2 * Math.PI * 3 * part) +
            14 * Math.sin(2 * Math.PI * 7 * part + hz) +
            20 * Math.sin(2 * Math.PI * 60 * part),
          (part) =>
            0.07 +
            0.03 * Math.sin(2 * Math.PI * 5 * part + hz) +
            0.03 * Math.sin(2 * Math.PI * 60 * part),
        );
      }
    },
  },
  /** Tin body dragged along the plastic guard rail. */
  scrape: {
    seconds: 0.7,
    isLoop: true,
    volume: 0.28,
    draw: (sketch, seconds) => {
      for (let i = 0; i < 70; i += 1) {
        const at = sketch.prng.range(0, seconds);
        const hz = sketch.prng.range(1900, 3400);
        sketch.hiss(at, hz, 2.5, sketch.prng.range(0.1, 0.3), 0.012);
      }
      sketch.rumble(520, 0.8, 0.08);
    },
  },
  /** Hit into the guard rail, with the loose parts rattling after it. */
  knock: {
    seconds: 0.4,
    volume: 1,
    draw: (sketch) => {
      sketch.ring(0, 210, 0.45, 0.045);
      sketch.ring(0, 430, 0.7, 0.035);
      sketch.ring(0, 905, 0.8, 0.026);
      sketch.ring(0, 1620, 0.55, 0.014);
      sketch.hiss(0, 2200, 0.7, 0.3, 0.006);
      strike(sketch, TIN, 0.045, 1250, 0.12);
      strike(sketch, TIN, 0.082, 1400, 0.08);
      strike(sketch, TIN, 0.112, 1300, 0.05);
    },
  },
  /** Toy that comes down on its wheels after a jump. */
  land: {
    seconds: 0.5,
    volume: 0.9,
    draw: (sketch) => {
      sketch.ring(0, 130, 0.8, 0.05);
      sketch.ring(0, 215, 0.7, 0.04);
      strike(sketch, WOOD, 0, 340, 0.7);
      sketch.hiss(0, 900, 0.7, 0.25, 0.012);
      // The body goes on shaking on its springs
      strike(sketch, TIN, 0.03, 760, 0.25);
      strike(sketch, TIN, 0.085, 850, 0.15);
      strike(sketch, TIN, 0.13, 790, 0.09);
      strike(sketch, TIN, 0.17, 830, 0.05);
    },
  },
  /** Toy that misses the road over the aquarium. */
  splash: {
    seconds: 0.95,
    volume: 0.75,
    draw: (sketch) => {
      sketch.ring(0, 170, 0.5, 0.06);
      sketch.hiss(0, 700, 0.5, 0.5, 0.07, 0.005);
      sketch.hiss(0.02, 2200, 0.5, 0.3, 0.12, 0.02);
      for (let i = 0; i < 10; i += 1) {
        const hz = sketch.prng.range(420, 900);
        sketch.sing(
          0.14 + i * 0.068,
          0.06,
          [1],
          (part) => hz * (1 + 0.9 * part),
          (part) => 0.25 * Math.sin(Math.PI * part) * (1 - i / 14),
        );
      }
    },
  },
  /** Slide whistle of a hand that picks up a toy fallen off the road. */
  lift: {
    seconds: 0.85,
    volume: 0.3,
    draw: (sketch) => {
      sketch.sing(
        0,
        0.8,
        [1, 0.14, 0.07],
        (part) =>
          480 * 3.2 ** part * (1 + 0.012 * Math.sin(2 * Math.PI * 5 * part)),
        (part) => 0.5 * Math.min(1, part * 14, (1 - part) * 7),
      );
      sketch.hiss(0, 2400, 0.8, 0.05, 0.25, 0.03);
    },
  },
  /** Two toys bumping into each other. */
  clank: {
    seconds: 0.45,
    volume: 1,
    draw: (sketch) => {
      strike(sketch, TIN, 0, 1130, 0.5);
      strike(sketch, WOOD, 0, 480, 0.6);
      sketch.hiss(0, 3000, 0.7, 0.2, 0.004);
      strike(sketch, TIN, 0.038, 1210, 0.2);
      strike(sketch, TIN, 0.071, 1090, 0.1);
    },
  },
  quack: {
    seconds: 0.4,
    volume: 0.7,
    draw: (sketch) => {
      // The weaker odd harmonics give the reed its rasp
      const reed = [
        0.1, 0.3, 0.15, 0.5, 0.25, 0.9, 0.35, 0.8, 0.25, 0.5, 0.2, 0.45, 0.15,
        0.35, 0.1, 0.2,
      ];
      const swell = (part: number) => Math.sin(Math.PI * part) ** 0.5;
      sketch.sing(0, 0.11, reed, (part) => 235 - 40 * part, swell);
      sketch.sing(0.15, 0.2, reed, (part) => 250 - 85 * part, swell);
    },
  },
  whistle: {
    seconds: 0.65,
    volume: 0.42,
    draw: (sketch) => {
      const toot = (at: number, seconds: number) => {
        for (const hz of [784, 988, 1175]) {
          sketch.sing(
            at,
            seconds,
            [1, 0.2, 0.08],
            (part) => hz * (1 - 0.06 * Math.exp(-part * seconds * 60)),
            (part) => 0.3 * Math.min(1, part * 12, (1 - part) * 8),
          );
        }
        sketch.hiss(at, 2500, 0.6, 0.08, seconds / 3, 0.01);
      };
      toot(0, 0.12);
      toot(0.17, 0.4);
    },
  },
  beep: {
    seconds: 0.35,
    volume: 0.22,
    draw: (sketch) => {
      [660, 495, 880].forEach((hz, i) => {
        sketch.sing(
          i * 0.095,
          0.08,
          [1, 0, 0.33, 0, 0.2, 0, 0.14],
          () => hz,
          (part) => 0.5 * Math.min(1, part * 20, (1 - part) * 20),
        );
      });
    },
  },
  click: {
    seconds: 0.08,
    volume: 0.5,
    draw: (sketch) => {
      strike(sketch, WOOD, 0, 950, 0.6);
      sketch.hiss(0, 4000, 0.7, 0.15, 0.002);
      strike(sketch, WOOD, 0.04, 1200, 0.25);
    },
  },
  /** Countdown: a note and a turn of the wind-up key. */
  windUp: {
    seconds: 1.1,
    volume: 0.34,
    draw: (sketch) => {
      playMusicBox(sketch, [[0, C5]]);
      for (let i = 0; i < 10; i += 1) {
        strike(sketch, COG, 0.1 + i * 0.042, 1700, 0.8);
        strike(sketch, WOOD, 0.1 + i * 0.042, 420, 0.25);
      }
    },
  },
  start: {
    seconds: 1.3,
    volume: 0.44,
    draw: (sketch) => {
      playMusicBox(sketch, [
        [0, G5],
        [0.025, C6],
        [0.05, E6],
      ]);
      for (let i = 0; i < 14; i += 1) {
        strike(sketch, COG, 0.03 + i * 0.012, 2100 - i * 40, 0.6);
      }
    },
  },
  lap: {
    seconds: 1.2,
    volume: 0.32,
    draw: (sketch) => {
      playMusicBox(sketch, [
        [0, G5],
        [0.09, C6],
      ]);
    },
  },
  record: {
    seconds: 1.4,
    volume: 0.38,
    draw: (sketch) => {
      playMusicBox(sketch, [
        [0, C6],
        [0.075, E6],
        [0.15, G6],
        [0.225, C7],
        [0.225, E6],
      ]);
    },
  },
  /** The receipt gets printed and the till opens, as in the results. */
  till: {
    seconds: 2.2,
    volume: 0.44,
    draw: (sketch) => {
      for (let line = 0; line < 12; line += 1) {
        printLine(sketch, line * 0.075);
      }
      strike(sketch, WOOD, 0.93, 400, 0.8);
      strike(sketch, BELL, 1, C7, 0.5);
      strike(sketch, WOOD, 1.07, 260, 0.9);
      sketch.hiss(1.07, 1500, 0.7, 0.15, 0.01);
    },
  },
  /** One more racer on the receipt. */
  print: {
    seconds: 0.2,
    volume: 0.36,
    draw: (sketch) => {
      printLine(sketch, 0);
      printLine(sketch, 0.075);
    },
  },
  /** The stamp of a new record lands. */
  stamp: {
    seconds: STAMP_AT + 0.3,
    volume: 0.7,
    draw: (sketch) => {
      sketch.ring(STAMP_AT, 95, 0.3, 0.06);
      sketch.ring(STAMP_AT, 190, 0.5, 0.04);
      strike(sketch, WOOD, STAMP_AT, 560, 1);
      sketch.hiss(STAMP_AT, 1300, 0.6, 0.4, 0.014);
    },
  },
  win: {
    seconds: TUNE_AT + 2.2,
    volume: 0.4,
    draw: (sketch) => {
      playMusicBox(sketch, [
        [TUNE_AT, G5],
        [TUNE_AT + 0.11, C6],
        [TUNE_AT + 0.22, E6],
        [TUNE_AT + 0.33, G6],
        [TUNE_AT + 0.55, E6],
        [TUNE_AT + 0.66, G6],
        [TUNE_AT + 0.88, C6],
        [TUNE_AT + 0.88, E6],
        [TUNE_AT + 0.88, C7],
      ]);
    },
  },
  /** Boost pad or spring turbo surge. */
  boost: {
    seconds: 0.55,
    volume: 0.5,
    draw: (sketch) => {
      sketch.sing(
        0,
        0.52,
        [1, 0.35, 0.15],
        (part) => 360 * 2.8 ** part,
        (part) => 0.48 * Math.min(1, part * 12, (1 - part) * 5),
      );
      sketch.hiss(0.01, 1800, 1.2, 0.25, 0.22, 0.04);
    },
  },
  /** Mystery item box picked up. */
  pickup: {
    seconds: 0.45,
    volume: 0.45,
    draw: (sketch) => {
      playMusicBox(sketch, [
        [0.01, C6],
        [0.08, E6],
        [0.15, G6],
      ]);
    },
  },
  /** Screw/nut tightening or garage upgrade. */
  repair: {
    seconds: 0.35,
    volume: 0.55,
    draw: (sketch) => {
      strike(sketch, TIN, 0.01, 1450, 0.5);
      strike(sketch, TIN, 0.09, 1780, 0.7);
      strike(sketch, COG, 0.15, 2400, 0.4);
    },
  },
  /** A loose toy part pops off the car. */
  partOff: {
    seconds: 0.5,
    volume: 0.75,
    draw: (sketch) => {
      strike(sketch, TIN, 0.01, 980, 0.75);
      sketch.sing(
        0.02,
        0.38,
        [1, 0.25],
        (part) => 620 * 0.45 ** part,
        (part) => 0.35 * Math.min(1, part * 14, (1 - part) * 5),
      );
      strike(sketch, TIN, 0.14, 1320, 0.3);
      strike(sketch, WOOD, 0.24, 520, 0.35);
    },
  },
  /** Elastic pop when firing a marble or dropping a brick. */
  shoot: {
    seconds: 0.25,
    volume: 0.5,
    draw: (sketch) => {
      sketch.sing(
        0.005,
        0.18,
        [1, 0.2],
        (part) => 280 * 3.1 ** (1 - part),
        (part) => 0.55 * Math.min(1, part * 20, (1 - part) * 6),
      );
      sketch.hiss(0.01, 2200, 1.4, 0.16, 0.03, 0.005);
    },
  },
  /** Comical wobble after getting hit by a weapon. */
  spinOut: {
    seconds: 0.6,
    volume: 0.55,
    draw: (sketch) => {
      sketch.sing(
        0.01,
        0.55,
        [1, 0.3, 0.1],
        (part) =>
          (580 - 290 * part) * (1 + 0.18 * Math.sin(2 * Math.PI * 8 * part)),
        (part) => 0.45 * Math.min(1, part * 12, (1 - part) * 5),
      );
      strike(sketch, WOOD, 0.02, 340, 0.45);
    },
  },
  /** For the last racer the music box runs out of spring. */
  lose: {
    seconds: TUNE_AT + 2.4,
    volume: 0.3,
    draw: (sketch) => {
      let at = TUNE_AT;
      let gap = 0.12;
      let speed = 1;
      for (const hz of [G5, C6, E6, G6, E6, C6]) {
        playMusicBox(sketch, [[at, hz * speed]]);
        at += gap;
        gap *= 1.4;
        speed *= 0.97;
      }
    },
  },
} satisfies Record<string, SoundRecipe>;

export type SoundName = keyof typeof RECIPES;

export const SOUNDS: Readonly<Record<SoundName, SoundRecipe>> = RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];

export function drawSound(
  name: SoundName,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const { seconds, isLoop, draw } = SOUNDS[name];
  const sketch = new SoundSketch(seconds, sampleRate, isLoop);
  draw(sketch, seconds);
  return sketch.finish();
}
