export const RATE = 16000;
const FRAME_MS = 512 / RATE * 1000;
const SILENCE = Math.round(1400 / FRAME_MS), PREROLL = Math.round(400 / FRAME_MS);
const MIN_VOICED = Math.round(300 / FRAME_MS), MAX = Math.round(30000 / FRAME_MS);

/** Splits a stream of audio frames into clips, one per remark. */
export class Splitter {
  constructor(onClip) { this.onClip = onClip; this.floor = 0.004; this.pre = []; this.reset(); }
  reset() { this.clip = null; this.voiced = 0; this.quiet = 0; this.low = 1; }
  push(frame) {
    let sum = 0; for (const s of frame) sum += s * s;
    const rms = Math.sqrt(sum / frame.length);
    const loud = rms > Math.max(0.009, this.floor * 3);
    if (!this.clip) {
      this.pre.push(frame); if (this.pre.length > PREROLL) this.pre.shift();
      if (!loud) { this.floor = this.floor * 0.95 + rms * 0.05; return rms; }
      this.clip = this.pre; this.pre = []; this.voiced = 1;
      return rms;
    }
    this.clip.push(frame); this.low = Math.min(this.low, rms);
    if (loud) { this.voiced++; this.quiet = 0; } else this.quiet++;
    if (this.quiet >= SILENCE) this.flush();
    else if (this.clip.length >= MAX) { if (this.low > this.floor) this.floor = this.low; this.flush(); }
    return rms;
  }
  flush() {
    const { clip, voiced } = this; this.reset();
    if (clip && voiced >= MIN_VOICED) this.onClip(clip);
  }
}

export function toWav(frames) {
  const n = frames.reduce((a, f) => a + f.length, 0);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const f of frames) for (const s of f) { v.setInt16(o, Math.max(-1, Math.min(1, s)) * 32767, true); o += 2; }
  const bytes = new Uint8Array(v.buffer); let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}

/** Holds the microphone only while listening, so Chrome's and macOS's mic indicators tell the truth. */
export class Recorder {
  constructor({ onClip, onLevel }) {
    this.want = false; this.busy = Promise.resolve(); this.onLevel = onLevel;
    this.splitter = new Splitter((frames) => onClip(toWav(frames)));
  }
  set(on) {
    if (this.want === on) return this.busy;
    this.want = on;
    this.busy = this.busy.catch(() => {}).then(() => (this.want ? this.open() : this.close()));
    this.busy.catch(() => { this.want = false; });
    return this.busy;
  }
  async open() {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.ctx = new AudioContext({ sampleRate: RATE });
    await this.ctx.resume();
    await this.ctx.audioWorklet.addModule('vad-worklet.js');
    this.node = new AudioWorkletNode(this.ctx, 'tap', { numberOfOutputs: 0 });
    this.node.port.onmessage = (e) => { if (this.stream) this.onLevel(this.splitter.push(e.data)); };
    this.ctx.createMediaStreamSource(this.stream).connect(this.node);
  }
  async close() {
    if (!this.stream) return;
    this.stream.getTracks().forEach((t) => t.stop()); this.stream = null;
    this.splitter.flush(); this.splitter.pre = []; this.onLevel(0);
    await this.ctx?.close(); this.ctx = null;
  }
}
