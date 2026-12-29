import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import * as notes from '../../extension/panel/session-notes.js';

let session;
beforeEach(() => {
  session = notes.createSession({ url: 'https://example.com/lesson', title: 'Lesson' });
});
const answer = (props) => ({ about_lesson: true, card_id: '', type: 'term', title: '', ...props });

test('a session falls back to its address until the page has a title', () => {
  const untitled = notes.createSession({ url: 'https://example.com/a', title: '' });
  assert.equal(untitled.title, 'https://example.com/a');
  assert.equal(untitled.origin, 'https://example.com');
});

test('a highlight is a pending card until Gemini describes it', () => {
  const card = notes.addHighlight(session, { text: 'verdict', context: 'a verdict', time: 5 });
  assert.equal(card.pending, true);
  const item = answer({ ref: card.id, title: 'Verdict', meaning: 'A decision' });
  notes.applyAnswer(session, [item], [{ ref: card.id, kind: 'highlight' }]);
  assert.deepEqual([card.pending, card.title, card.meaning], [false, 'Verdict', 'A decision']);
});

test('unrelated speech is returned, not saved', () => {
  const item = answer({ ref: 'a1', about_lesson: false, said: 'What is for dinner' });
  const leftOut = notes.applyAnswer(session, [item], [{ ref: 'a1', kind: 'audio' }]);
  assert.deepEqual(leftOut, ['What is for dinner']);
  assert.equal(session.cards.length, 0);
});

test('a remark about an existing card joins it and keeps its meaning', () => {
  const card = notes.addCard(session, { title: 'Verdict', meaning: 'A decision' });
  const item = answer({ ref: 'a1', card_id: card.id, my_words: 'I like it', meaning: 'Other' });
  notes.applyAnswer(session, [item], [{ ref: 'a1', kind: 'audio' }]);
  assert.equal(session.cards.length, 1);
  assert.deepEqual(card.words, ['I like it']);
  assert.equal(card.meaning, 'A decision');
});

test('answers for a deleted card or an unknown ref are ignored', () => {
  const batch = [{ ref: 'n9', kind: 'highlight' }];
  notes.applyAnswer(session, [answer({ ref: 'n9' }), answer({ ref: 'zz', title: 'x' })], batch);
  assert.equal(session.cards.length, 0);
});

test('typed notes survive when Gemini cannot process them', () => {
  notes.keepAsWritten(session, [{ ref: 't1', kind: 'typed note', text: 'my thought', time: null }]);
  assert.deepEqual(session.cards[0].words, ['my thought']);
});
