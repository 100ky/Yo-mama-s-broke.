import * as THREE from 'three';
import type { Track, TrackSample } from '../sim/track';
import { LEAFLET_SHARE } from '../store/menuLayout';
import type { CarVisualRig } from './CarVisualRig';
import type { View } from './children/Children';

/** Catch-up rates [1/s]; the same feel at 60 and 240 Hz. */
const FOLLOW_RATE = 7.7;
const PITCH_RATE = 6;
const BEHIND = 10.5;
const ABOVE = 5.2;
/** The camera looks at a point this far in front of the car and above it [m]. */
const LOOK_AHEAD = 2.5;
const LOOK_ABOVE = 1;
/** Half of the height of the picture at the distance of 1 m. */
const HALF_VIEW = Math.tan(THREE.MathUtils.degToRad(31));
const BASE_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(HALF_VIEW));
const BOOST_FOV_KICK = 6;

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

/** The menu shows the children with the toy for this long. */
const PORTRAIT_SECONDS = 14;
/** Half of the width that both children need at the distance of 1 m. */
const PORTRAIT_HALF_WIDTH = 0.46;
/** Then the camera flies along the whole track [m]. */
const TOUR_FROM = 6;
const TOUR_SPEED = 20;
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
  /** Time since the camera last turned to the children in the menu [s]. */
  private tourTime = 0;
  private time = 0;
  private needsCut = true;

  constructor(aspect: number) {
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(HALF_VIEW));
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.5, 300);
  }

  /** The next frame jumps right to its place; the menu begins with the children. */
  cut(): void {
    this.needsCut = true;
    this.showToy();
  }

  /** The menu goes on with the children, who hold the picked toy. */
  showToy(): void {
    this.tourTime = 0;
  }

  /** The menu goes on with the flight along the picked track. */
  showTrack(): void {
    this.needsCut = true;
    this.tourTime = PORTRAIT_SECONDS;
  }

  /** The menu shows the children now, not the track. */
  get isAtChildren(): boolean {
    return this.tourTime < PORTRAIT_SECONDS;
  }

  follow(car: CarVisualRig, dt: number, isBoosting = false): void {
    this.fillScreen();
    const targetFov = BASE_FOV + (isBoosting ? BOOST_FOV_KICK : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * approach(8, dt);
      this.camera.updateProjectionMatrix();
    }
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
    this.fillScreen();
    this.film(INTRO, samples[0], t);
  }

  /** The children with the toy and a flight along the track, on and on. */
  tour(track: Track, { eye, target }: View, dt: number): void {
    this.time += dt;
    this.tourTime += dt;
    const distance =
      TOUR_FROM + (this.tourTime - PORTRAIT_SECONDS) * TOUR_SPEED;
    if (distance > track.length) this.tourTime = 0;
    this.leaveRoomForLeaflet(this.isAtChildren ? PORTRAIT_HALF_WIDTH : 0);
    if (this.isAtChildren) {
      const { camera } = this;
      camera.position.copy(eye);
      camera.lookAt(target);
      camera.translateX(Math.sin(this.time * 0.4) * 0.6);
      camera.translateY(Math.sin(this.time * 0.27) * 0.4);
      camera.lookAt(target);
      this.needsCut = true;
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

  /**
   * Moves the middle of the picture into the part of the screen next to the
   * leaflet and makes it large enough there, at least `halfWidth` to both sides.
   */
  private leaveRoomForLeaflet(halfWidth: number): void {
    const { camera } = this;
    const { aspect } = camera;
    const width = aspect > 1 ? 1 - LEAFLET_SHARE : 1;
    const height = aspect > 1 ? 1 : 1 - LEAFLET_SHARE;
    const halfView = Math.max(HALF_VIEW, (halfWidth * height) / width / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfView / height));
    camera.setViewOffset(
      aspect,
      1,
      ((1 - width) / 2) * aspect,
      (1 - height) / 2,
      aspect,
      1,
    );
  }

  private fillScreen(): void {
    const { camera } = this;
    if (!camera.view?.enabled) return;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(HALF_VIEW));
    camera.clearViewOffset();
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
