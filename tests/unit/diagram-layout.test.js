import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutDiagram } from '../../extension/review/diagram-layout.js';

const map = (...pairs) => ({
  nodes: [...new Set(pairs.flat())].map((id) => ({ id, label: id })),
  edges: pairs.map(([from, to]) => ({ from, to, label: '' })),
});
const rows = (layout) => Object.fromEntries(layout.nodes.map(({ id, row }) => [id, row]));

test('an idea sits below everything that leads to it', () => {
  const layout = layoutDiagram(map(['a', 'b'], ['b', 'c'], ['a', 'c']));
  assert.deepEqual(rows(layout), { a: 0, b: 1, c: 2 });
});

test('a loop still gets a layout', () => {
  assert.deepEqual(rows(layoutDiagram(map(['a', 'b'], ['b', 'a']))), { a: 0, b: 1 });
});

test('unconnected ideas and links to nothing are dropped', () => {
  const nodes = [{ id: 'a' }, { id: 'b' }, { id: 'alone' }];
  const edges = [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'missing' },
  ];
  assert.deepEqual(rows(layoutDiagram({ nodes, edges })), { a: 0, b: 1 });
  assert.equal(layoutDiagram({ nodes, edges: [] }), null);
});
