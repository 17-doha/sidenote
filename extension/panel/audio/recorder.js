import { SAMPLE_RATE } from './format.js';
import { RemarkSplitter } from './remark-splitter.js';
import { toWav } from './wav.js';

/** Holds the microphone only while listening, so Chrome's and macOS's mic indicators tell the truth. */
export class Recorder {
  constructor({ onClip, onLevel }) {
    this.wanted = false;
    this.settled = Promise.resolve();
    this.onLevel = onLevel;
    this.splitter = new RemarkSplitter((frames) => onClip(toWav(frames)));
  }
  set(on) {
    if (this.wanted === on) return this.settled;
    this.wanted = on;
    this.settled = this.settled
      .catch(() => {})
      .then(() => (this.wanted ? this.open() : this.close()));
    this.settled.catch(() => {
      this.wanted = false;
    });
    return this.settled;
  }
  async open() {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.audio = new AudioContext({ sampleRate: SAMPLE_RATE });
    await this.audio.resume();
    await this.audio.audioWorklet.addModule(new URL('tap-worklet.js', import.meta.url));
    this.node = new AudioWorkletNode(this.audio, 'tap', { numberOfOutputs: 0 });
    this.node.port.onmessage = ({ data }) => {
      if (this.stream) this.onLevel(this.splitter.push(data));
    };
    this.audio.createMediaStreamSource(this.stream).connect(this.node);
  }
  async close() {
    if (!this.stream) return;
    this.stream.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.splitter.flush();
    this.onLevel(0);
    await this.audio?.close();
    this.audio = null;
  }
}
