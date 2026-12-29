import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';

let ask, reply, called;
let copy = 0;
const json = (status, body) => new Response(JSON.stringify(body), { status });
const success = (value) =>
  json(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
const request = { key: 'k', system: '', parts: [], schema: {} };

beforeEach(async () => {
  called = [];
  mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('/models?')) {
      return json(200, {
        models: [
          { name: 'models/gemini-3.1-flash-lite' },
          { name: 'models/gemini-3.5-flash-lite' },
        ],
      });
    }
    const model = url.match(/models\/(.+):/)[1];
    called.push(model);
    return reply(model);
  });
  // The client remembers which models are resting, so each test loads its own copy.
  ({ ask } = await import(`../../extension/shared/gemini/client.js?copy=${copy++}`));
});
afterEach(() => mock.restoreAll());

test('uses the preferred model the key can access', async () => {
  reply = () => success({ ok: true });
  assert.deepEqual(await ask(request), { ok: true });
  assert.deepEqual(called, ['gemini-3.5-flash-lite']);
});

test('moves to the next model when one hits its daily limit, and remembers', async () => {
  reply = (model) =>
    model === 'gemini-3.5-flash-lite'
      ? json(429, { error: { message: 'quota', details: [{ quotaId: 'RequestsPerDay' }] } })
      : success({ ok: true });
  await ask(request);
  await ask(request);
  assert.deepEqual(called, [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.1-flash-lite',
  ]);
});

test('reports a limit with a wait when every model is resting', async () => {
  reply = () => json(429, { error: { message: 'q', details: [{ retryDelay: '20s' }] } });
  await assert.rejects(ask(request), ({ kind, wait }) => kind === 'limit' && wait > 15000);
});

test('names a bad key and an unreadable answer', async () => {
  reply = () =>
    json(400, { error: { message: 'API key not valid. Please pass a valid API key.' } });
  await assert.rejects(ask(request), { kind: 'key' });
  reply = () => json(200, { candidates: [] });
  await assert.rejects(ask(request), { kind: 'empty' });
});
