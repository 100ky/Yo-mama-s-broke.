import type { Track, TrackDefinition } from '../../sim/track';
import {
  AQUARIUM_TRACK,
  LIVING_ROOM_TRACK,
  SNACK_TRACK,
} from '../../sim/tracks';
import { BuildRoom } from './BuildRoom';
import { ChildrensRoom } from './ChildrensRoom';
import { Kitchen } from './Kitchen';
import { LivingRoom } from './LivingRoom';
import type { Room } from './Room';

const ROOMS = new Map<TrackDefinition, new (track: Track) => Room>([
  [LIVING_ROOM_TRACK, LivingRoom],
  [SNACK_TRACK, Kitchen],
  [AQUARIUM_TRACK, ChildrensRoom],
]);

export function createRoom(definition: TrackDefinition, track: Track): Room {
  if (definition.room === 'playroom') return new BuildRoom(track);
  const RoomOfTrack = ROOMS.get(definition);
  if (!RoomOfTrack) throw new Error(`Track "${track.name}" has no room`);
  return new RoomOfTrack(track);
}
