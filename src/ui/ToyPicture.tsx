import type { ReactNode } from 'react';
import type { ToyKind } from '../sim/racers';

const INK = '#1f2857';
const RED = '#d9382a';
const ORANGE = '#ef7d1a';
const YELLOW = '#ffc21f';
const GREEN = '#3d9152';
const TEAL = '#3f93a6';
const PALE_TIN = '#a9d3da';
const GLASS = '#7fc3d8';
const CREAM = '#f8ecd2';
const STEEL = '#c6ccd6';
const BRASS = '#e3b341';
const WHITE = '#ffffff';

type Point = readonly [x: number, y: number];

interface PartProps {
  fill: string;
  /** Printed without an outline. */
  isPlain?: boolean;
}

function Disc({
  at: [x, y],
  r,
  ry = r,
  fill,
  isPlain,
}: PartProps & { at: Point; r: number; ry?: number }) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={r}
      ry={ry}
      fill={fill}
      stroke={isPlain ? 'none' : undefined}
    />
  );
}

function Block({
  from: [left, bottom],
  to: [right, top],
  round = 0.03,
  fill,
}: PartProps & { from: Point; to: Point; round?: number }) {
  return (
    <rect
      x={left}
      y={bottom}
      width={right - left}
      height={top - bottom}
      rx={round}
      fill={fill}
    />
  );
}

/** Butterfly key of the spring; `at` is where it comes out of the toy. */
function WindUpKey({ at: [x, y] }: { at: Point }) {
  return (
    <>
      <path d={`M${x} ${y}h-.3`} strokeWidth={0.13} />
      {[-0.2, 0.2].map((side) => (
        <g key={side}>
          <Disc at={[x - 0.42, y + side]} r={0.17} ry={0.19} fill={BRASS} />
          <Disc at={[x - 0.42, y + side]} r={0.06} ry={0.07} fill={WHITE} />
        </g>
      ))}
    </>
  );
}

const TIN_CAR = (
  <>
    <WindUpKey at={[-1.2, 0.74]} />
    <Block from={[1.2, 0.24]} to={[1.42, 0.38]} round={0.06} fill={STEEL} />
    <Block from={[-1.42, 0.24]} to={[-1.2, 0.38]} round={0.06} fill={STEEL} />
    <path
      d="M-1.2.26H1.16Q1.27.3 1.24.52Q1.2.68.98.72L.4.8Q.26 1.12.05 1.16Q-.3 1.22-.55 1.12Q-.8.98-.9.78Q-1.2.74-1.25.5Q-1.27.3-1.2.26Z"
      fill={RED}
    />
    <path
      d="M-.88.8Q-.8.98-.55 1.12Q-.3 1.22.05 1.16Q.26 1.12.4.8Z"
      fill={CREAM}
    />
    <path d="M.27.84.06 1.05-.18 1.07V.84Z" fill={GLASS} />
    <path d="M-.3.84V1.07L-.5 1.03-.72.84Z" fill={GLASS} />
    <path
      d="M-1.22.64H.2Q.9.62 1.2.52Q.7.48.2.42H-1.22Z"
      fill={CREAM}
      stroke="none"
    />
    <Disc at={[1.13, 0.6]} r={0.12} ry={0.13} fill={YELLOW} />
    {[-0.82, 0.82].map((x) => (
      <g key={x}>
        <path d={`M${x - 0.44}.34a.44.4 0 0 1 .88 0Z`} fill={RED} />
        <Disc at={[x, 0.32]} r={0.31} fill={INK} />
        <Disc at={[x, 0.32]} r={0.17} fill={CREAM} isPlain />
        <Disc at={[x, 0.32]} r={0.07} fill={RED} isPlain />
      </g>
    ))}
    <Disc at={[0.02, 0.56]} r={0.2} fill={WHITE} />
    <g strokeWidth={0.06}>
      <circle cx={0.02} cy={0.625} r={0.055} />
      <circle cx={0.02} cy={0.5} r={0.07} />
    </g>
  </>
);

const DUCK = (
  <>
    <WindUpKey at={[-1.02, 0.92]} />
    <path d="M-.7 1.05-1.36 1.52Q-1.2 1.6-.4 1.4Z" fill={YELLOW} />
    <Block from={[-1.16, 0.36]} to={[1.16, 0.52]} fill={GREEN} />
    <Disc at={[1.27, 0.43]} r={0.08} fill={WHITE} />
    <Disc at={[-0.1, 0.99]} r={0.94} ry={0.5} fill={YELLOW} />
    <path
      d="M.2 1.2Q.3 1.6.2 1.7Q.3 2.05.62 2.05Q1.02 2.02 1.04 1.66Q1.02 1.42.86 1.3Q.9 1.1.7.95Z"
      fill={YELLOW}
    />
    <path d="M.2 1.42Q.55 1.24.92 1.36L.9 1.2Q.55 1.08.2 1.26Z" fill={TEAL} />
    <path
      d="M1 1.74Q1.44 1.74 1.46 1.62Q1.3 1.6 1.2 1.6Q1.36 1.55 1.3 1.5Q1.1 1.46.98 1.54Z"
      fill={ORANGE}
    />
    <Disc at={[0.78, 1.77]} r={0.11} ry={0.13} fill={WHITE} />
    <Disc at={[0.81, 1.76]} r={0.05} ry={0.07} fill={INK} isPlain />
    <path
      d="M-.78 1.16Q-.4 1.3.22 1.14Q.2.76-.24.72Q-.66.74-.78 1.16Z"
      fill={ORANGE}
    />
    {[-0.76, 0.76].map((x) => (
      <g key={x}>
        <Disc at={[x, 0.32]} r={0.31} fill={RED} />
        <Disc at={[x, 0.32]} r={0.1} fill={WHITE} isPlain />
        <Disc at={[x, 0.52]} r={0.045} fill={WHITE} isPlain />
        <Disc at={[x - 0.17, 0.22]} r={0.045} fill={WHITE} isPlain />
        <Disc at={[x + 0.17, 0.22]} r={0.045} fill={WHITE} isPlain />
      </g>
    ))}
  </>
);

const ENGINE = (
  <>
    <WindUpKey at={[-1.16, 1]} />
    <Block from={[-1.42, 0.5]} to={[-1.24, 0.66]} fill={STEEL} />
    <Block from={[1.24, 0.5]} to={[1.42, 0.66]} fill={STEEL} />
    <Block from={[-1.26, 0.4]} to={[1.26, 0.68]} fill={INK} />
    <path d="M.9 1.5.86 1.98H1.2L1.15 1.5Z" fill={INK} />
    <Block from={[0.78, 1.94]} to={[1.28, 2.06]} round={0.05} fill={BRASS} />
    <path d="M.12 1.45Q.12 1.76.3 1.76Q.48 1.76.48 1.45Z" fill={BRASS} />
    <Block from={[-0.4, 0.74]} to={[0.95, 1.52]} fill={GREEN} />
    {[-0.12, 0.22, 0.56].map((x) => (
      <Block
        key={x}
        from={[x - 0.04, 0.74]}
        to={[x + 0.04, 1.52]}
        fill={BRASS}
      />
    ))}
    <Block from={[0.88, 0.7]} to={[1.24, 1.56]} fill={INK} />
    <Block from={[1.22, 0.86]} to={[1.32, 1.4]} round={0.05} fill={STEEL} />
    <Block from={[-1.14, 0.74]} to={[-0.32, 1.74]} fill={RED} />
    <Block from={[-0.97, 1.16]} to={[-0.49, 1.6]} fill={GLASS} />
    <Block from={[-1.32, 1.7]} to={[-0.16, 1.9]} round={0.1} fill={CREAM} />
    <Block from={[-1.3, 0.68]} to={[1.3, 0.8]} fill={RED} />
    {[-0.74, 0, 0.74].map((x) => (
      <g key={x}>
        <Disc at={[x, 0.35]} r={0.34} fill={STEEL} />
        <Disc at={[x, 0.35]} r={0.22} fill={RED} />
      </g>
    ))}
    <Block from={[-0.86, 0.42]} to={[0.86, 0.53]} round={0.05} fill={STEEL} />
    {[-0.74, 0, 0.74].map((x) => (
      <Disc key={x} at={[x, 0.475]} r={0.06} fill={BRASS} />
    ))}
  </>
);

/** Arm that hangs from the shoulder until it is turned. */
function RobotArm({ x, turn }: { x: number; turn: number }) {
  return (
    <g transform={`translate(${x} 1.3) rotate(${turn})`}>
      <Block from={[-0.1, -0.52]} to={[0.1, 0]} fill={STEEL} />
      <Block from={[-0.15, -0.64]} to={[0.15, -0.48]} round={0.05} fill={RED} />
      <path
        d="M-.12-.68Q-.18-.92-.04-.94M.14-.68Q.2-.92.06-.94"
        strokeWidth={0.1}
      />
      <Disc at={[0, 0]} r={0.16} fill={PALE_TIN} />
    </g>
  );
}

const ROBOT = (
  <>
    <path d="M0 1.9V2.2" strokeWidth={0.08} />
    <Disc at={[0, 2.24]} r={0.1} fill={RED} />
    <RobotArm x={0.72} turn={14} />
    <RobotArm x={-0.72} turn={-142} />
    {[-0.32, 0.32].map((x) => (
      <g key={x}>
        <Block from={[x - 0.16, 0.2]} to={[x + 0.16, 0.7]} fill={STEEL} />
        <Block
          from={[x - 0.27, 0]}
          to={[x + 0.27, 0.26]}
          round={0.08}
          fill={RED}
        />
      </g>
    ))}
    <Block from={[-0.6, 0.62]} to={[0.6, 1.46]} round={0.05} fill={TEAL} />
    <Block from={[-0.44, 0.76]} to={[0.44, 1.32]} fill={CREAM} />
    <Disc at={[-0.18, 1.08]} r={0.17} fill={WHITE} />
    <path d="M-.18 1.08-.1 1.19" stroke={RED} />
    {[RED, YELLOW, GREEN].map((fill, i) => (
      <Disc
        key={fill}
        at={[0.1 + i * 0.13, 1.17]}
        r={0.045}
        fill={fill}
        isPlain
      />
    ))}
    <Block from={[0.06, 0.88]} to={[0.36, 1.02]} fill={INK} />
    <Disc at={[-0.46, 1.72]} r={0.09} ry={0.13} fill={RED} />
    <Disc at={[0.46, 1.72]} r={0.09} ry={0.13} fill={RED} />
    <Block
      from={[-0.42, 1.48]}
      to={[0.42, 1.96]}
      round={0.07}
      fill={PALE_TIN}
    />
    {[-0.18, 0.18].map((x) => (
      <g key={x}>
        <Disc at={[x, 1.78]} r={0.13} fill={WHITE} />
        <Disc at={[x, 1.78]} r={0.06} fill={RED} isPlain />
      </g>
    ))}
    <path d="M-.2 1.58H.2" strokeWidth={0.1} strokeDasharray=".05 .05" />
  </>
);

/**
 * Drawn from the side in the units of the 3D models: x forwards, y upwards from
 * the ground. Only the robot faces the reader.
 */
const PICTURES: Record<ToyKind, { viewBox: string; drawing: ReactNode }> = {
  'tin-car': { viewBox: '-1.86 -1.5 3.4 1.6', drawing: TIN_CAR },
  duck: { viewBox: '-1.7 -2.2 3.3 2.3', drawing: DUCK },
  engine: { viewBox: '-1.85 -2.2 3.4 2.3', drawing: ENGINE },
  robot: { viewBox: '-1.35 -2.42 2.7 2.5', drawing: ROBOT },
};

/** The toy as printed in the leaflet. */
export function ToyPicture({ toy }: { toy: ToyKind }) {
  const { viewBox, drawing } = PICTURES[toy];
  return (
    <svg viewBox={viewBox} aria-hidden="true" className="h-full w-full">
      <g
        transform="scale(1 -1)"
        fill="none"
        stroke={INK}
        strokeWidth={0.065}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {drawing}
      </g>
    </svg>
  );
}
