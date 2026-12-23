import * as THREE from 'three';
import { LocalSession } from '../session/LocalSession';
import type { SessionDriver } from '../session/SessionDriver';
import type { RacerDefinition } from '../sim/racers';
import { createTrack, type Track, type TrackDefinition } from '../sim/track';
import { PLAYER_CAR_ID } from '../sim/types';
import type { CarVisualRig } from './CarVisualRig';
import { Children } from './children/Children';
import { createRoom } from './rooms/createRoom';
import type { Room } from './rooms/Room';
import { TrackBuilder } from './TrackBuilder';
import { createToyRig } from './toys/createToyRig';

/** One track with its room, toys, children and race. Another track means another stage. */
export class Stage {
  readonly root = new THREE.Group();
  readonly definition: TrackDefinition;
  readonly track: Track;
  readonly session: SessionDriver;
  readonly playerIndex: number;
  /** The race can be simulated. */
  isReady = false;

  /** One toy for every car, in the order of snapshot.cars. */
  private readonly rigs: readonly CarVisualRig[];
  private readonly room: Room;
  private readonly trackBuilder: TrackBuilder;
  private readonly children: Children;
  private isDisposed = false;

  constructor(definition: TrackDefinition, racers: readonly RacerDefinition[]) {
    this.definition = definition;
    this.track = createTrack(definition);
    this.session = new LocalSession(this.track, racers);
    this.playerIndex = racers.findIndex(({ id }) => id === PLAYER_CAR_ID);

    this.room = createRoom(definition, this.track);
    this.trackBuilder = new TrackBuilder(this.track);
    this.rigs = racers.map(({ toy }) => createToyRig(toy));
    this.children = new Children(
      this.track,
      this.rigs,
      this.room.lookouts,
      this.playerIndex,
    );
    this.root.add(this.room.root, this.trackBuilder.root, this.children.root);
    for (const { root } of this.rigs) {
      this.root.add(root);
    }
  }

  get player(): CarVisualRig {
    return this.rigs[this.playerIndex];
  }

  async init(): Promise<void> {
    await this.session.init();
    if (this.isDisposed) {
      this.session.dispose();
      return;
    }
    this.isReady = true;
  }

  /** Back to the grid, where the children hold the toys. */
  restart(): void {
    this.session.restart();
    this.children.reset();
  }

  /** Draws the moment between the last two ticks; `dt` is the length of the frame [s]. */
  sync(alpha: number, dt: number): void {
    const prev = this.session.getPreviousSnapshot();
    const curr = this.session.getCurrentSnapshot();
    for (let i = 0; i < this.rigs.length; i += 1) {
      this.rigs[i].syncFromSnapshot(prev.cars[i], curr.cars[i], alpha);
    }
    this.children.update(curr, dt);
    this.room.followCars(curr.cars);
  }

  /** What depends on the camera of this frame. */
  adaptToCamera(
    dt: number,
    camera: THREE.Vector3,
    haze: THREE.Fog,
    clearHaze: THREE.Fog,
  ): void {
    this.room.animate(dt, camera, haze, clearHaze);
    // Toys that would hide the player's one become see-through
    for (const rig of this.rigs) {
      if (rig !== this.player) rig.fadeNear(camera);
    }
  }

  dispose(): void {
    this.isDisposed = true;
    this.root.removeFromParent();
    for (const rig of this.rigs) {
      rig.dispose();
    }
    this.children.dispose();
    this.trackBuilder.dispose();
    this.room.dispose();
    this.session.dispose();
  }
}
