import { BOX, layoutDiagram } from './diagram-layout.js';

const LINE_LENGTH = 21;
const MAX_LINES = 3;
const LINE_HEIGHT = 17;
const ARROW_GAP = 2;
const DETOUR = 70; // how far long links swing out past the boxes between
const EDGE_PADDING = 6;

function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

function wrapLabel(label) {
  const lines = [];
  for (const word of label.split(/\s+/)) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && joined.length <= LINE_LENGTH) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  if (lines.length <= MAX_LINES) return lines;
  return [...lines.slice(0, MAX_LINES - 1), `${lines[MAX_LINES - 1]}…`];
}

function directLink(from, to) {
  const start = from.y + BOX.height / 2;
  const end = to.y - BOX.height / 2 - ARROW_GAP;
  return {
    path: `M${from.x} ${start}C${from.x} ${start + 40} ${to.x} ${end - 40} ${to.x} ${end}`,
    label: { x: (from.x + to.x) / 2, y: (start + end) / 2 },
  };
}

function detourLink(from, to, width) {
  const side = from.x + to.x >= width ? 1 : -1;
  const start = from.x + (side * BOX.width) / 2;
  const end = to.x + side * (BOX.width / 2 + ARROW_GAP);
  const bend =
    side > 0
      ? Math.min(width - EDGE_PADDING, Math.max(start, end) + DETOUR)
      : Math.max(EDGE_PADDING, Math.min(start, end) - DETOUR);
  return {
    path: `M${start} ${from.y}C${bend} ${from.y} ${bend} ${to.y} ${end} ${to.y}`,
    // The midpoint of a cubic curve is 1/8 of each end plus 3/8 of each control point.
    label: { x: (start + end) / 8 + bend * 0.75, y: (from.y + to.y) / 2 },
  };
}

function drawNode({ x, y, type, label }) {
  const lines = wrapLabel(label);
  const firstLine = y + 5 - ((lines.length - 1) / 2) * LINE_HEIGHT;
  return [
    svg('rect', {
      x: x - BOX.width / 2,
      y: y - BOX.height / 2,
      width: BOX.width,
      height: BOX.height,
      rx: 6,
      class: `node ${type}`,
    }),
    ...lines.map((line, i) =>
      svg('text', { x, y: firstLine + i * LINE_HEIGHT, class: 'node-label' }, line),
    ),
  ];
}

const arrowhead = () =>
  svg(
    'marker',
    {
      id: 'arrow',
      viewBox: '0 0 8 8',
      refX: 7,
      refY: 4,
      markerWidth: 8,
      markerHeight: 8,
      orient: 'auto',
    },
    svg('path', { d: 'M0 0L8 4L0 8z', class: 'tip' }),
  );

/** Draws the concept map as an SVG element, or returns null if no ideas connect. */
export function drawDiagram(map) {
  const layout = layoutDiagram(map);
  if (!layout) return null;
  const { width, height, nodes, edges } = layout;
  const byNodeId = new Map(nodes.map((node) => [node.id, node]));
  const links = edges.map((edge) => {
    const from = byNodeId.get(edge.from);
    const to = byNodeId.get(edge.to);
    const link = to.row === from.row + 1 ? directLink(from, to) : detourLink(from, to, width);
    return { ...link, text: edge.label };
  });
  const element = svg(
    'svg',
    {
      viewBox: `0 0 ${width} ${height}`,
      class: 'diagram',
      role: 'img',
      'aria-label': 'Map of how the ideas connect',
    },
    svg('defs', {}, arrowhead()),
    ...links.map(({ path }) =>
      svg('path', { d: path, class: 'edge', 'marker-end': 'url(#arrow)' }),
    ),
    ...nodes.flatMap(drawNode),
    ...links.map(({ label, text }) =>
      svg('text', { x: label.x, y: label.y + 4, class: 'edge-label' }, text),
    ),
  );
  element.style.maxWidth = `${width}px`;
  return element;
}
