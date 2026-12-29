const RATE = 16000;

/** A WAV file in which each second is a tone or silence, as `isLoud(second)` says. */
export function toneWav(seconds, isLoud) {
  const samples = seconds * RATE;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / RATE;
    const swell = 0.6 + 0.4 * Math.sin(2 * Math.PI * 5 * t);
    const level = isLoud(Math.floor(t)) ? 0.4 * swell * Math.sin(2 * Math.PI * 220 * t) : 0;
    wav.writeInt16LE(Math.round(level * 32767), 44 + i * 2);
  }
  return wav;
}
