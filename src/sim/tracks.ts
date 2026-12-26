import type { TrackDefinition } from './track';

/** One lap around the floor of the living room and the kitchen. */
export const LIVING_ROOM_TRACK: TrackDefinition = {
  id: 'living-room',
  name: 'Obývák',
  note: 'Dlouhý okruh po podlaze',
  laps: 3,
  roadHalfWidth: 5.5,
  corners: [
    { x: -66, z: 48, radius: 20 },
    { x: -76, z: 2, radius: 15 },
    { x: -40, z: -4, radius: 11 },
    { x: -46, z: -50, radius: 14 },
    { x: 6, z: -52, radius: 12 },
    { x: 6, z: 2, radius: 7.5 },
    { x: 21.5, z: 2, radius: 7.5 },
    { x: 24, z: -52, radius: 12 },
    { x: 74, z: -46, radius: 18 },
    { x: 68, z: 48, radius: 20 },
  ],
};

/**
 * Up the ramp to the kitchen counter, around the cake on the table and off its
 * edge down to the bench. The start is on the floor.
 */
export const SNACK_TRACK: TrackDefinition = {
  id: 'snack',
  name: 'Svačina',
  note: 'Na stůl a skokem dolů',
  laps: 3,
  roadHalfWidth: 5,
  corners: [
    { x: 24, z: 32 },
    // The ramp has to end before the edge of the counter, not in the bend on it
    { x: -56, z: 32, y: 24.3 },
    { x: -73, z: 32, y: 24.3, radius: 16 },
    { x: -73, z: 0, y: 24.3, radius: 16 },
    { x: -42, z: 0, y: 24.3, radius: 16 },
    { x: -24, z: -8, y: 24.3, radius: 16 },
    { x: -6, z: 0, y: 24.3, radius: 16 },
    { x: 7, z: 0, y: 24.3 },
    { x: 22, z: 0, y: 27.3, jump: true },
    { x: 40, z: 0, y: 17.5 },
    { x: 62, z: 0, y: 14.7 },
    { x: 91, z: 0, y: 11.5, radius: 16 },
    { x: 91, z: 32, y: 3, radius: 16 },
    { x: 54, z: 32 },
  ],
};

export const AQUARIUM_WATER_Y = 22.5;

/** Through a glass tunnel under the water, then over the water by a jump. */
export const AQUARIUM_TRACK: TrackDefinition = {
  id: 'aquarium',
  name: 'Akvárium',
  note: 'Pod vodou i nad ní',
  laps: 3,
  roadHalfWidth: 5,
  waterY: AQUARIUM_WATER_Y,
  corners: [
    { x: -28, z: 0, y: 1.5 },
    { x: 28, z: 0, y: 1.5 },
    { x: 47, z: 0, y: 4, radius: 13 },
    { x: 47, z: -46, y: 13, radius: 13 },
    { x: 0, z: -46, y: 23, radius: 13 },
    { x: 0, z: -21, y: 26.8 },
    { x: 0, z: -7, y: 29.8, jump: true },
    { x: 0, z: 7, y: 28 },
    { x: 0, z: 19, y: 26.5 },
    { x: 0, z: 46, y: 21, radius: 13 },
    { x: -78, z: 46, y: 4, radius: 13 },
    { x: -78, z: 0, y: 0, radius: 13 },
  ],
};

/** In the order of the menu; the first one is picked at the beginning. */
export const TRACKS: readonly TrackDefinition[] = [
  SNACK_TRACK,
  AQUARIUM_TRACK,
  LIVING_ROOM_TRACK,
];
