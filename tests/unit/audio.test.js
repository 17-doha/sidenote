import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAME_SIZE, SAMPLE_RATE } from '../../extension/panel/audio/format.js';
import { RemarkSplitter } from '../../extension/panel/audio/remark-splitter.js';
import { toWav } from '../../extension/panel/audio/wav.js';

const frame = (level) => new Float32Array(FRAME_SIZE).fill(level);
const feed = (splitter, level, seconds) => {
  for (let i = 0; i < (seconds * SAMPLE_RATE) / FRAME_SIZE; i++) splitter.push(frame(level));
};
const seconds = (clip) => (clip.length * FRAME_SIZE) / SAMPLE_RATE;

test('silence separates two remarks', () => {
  const clips = [];
  const splitter = new RemarkSplitter((clip) => clips.push(clip));
  for (let i = 0; i < 2; i++) {
    feed(splitter, 0.001, 2);
    feed(splitter, 0.2, 1);
  }
  feed(splitter, 0.001, 2);
  assert.equal(clips.length, 2);
  assert.ok(seconds(clips[0]) > 1 && seconds(clips[0]) < 3.2);
});

test('a short click is not a remark', () => {
  const clips = [];
  const splitter = new RemarkSplitter((clip) => clips.push(clip));
  feed(splitter, 0.001, 1);
  feed(splitter, 0.5, 0.1);
  feed(splitter, 0.001, 2);
  assert.equal(clips.length, 0);
});

test('closing the mic keeps what was being said', () => {
  const clips = [];
  const splitter = new RemarkSplitter((clip) => clips.push(clip));
  feed(splitter, 0.2, 1);
  splitter.flush();
  assert.equal(clips.length, 1);
});

test('clips are encoded as 16 kHz mono WAV', () => {
  const wav = Buffer.from(toWav([frame(1), frame(-1)]), 'base64');
  assert.equal(wav.toString('latin1', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), SAMPLE_RATE);
  assert.equal(wav.length, 44 + FRAME_SIZE * 2 * 2);
  assert.equal(wav.readInt16LE(44), 32767);
});
