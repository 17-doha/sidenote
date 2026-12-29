import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listeningState } from '../../extension/panel/listening-state.js';

const ready = {
  away: false,
  onLessonTab: true,
  micOn: true,
  micBlocked: false,
  videoPlaying: false,
  talkOver: false,
};
const listens = (change) => listeningState({ ...ready, ...change }).listening;

test('listens on the lesson tab when nothing is playing', () => assert.equal(listens({}), true));

test('closes the mic whenever it could hear something that is not a note', () => {
  assert.equal(listens({ videoPlaying: true }), false);
  assert.equal(listens({ onLessonTab: false }), false);
  assert.equal(listens({ away: true }), false);
  assert.equal(listens({ micOn: false }), false);
  assert.equal(listens({ micBlocked: true }), false);
});

test('talk over opens the mic during a video, but only on the lesson tab', () => {
  assert.equal(listens({ videoPlaying: true, talkOver: true }), true);
  assert.equal(listens({ videoPlaying: true, talkOver: true, onLessonTab: false }), false);
});
