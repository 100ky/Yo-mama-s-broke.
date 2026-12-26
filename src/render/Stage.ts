import * as THREE from 'three';
import { LocalSession } from '../session/LocalSession';
import type { SessionDriver } from '../session/SessionDriver';
import type { RacerDefinition, ToyKind } from '../sim/racers';
import { createTrack, type Track, type TrackDefinition } from '../sim/track';
import { PLAYER_CAR_ID } from '../sim/types';
import type { CarVisualRig } from './CarVisualRig';
import { Children, type View } from './children/Children';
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

  private readonly toys = new Map<ToyKind, CarVisualRig>();
  /** One toy for every car, in the order of snapshot.cars. */
  private readonly rigs: CarVisualRig[] = [];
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
    for (const { toy } of racers) {
      this.toys.set(toy, createToyRig(toy));
    }
    this.lineUp(racers);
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

  /** View of the children who show the player's toy in the menu. */
  get portrait(): View {
    return this.children.portrait;
  }

  /** The same toys go to other cars after the player has picked one. */
  lineUp(racers: readonly RacerDefinition[]): void {
    racers.forEach(({ toy }, i) => {
      const rig = this.toys.get(toy);
      if (rig) this.rigs[i] = rig;
    });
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
    this.children.root.visible = true;
    for (const { root } of this.rigs) {
      root.visible = true;
    }
  }

  /**
   * Behind the menu: the children show the picked toy, or nobody is there while
   * the camera flies along the track.
   */
  present(isPortrait: boolean, dt: number): void {
    const { cars } = this.session.getCurrentSnapshot();
    this.children.root.visible = isPortrait;
    if (isPortrait) this.children.present(cars[this.playerIndex], dt);
    for (const { root } of this.rigs) {
      root.visible = isPortrait && root === this.children.shownToy;
    }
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
    // Rivals that would hide the player's toy become see-through
    for (const rig of this.rigs) {
      rig.fadeNear(camera);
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
