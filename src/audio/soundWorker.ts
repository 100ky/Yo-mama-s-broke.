import { drawSound, SOUND_NAMES, type SoundName } from './toySounds';
import { encodeWav } from './wav';

export interface DrawnSound {
  name: SoundName;
  wav: ArrayBuffer;
}

/**
 * Drawing all sounds takes a phone over half a second, which would hold up the
 * page. The only message is the sample rate they should have.
 */
self.onmessage = ({ data: sampleRate }: MessageEvent<number>) => {
  for (const name of SOUND_NAMES) {
    const wav = encodeWav(drawSound(name, sampleRate), sampleRate);
    self.postMessage({ name, wav } satisfies DrawnSound);
  }
  self.close();
};
