import { useMemo } from 'react';
import {
  createTrack,
  offsetFromCentre,
  type TrackDefinition,
  type TrackSample,
} from '../sim/track';
import type { Vec3 } from '../sim/types';

/** The plan looks down on the track at this angle, so heights are visible. */
const TILT = 0.76;
const GROUND = Math.sin(TILT);
const HEIGHT = Math.cos(TILT);
const MARGIN = 3;
/** The flight over a gap is drawn as an arc this high [m]. */
const FLIGHT_LIFT = 13;
/** Lower pillars would not be visible under the road [m]. */
const MIN_PILLAR = 2.5;
/** Centreline samples between two pillars. */
const PILLAR_STEP = 5;

interface Plan {
  viewBox: string;
  shadow: string;
  pillars: string;
  /** From the lower part of the track to the upper one, which can cross it. */
  layers: readonly { road: string; edges: string; centreline: string }[];
  openSides: string;
  flights: string;
  start: string;
}

const project = ({ x, y, z }: Vec3): [number, number] => [
  x,
  z * GROUND - y * HEIGHT,
];

function toPath(points: readonly Vec3[]): string {
  return `M${points.map((point) => project(point).map((value) => value.toFixed(1))).join('L')}`;
}

/** Continuous parts of the lap; each one ends with the sample behind it. */
function getRuns(
  samples: readonly TrackSample[],
  isIncluded: (sample: TrackSample) => boolean,
): TrackSample[][] {
  const runs: TrackSample[][] = [];
  let run: TrackSample[] | null = null;
  samples.forEach((sample, i) => {
    if (!isIncluded(sample)) {
      run = null;
      return;
    }
    if (!run) {
      run = [sample];
      runs.push(run);
    }
    run.push(samples[(i + 1) % samples.length]);
  });
  return runs;
}

function drawPlan(definition: TrackDefinition): Plan {
  const { samples, roadHalfWidth } = createTrack(definition);
  const highest = Math.max(...samples.map(({ y }) => y));

  const getEdge = (run: readonly TrackSample[], side: number) =>
    run.map((sample) => offsetFromCentre(sample, side * roadHalfWidth));
  const drawBand = (left: readonly Vec3[], right: readonly Vec3[]) =>
    `${toPath([...left, ...[...right].reverse()])}Z`;
  const drop = (points: readonly Vec3[]) =>
    points.map((point) => ({ ...point, y: 0 }));

  const layers = [false, true].map((isUpper) => {
    const runs = getRuns(
      samples,
      ({ y, hasRoad }) => hasRoad && y > highest / 2 === isUpper,
    );
    return {
      road: runs
        .map((run) => drawBand(getEdge(run, -1), getEdge(run, 1)))
        .join(''),
      edges: runs
        .flatMap((run) => [getEdge(run, -1), getEdge(run, 1)])
        .map(toPath)
        .join(''),
      centreline: runs.map(toPath).join(''),
    };
  });

  const openSides = getRuns(
    samples,
    ({ hasRoad, hasWalls }) => hasRoad && !hasWalls,
  )
    .flatMap((run) => [getEdge(run, -1), getEdge(run, 1)])
    .map(toPath)
    .join('');

  const flights = getRuns(samples, ({ hasRoad }) => !hasRoad).map((run) => {
    const [fromX, fromY] = project(run[0]);
    const [toX, toY] = project(run[run.length - 1]);
    const topY = (fromY + toY) / 2 - FLIGHT_LIFT;
    return `M${fromX} ${fromY}Q${(fromX + toX) / 2} ${topY} ${toX} ${toY}`;
  });

  const { x, y, z, dirX, dirZ } = samples[0];
  const ahead = (distance: number, lateral: number): Vec3 => ({
    x: x + dirX * distance - dirZ * lateral,
    y,
    z: z + dirZ * distance + dirX * lateral,
  });
  const start = [
    `${toPath([ahead(-1, -5), ahead(1, -5), ahead(1, 5), ahead(-1, 5)])}Z`,
    `${toPath([ahead(5, -3), ahead(10, 0), ahead(5, 3)])}Z`,
  ];

  const edges = [...getEdge(samples, -1), ...getEdge(samples, 1)];
  const drawn = [...edges, ...drop(edges)].map(project);
  const left = Math.min(...drawn.map(([u]) => u)) - MARGIN;
  const right = Math.max(...drawn.map(([u]) => u)) + MARGIN;
  const top = Math.min(...drawn.map(([, v]) => v)) - MARGIN;
  const bottom = Math.max(...drawn.map(([, v]) => v)) + MARGIN;

  return {
    viewBox: [left, top, right - left, bottom - top]
      .map((value) => value.toFixed(1))
      .join(' '),
    shadow: getRuns(samples, (sample) => sample.y > 0)
      .map((run) => drawBand(drop(getEdge(run, -1)), drop(getEdge(run, 1))))
      .join(''),
    pillars: samples
      .filter((sample, i) => i % PILLAR_STEP === 0 && sample.y > MIN_PILLAR)
      .map((sample) => toPath([sample, { ...sample, y: 0 }]))
      .join(''),
    layers,
    openSides,
    flights: flights.join(''),
    start: start.join(''),
  };
}

/** Drawing of the whole track, as in the leaflet of an old toy race track. */
export function TrackPlan({ track }: { track: TrackDefinition }) {
  const plan = useMemo(() => drawPlan(track), [track]);

  return (
    <svg viewBox={plan.viewBox} aria-hidden="true" className="h-full w-full">
      <path d={plan.shadow} className="fill-ink-pale" />
      <path
        d={plan.pillars}
        className="stroke-ink-light/50"
        strokeWidth={2.5}
        fill="none"
      />
      {plan.layers.map(({ road, edges, centreline }) => (
        <g key={road} fill="none">
          <path d={edges} className="stroke-white" strokeWidth={2.5} />
          <path d={road} className="fill-ink" />
          <path d={centreline} className="stroke-ink-pale" strokeWidth={0.8} />
        </g>
      ))}
      {plan.openSides && (
        <path
          d={plan.openSides}
          className="stroke-amber-400"
          strokeWidth={2.4}
          strokeDasharray="3 2"
          fill="none"
        />
      )}
      <path
        d={plan.flights}
        className="stroke-crayon"
        strokeWidth={2}
        strokeDasharray="4 3"
        fill="none"
      />
      <path d={plan.start} className="fill-white" />
    </svg>
  );
}
