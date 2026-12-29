import { FRAME_SIZE, SAMPLE_RATE } from './format.js';

const frames = (ms) => Math.round((ms / 1000) * (SAMPLE_RATE / FRAME_SIZE));
const END_SILENCE = frames(1400); // a pause this long ends a remark
const LEAD_IN = frames(400); // kept from before the first loud frame, so words aren't clipped
const MIN_LOUD = frames(300); // anything shorter is a click or a cough
const MAX_LENGTH = frames(30_000);
const MIN_LEVEL = 0.009;
const NOISE_RATIO = 3; // speech must be this much louder than the room

function loudness(frame) {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.sqrt(sum / frame.length);
}

/** Splits a stream of audio frames into clips, one per remark. */
export class RemarkSplitter {
  #noise = 0.004;
  #leadIn = [];
  #clip = null;

  constructor(onClip) {
    this.onClip = onClip;
  }

  /** Adds a frame and returns its loudness. */
  push(frame) {
    const level = loudness(frame);
    const loud = level > Math.max(MIN_LEVEL, this.#noise * NOISE_RATIO);
    if (this.#clip) this.#extend(frame, level, loud);
    else this.#wait(frame, level, loud);
    return level;
  }

  /** Ends the current remark, if there is one. */
  flush() {
    const clip = this.#clip;
    this.#clip = null;
    this.#leadIn = [];
    if (clip && clip.loud >= MIN_LOUD) this.onClip(clip.frames);
  }

  #wait(frame, level, loud) {
    this.#leadIn.push(frame);
    if (this.#leadIn.length > LEAD_IN) this.#leadIn.shift();
    if (loud) this.#clip = { frames: this.#leadIn, loud: 1, quiet: 0, lowest: level };
    else this.#noise = this.#noise * 0.95 + level * 0.05;
  }

  #extend(frame, level, loud) {
    const clip = this.#clip;
    clip.frames.push(frame);
    clip.lowest = Math.min(clip.lowest, level);
    clip.loud += loud ? 1 : 0;
    clip.quiet = loud ? 0 : clip.quiet + 1;
    if (clip.quiet >= END_SILENCE) {
      this.flush();
    } else if (clip.frames.length >= MAX_LENGTH) {
      // Never a pause in 30 seconds: this is steady noise, so learn its level.
      this.#noise = Math.max(this.#noise, clip.lowest);
      this.flush();
    }
  }
}
