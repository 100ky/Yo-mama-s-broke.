import type { WorldSnapshot } from './types';

export interface Standing {
  id: string;
  /** Time of the whole race; null while the car is still racing. */
  totalMs: number | null;
}

/** Cars from the first place to the last one. */
export function getStandings({ race, cars }: WorldSnapshot): Standing[] {
  return [...cars]
    .sort((a, b) => a.place - b.place)
    .map(({ id, lapTimesMs }) => ({
      id,
      totalMs:
        lapTimesMs.length < race.totalLaps
          ? null
          : lapTimesMs.reduce((sum, lapMs) => sum + lapMs, 0),
    }));
}
