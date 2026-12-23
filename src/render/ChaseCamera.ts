import * as THREE from 'three';
import type { Track, TrackSample } from '../sim/track';
import type { CarVisualRig } from './CarVisualRig';

/** Catch-up rates [1/s]; the same feel at 60 and 240 Hz. */
const FOLLOW_RATE = 7.7;
const PITCH_RATE = 6;
const BEHIND = 10.5;
const ABOVE = 5.2;
/** The camera looks at a point this far in front of the car and above it [m]. */
const LOOK_AHEAD = 2.5;
const LOOK_ABOVE = 1;

/** Point above the centreline, measured from the start line [m]. */
interface StartPoint {
  ahead: number;
  height: number;
}

/** Slow move of the camera from place to place while it turns from look to look. */
interface StartShot {
  from: StartPoint;
  to: StartPoint;
  lookFrom: StartPoint;
  lookTo: StartPoint;
}

/** The children put the toys on the grid; the camera stays above the gate. */
const INTRO: StartShot = {
  from: { ahead: 14, height: 13.5 },
  to: { ahead: 3.5, height: 13.8 },
  lookFrom: { ahead: -12, height: 13.5 },
  lookTo: { ahead: -12.5, height: 4 },
};

/** Behind the menu the children wait with the toys in their hands. */
const PORTRAIT: StartShot = {
  from: { ahead: 17, height: 15 },
  to: { ahead: 11, height: 16 },
  lookFrom: { ahead: -12, height: 15 },
  lookTo: { ahead: -12, height: 14.5 },
};
const PORTRAIT_SECONDS = 6;
/** Then the camera flies along the track, but not back into the children [m]. */
const TOUR_FROM = 6;
const TOUR_TO = -48;
const TOUR_SPEED = 15;
const TOUR_HEIGHT = 9;
const TOUR_LOOK_AHEAD = 30;

/** How much of the way to its goal something makes in one frame. */
const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Looks at the race from behind the player's car and leans with the road. */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly goal = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly tourLookAt = new THREE.Vector3();
  private pitch = 0;
  /** Time since the camera last looked at the children in the menu [s]. */
  private tourTime = 0;
  private needsCut = true;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.5, 300);
  }

  /** The next frame jumps right to its place and the tour starts again. */
  cut(): void {
    this.needsCut = true;
    this.tourTime = 0;
  }

  follow(car: CarVisualRig, dt: number): void {
    const { position } = car.root;
    const pitch = Math.asin(car.forward.y);
    this.pitch +=
      (pitch - this.pitch) * (this.needsCut ? 1 : approach(PITCH_RATE, dt));

    const sinYaw = Math.sin(car.yaw);
    const cosYaw = Math.cos(car.yaw);
    const sin = Math.sin(this.pitch);
    const cos = Math.cos(this.pitch);
    const behind = BEHIND * cos + ABOVE * sin;
    this.goal.set(
      position.x + sinYaw * behind,
      position.y - BEHIND * sin + ABOVE * cos,
      position.z + cosYaw * behind,
    );
    this.camera.position.lerp(
      this.goal,
      this.needsCut ? 1 : approach(FOLLOW_RATE, dt),
    );
    this.needsCut = false;

    this.lookAt.set(
      position.x - sinYaw * LOOK_AHEAD * cos,
      position.y + LOOK_ABOVE + LOOK_AHEAD * sin,
      position.z - cosYaw * LOOK_AHEAD * cos,
    );
    this.camera.lookAt(this.lookAt);
  }

  /** Moves in while the toys get to the grid; `t` goes from 0 to 1. */
  intro({ samples }: Track, t: number): void {
    this.film(INTRO, samples[0], t);
  }

  /** The children with the toys and a slow flight along the track, on and on. */
  tour(track: Track, dt: number): void {
    this.tourTime += dt;
    const distance =
      TOUR_FROM + (this.tourTime - PORTRAIT_SECONDS) * TOUR_SPEED;
    if (distance > track.length + TOUR_TO) this.tourTime = 0;
    if (this.tourTime < PORTRAIT_SECONDS) {
      this.film(PORTRAIT, track.samples[0], this.tourTime / PORTRAIT_SECONDS);
      return;
    }

    this.findTourPoint(track, distance, TOUR_HEIGHT, this.goal);
    this.findTourPoint(track, distance + TOUR_LOOK_AHEAD, 0, this.lookAt);
    const part = this.needsCut ? 1 : approach(1.6, dt);
    this.camera.position.lerp(this.goal, part);
    this.tourLookAt.lerp(this.lookAt, part);
    this.camera.lookAt(this.tourLookAt);
    this.needsCut = false;
    this.pitch = 0;
  }

  private film(shot: StartShot, line: TrackSample, t: number): void {
    const part = THREE.MathUtils.smoothstep(t, 0, 1);
    const { from, to, lookFrom, lookTo } = shot;
    this.findStartPoint(line, from, to, part, this.camera.position);
    this.findStartPoint(line, lookFrom, lookTo, part, this.lookAt);
    this.camera.lookAt(this.lookAt);
    // Whatever comes next is another shot
    this.needsCut = true;
  }

  private findStartPoint(
    line: TrackSample,
    from: StartPoint,
    to: StartPoint,
    part: number,
    target: THREE.Vector3,
  ): void {
    const ahead = THREE.MathUtils.lerp(from.ahead, to.ahead, part);
    target.set(
      line.x + line.dirX * ahead,
      line.y + THREE.MathUtils.lerp(from.height, to.height, part),
      line.z + line.dirZ * ahead,
    );
  }

  private findTourPoint(
    { samples, spacing }: Track,
    distance: number,
    height: number,
    target: THREE.Vector3,
  ): void {
    const { x, y, z } =
      samples[Math.floor(distance / spacing) % samples.length];
    target.set(x, y + height, z);
  }
}
