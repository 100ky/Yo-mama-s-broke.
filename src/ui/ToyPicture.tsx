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
    <WindUpKey at={[-1.12, 0.7]} />
    <Block from={[1.18, 0.22]} to={[1.4, 0.36]} round={0.06} fill={STEEL} />
    <Block from={[-1.36, 0.22]} to={[-1.12, 0.36]} round={0.06} fill={STEEL} />
    {/* Vintage driver with red helmet and white goggles */}
    <Disc at={[-0.14, 1.05]} r={0.23} fill="#e6b68c" />
    <path d="M-.38 1.06a.24.24 0 0 1 .48 0Z" fill={RED} />
    <Disc at={[0.04, 1.09]} r={0.09} fill={GLASS} />
    {/* Open-cockpit roadster body */}
    <path
      d="M-1.15.28H1.14Q1.28.34 1.22.62Q1.12.78.84.8H.28Q.16.66 0 .64H-.42Q-.6.68-.68.94Q-.96.98-1.14.78Q-1.28.56-1.15.28Z"
      fill={RED}
    />
    {/* Windshield */}
    <path d="M.24.78.42 1.08.34 1.1.16.78Z" fill={GLASS} />
    {/* Side exhaust pipe */}
    <Block from={[-0.45, 0.23]} to={[0.45, 0.31]} round={0.04} fill={STEEL} />
    <Disc at={[1.12, 0.65]} r={0.13} fill={YELLOW} />
    {/* Number 8 badge */}
    <Disc at={[0.56, 0.54]} r={0.18} fill={WHITE} />
    <g strokeWidth={0.055}>
      <circle cx={0.56} cy={0.605} r={0.05} />
      <circle cx={0.56} cy={0.485} r={0.065} />
    </g>
    {/* Chunky vintage racing wheels */}
    {[-0.82, 0.82].map((x) => (
      <g key={x}>
        <Disc at={[x, 0.34]} r={0.34} fill={INK} />
        <Disc at={[x, 0.34]} r={0.19} fill={CREAM} isPlain />
        <Disc at={[x, 0.34]} r={0.09} fill={RED} isPlain />
      </g>
    ))}
  </>
);

const DUCK = (
  <>
    <WindUpKey at={[-0.98, 0.94]} />
    <path d="M-.64 1.05-1.24 1.54Q-1.08 1.62-.34 1.4Z" fill={YELLOW} />
    {/* Wooden cart base */}
    <Block from={[-1.12, 0.36]} to={[1.12, 0.52]} round={0.05} fill="#cfa162" />
    <Block from={[-1.06, 0.4]} to={[1.06, 0.48]} fill={GREEN} />
    <Disc at={[1.23, 0.44]} r={0.09} fill={WHITE} />
    {/* Plump body */}
    <Disc at={[-0.08, 1.02]} r={0.86} ry={0.52} fill={YELLOW} />
    {/* Head & neck */}
    <path
      d="M.16 1.2Q.22 1.64.26 1.74Q.36 2.12.7 2.12Q1.1 2.08 1.12 1.7Q1.1 1.42.9 1.28Q.92 1.08.68.92Z"
      fill={YELLOW}
    />
    {/* Sailor cap */}
    <path d="M.36 2.06.92 1.98.98 2.14.32 2.22Z" fill={WHITE} />
    <path d="M.34 2.03.93 1.95.94 2.04.35 2.12Z" fill="#2e6496" />
    {/* Collar & bow tie */}
    <path
      d="M.22 1.4Q.56 1.2.9 1.32L.88 1.16Q.56 1.04.22 1.24Z"
      fill="#2e6496"
    />
    <Disc at={[0.84, 1.24]} r={0.1} ry={0.07} fill={RED} />
    {/* Broad smiling duckbill */}
    <path
      d="M1.02 1.76Q1.48 1.76 1.5 1.62Q1.34 1.58 1.18 1.58Q1.36 1.52 1.3 1.46Q1.08 1.44.96 1.54Z"
      fill={ORANGE}
    />
    {/* Expressive eye + rosy cheek */}
    <Disc at={[0.78, 1.78]} r={0.13} ry={0.14} fill={WHITE} />
    <Disc at={[0.82, 1.77]} r={0.065} ry={0.08} fill={INK} isPlain />
    <Disc at={[0.85, 1.8]} r={0.024} fill={WHITE} isPlain />
    <Disc at={[0.84, 1.56]} r={0.07} ry={0.05} fill="#e87b6f" isPlain />
    {/* Two-tone wooden wing */}
    <path
      d="M-.74 1.14Q-.36 1.32.22 1.12Q.2.72-.22.68Q-.64.7-.74 1.14Z"
      fill={ORANGE}
    />
    {/* Chunky wooden wheels with flower hubs */}
    {[-0.78, 0.78].map((x) => (
      <g key={x}>
        <Disc at={[x, 0.34]} r={0.34} fill={RED} />
        <Disc at={[x, 0.34]} r={0.14} fill={WHITE} isPlain />
        <Disc at={[x, 0.34]} r={0.06} fill={YELLOW} isPlain />
        {[0, 90, 180, 270].map((deg) => (
          <Disc
            key={deg}
            at={[
              x + Math.cos((deg * Math.PI) / 180) * 0.22,
              0.34 + Math.sin((deg * Math.PI) / 180) * 0.22,
            ]}
            r={0.045}
            fill={WHITE}
            isPlain
          />
        ))}
      </g>
    ))}
  </>
);

const ENGINE = (
  <>
    {/* Cartoon smoke puffs from chimney */}
    <Disc at={[0.96, 2.26]} r={0.16} ry={0.14} fill={WHITE} />
    <Disc at={[0.66, 2.38]} r={0.21} ry={0.17} fill={WHITE} />
    <Disc at={[0.26, 2.42]} r={0.24} ry={0.18} fill={WHITE} />
    <Block from={[-1.42, 0.5]} to={[-1.24, 0.66]} fill={STEEL} />
    <Block from={[1.24, 0.5]} to={[1.42, 0.66]} fill={STEEL} />
    {/* Front cowcatcher */}
    <path d="M1.24.66 1.54.2H1.18Z" fill={RED} />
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
  'tin-car': { viewBox: '-1.86 -1.55 3.45 1.65', drawing: TIN_CAR },
  duck: { viewBox: '-1.7 -2.35 3.35 2.45', drawing: DUCK },
  engine: { viewBox: '-1.6 -2.7 3.3 2.8', drawing: ENGINE },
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
