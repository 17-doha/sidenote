import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toMarkdown } from '../../extension/shared/markdown.js';

const card = { type: 'term', title: 'Verdict', meaning: 'A decision', words: ['new to me'] };
const session = { title: 'Evals', url: 'https://example.com', cards: [card] };

test('exports notes without a review', () => {
  const text = toMarkdown(session);
  assert.match(text, /^# Evals\n/);
  assert.match(text, /## Terms\n\n### Verdict\n\nA decision\n\n> My note: new to me/);
  assert.doesNotMatch(text, /mermaid|## Ideas/);
});

test('diagram labels cannot break the Mermaid block', () => {
  const nodes = [
    { id: 'a', label: 'A "b"' },
    { id: 'c', label: 'C|D' },
  ];
  const text = toMarkdown(session, { nodes, edges: [{ from: 'a', to: 'c', label: 'x' }] });
  assert.match(text, /a\["A {2}b "\]\n {2}c\["C D"\]\n {2}a -->\|"x"\| c/);
});
