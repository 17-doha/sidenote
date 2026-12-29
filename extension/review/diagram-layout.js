export const BOX = { width: 190, height: 58 };
const GAP = { x: 46, y: 92 };
const MARGIN = { x: 60, y: 12 };
const PER_ROW = 4;

/** Drops links to missing ideas, then ideas with no links. */
function clean(nodes, edges) {
  const ids = new Set(nodes.map(({ id }) => id));
  const links = edges.filter(({ from, to }) => ids.has(from) && ids.has(to) && from !== to);
  const linked = new Set(links.flatMap(({ from, to }) => [from, to]));
  return { nodes: nodes.filter(({ id }) => linked.has(id)), edges: links };
}

/** Orders ideas so each comes after those leading to it, skipping links that close a loop. */
function sortByDependency(nodes, edges) {
  const order = [];
  const forward = [];
  const state = new Map();
  const visit = (id) => {
    state.set(id, 'open');
    for (const edge of edges.filter(({ from }) => from === id)) {
      if (state.get(edge.to) === 'open') continue;
      forward.push(edge);
      if (!state.has(edge.to)) visit(edge.to);
    }
    state.set(id, 'done');
    order.unshift(id);
  };
  for (const { id } of nodes) if (!state.has(id)) visit(id);
  return { order, forward };
}

/** Puts each idea one layer below the lowest idea that leads to it. */
function toLayers({ order, forward }) {
  const depth = new Map(order.map((id) => [id, 0]));
  const layers = [];
  for (const id of order) {
    (layers[depth.get(id)] ??= []).push(id);
    for (const { from, to } of forward) {
      if (from === id) depth.set(to, Math.max(depth.get(to), depth.get(id) + 1));
    }
  }
  return layers;
}

const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/**
 * Lays out a concept map top to bottom.
 * Returns { width, height, nodes: [{ id, x, y, row, ... }], edges }, or null if nothing connects.
 */
export function layoutDiagram({ nodes = [], edges = [] }) {
  const graph = clean(nodes, edges);
  if (!graph.nodes.length) return null;

  const rows = [];
  const column = new Map(); // offset from the centre, in boxes
  for (const layer of toLayers(sortByDependency(graph.nodes, graph.edges))) {
    const parentColumn = (id) =>
      average(
        graph.edges
          .filter(({ from, to }) => to === id && column.has(from))
          .map(({ from }) => column.get(from)),
      );
    const centres = new Map(layer.map((id) => [id, parentColumn(id)]));
    layer.sort((a, b) => centres.get(a) - centres.get(b)); // keeps links from crossing
    for (let i = 0; i < layer.length; i += PER_ROW) {
      const row = layer.slice(i, i + PER_ROW);
      row.forEach((id, index) => column.set(id, index - (row.length - 1) / 2));
      rows.push(row);
    }
  }

  const widest = Math.max(...rows.map((row) => row.length));
  const width = widest * (BOX.width + GAP.x) + MARGIN.x * 2;
  const height = rows.length * (BOX.height + GAP.y) - GAP.y + MARGIN.y * 2;
  return {
    width,
    height,
    edges: graph.edges,
    nodes: graph.nodes.map((node) => {
      const row = rows.findIndex((ids) => ids.includes(node.id));
      return {
        ...node,
        row,
        x: width / 2 + column.get(node.id) * (BOX.width + GAP.x),
        y: MARGIN.y + BOX.height / 2 + row * (BOX.height + GAP.y),
      };
    }),
  };
}
