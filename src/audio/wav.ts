/** Mono 16-bit WAV, which every browser can decode. */
export function encodeWav(
  samples: Float32Array,
  sampleRate: number,
): ArrayBuffer {
  const headerSize = 44;
  const dataSize = samples.length * 2;
  const view = new DataView(new ArrayBuffer(headerSize + dataSize));
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeText(0, 'RIFF');
  view.setUint32(4, headerSize - 8 + dataSize, true);
  writeText(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits per sample
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);
  samples.forEach((value, i) => {
    view.setInt16(headerSize + i * 2, Math.round(value * 32767), true);
  });
  return view.buffer;
}
