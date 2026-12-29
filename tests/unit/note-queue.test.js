import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { NoteQueue } from '../../extension/panel/note-queue.js';

const failure = (kind, wait = 0) => Object.assign(new Error(kind), { kind, wait });
const pass = async (ms) => {
  mock.timers.tick(ms);
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
let batches, errors, givenUp, respond, queue;

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  [batches, errors, givenUp, respond] = [[], [], [], async () => {}];
  queue = new NoteQueue({
    send: (batch) => {
      batches.push(batch.map(({ ref }) => ref));
      return respond(batch);
    },
    onChange: () => {},
    onError: (error) => errors.push(error.kind),
    onGiveUp: (batch) => givenUp.push(...batch.map(({ ref }) => ref)),
  });
});
afterEach(() => mock.timers.reset());

test('notes made close together go in one call', async () => {
  queue.add({ ref: 'n1', kind: 'highlight' }, 2500);
  queue.add({ ref: 'a1', kind: 'audio' });
  await pass(300);
  assert.deepEqual(batches, [['n1', 'a1']]);
  assert.equal(queue.length, 0);
});

test('calls are spaced out to respect the free limit', async () => {
  queue.add({ ref: 'a', kind: 'audio' });
  await pass(300);
  queue.add({ ref: 'b', kind: 'audio' });
  await pass(4000);
  assert.equal(batches.length, 1);
  await pass(500);
  assert.equal(batches.length, 2);
});

test('a busy service is retried after the wait, without losing notes', async () => {
  respond = async () => Promise.reject(failure('busy', 10000));
  queue.add({ ref: 'a', kind: 'audio' });
  await pass(300);
  assert.deepEqual([errors, queue.length, queue.stalled], [['busy'], 1, true]);
  respond = async () => {};
  await pass(9000);
  assert.equal(batches.length, 1);
  await pass(1000);
  assert.deepEqual([batches.length, queue.length], [2, 0]);
});

test('a request Gemini keeps refusing is handed back after three tries', async () => {
  respond = async () => Promise.reject(failure('request'));
  queue.add({ ref: 'bad', kind: 'typed note' });
  for (let i = 0; i < 4; i++) await pass(6000);
  assert.equal(batches.length, 3);
  assert.deepEqual(givenUp, ['bad']);
});

test('a rejected key stops all calls', async () => {
  respond = async () => Promise.reject(failure('key'));
  queue.add({ ref: 'a', kind: 'audio' });
  await pass(300);
  queue.add({ ref: 'b', kind: 'audio' });
  await pass(600000);
  assert.equal(batches.length, 1);
  assert.equal(queue.unsaved, 2);
});
