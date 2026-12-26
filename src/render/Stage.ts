import * as THREE from 'three';
import { LocalSession } from '../session/LocalSession';
import type { SessionDriver } from '../session/SessionDriver';
import type { RacerDefinition, ToyKind } from '../sim/racers';
import { createTrack, type Track, type TrackDefinition } from '../sim/track';
import {
  botUpgradesForPlayer,
  buildFromUpgrades,
  DEFAULT_UPGRADES,
  type UpgradeLevels,
} from '../sim/upgrades';
import type { CarVisualRig } from './CarVisualRig';
import { Children, type View } from './children/Children';
import { DebrisSystem } from './DebrisSystem';
import { OverheadBadges } from './OverheadBadges';
import { PickupsView } from './PickupsView';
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
  readonly playerIndices: readonly number[];
  readonly playerIndex: number;
  readonly slotKey: string;
  /** The race can be simulated. */
  isReady = false;

  private readonly toys = new Map<ToyKind, CarVisualRig>();
  /** One toy for every car, in the order of snapshot.cars. */
  private readonly rigs: CarVisualRig[] = [];
  private readonly room: Room;
  private readonly trackBuilder: TrackBuilder;
  private readonly pickupsView: PickupsView;
  private readonly debris: DebrisSystem;
  private readonly overheadBadges: OverheadBadges;
  private readonly children: Children;
  private isDisposed = false;

  constructor(
    definition: TrackDefinition,
    racers: readonly RacerDefinition[],
    upgrades: UpgradeLevels = DEFAULT_UPGRADES,
  ) {
    this.definition = definition;
    this.track = createTrack(definition);
    const humanBuild = buildFromUpgrades(upgrades);
    const botBuild = buildFromUpgrades(botUpgradesForPlayer(upgrades));
    const builds = racers.map(({ bot }) => (bot ? botBuild : humanBuild));
    this.session = new LocalSession(this.track, racers, 1, builds);
    this.playerIndices = racers.flatMap(({ bot }, i) => (bot ? [] : [i]));
    this.playerIndex = this.playerIndices[0];
    this.slotKey = racers.map(({ id }) => id).join(',');

    this.room = createRoom(definition, this.track);
    this.trackBuilder = new TrackBuilder(this.track);
    this.pickupsView = new PickupsView();
    this.debris = new DebrisSystem();
    this.overheadBadges = new OverheadBadges(racers.length, this.playerIndices);
    for (const { toy } of racers) {
      this.toys.set(toy, createToyRig(toy));
    }
    this.lineUp(racers);
    this.children = new Children(
      this.track,
      this.rigs,
      this.room.lookouts,
      this.playerIndices,
    );
    this.root.add(
      this.room.root,
      this.trackBuilder.root,
      this.pickupsView.root,
      this.debris.root,
      this.overheadBadges.root,
      this.children.root,
    );
    for (const { root } of this.rigs) {
      this.root.add(root);
    }
  }

  get player(): CarVisualRig {
    return this.rigs[this.playerIndex];
  }

  get secondPlayer(): CarVisualRig | undefined {
    const index = this.playerIndices[1];
    return index === undefined ? undefined : this.rigs[index];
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
    this.debris.reset();
    this.overheadBadges.reset();
    this.children.reset();
    this.children.root.visible = true;
    for (const rig of this.rigs) {
      rig.resetDamage();
      rig.root.visible = true;
    }
  }

  /**
   * Behind the menu: the children show the picked toy, or nobody is there while
   * the camera flies along the track.
   */
  present(isPortrait: boolean, dt: number, shownPlayer: 1 | 2 = 1): void {
    const { cars } = this.session.getCurrentSnapshot();
    const slot = this.playerIndices[shownPlayer - 1] ?? this.playerIndex;
    this.pickupsView.root.visible = !isPortrait;
    this.overheadBadges.root.visible = false;
    if (!isPortrait) {
      this.pickupsView.sync(this.session.getCurrentSnapshot(), dt);
    }
    this.children.root.visible = isPortrait;
    if (isPortrait) this.children.present(cars[slot], dt, slot);
    for (const { root } of this.rigs) {
      root.visible = isPortrait && root === this.children.shownToy;
    }
  }

  /** Draws the moment between the last two ticks; `dt` is the length of the frame [s]. */
  sync(alpha: number, dt: number): void {
    const prev = this.session.getPreviousSnapshot();
    const curr = this.session.getCurrentSnapshot();
    this.pickupsView.root.visible = true;
    this.pickupsView.sync(curr, dt);
    for (let i = 0; i < this.rigs.length; i += 1) {
      this.rigs[i].syncFromSnapshot(
        prev.cars[i],
        curr.cars[i],
        alpha,
        dt,
        this.debris,
      );
    }
    this.debris.update(dt);
    this.overheadBadges.sync(curr, this.rigs, dt);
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
    this.overheadBadges.adaptToCamera(camera);
  }

  dispose(): void {
    this.isDisposed = true;
    this.root.removeFromParent();
    for (const rig of this.rigs) {
      rig.dispose();
    }
    this.overheadBadges.dispose();
    this.debris.dispose();
    this.pickupsView.dispose();
    this.children.dispose();
    this.trackBuilder.dispose();
    this.room.dispose();
    this.session.dispose();
  }
}
