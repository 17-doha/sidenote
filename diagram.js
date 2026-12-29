const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
const W = 190, H = 58, GX = 46, GY = 92, PER_ROW = 4;

function wrap(label) {
  const lines = ['']; 
  for (const w of label.split(/\s+/)) { const l = lines.length - 1; if ((lines[l] + ' ' + w).trim().length > 21 && lines[l]) lines.push(w); else lines[l] = (lines[l] + ' ' + w).trim(); }
  return lines.length > 3 ? [...lines.slice(0, 2), lines[2] + '…'] : lines;
}

/** Layered concept map: each idea sits below the ones that lead to it. */
export function diagram({ nodes = [], edges = [] }) {
  const ids = new Set(nodes.map((n) => n.id));
  edges = edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  nodes = nodes.filter((n) => edges.some((e) => e.from === n.id || e.to === n.id));
  if (!nodes.length) return null;
  const out = Object.fromEntries(nodes.map((n) => [n.id, []]));
  edges.forEach((e) => out[e.from].push(e.to));
  // Depth-first pass: ignore edges that would close a loop, then rank by longest path.
  const state = {}, order = [], back = new Set();
  const visit = (id) => { state[id] = 1; for (const t of out[id]) { if (state[t] === 1) back.add(`${id}>${t}`); else if (!state[t]) visit(t); } state[id] = 2; order.unshift(id); };
  nodes.forEach((n) => state[n.id] || visit(n.id));
  const rank = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  for (const id of order) for (const t of out[id]) if (!back.has(`${id}>${t}`)) rank[t] = Math.max(rank[t], rank[id] + 1);
  const layers = [];
  order.forEach((id) => (layers[rank[id]] ||= []).push(id));
  const rows = [], pos = {};
  for (const layer of layers) {
    const centre = (id) => { const p = edges.filter((e) => e.to === id && pos[e.from]).map((e) => pos[e.from].i); return p.length ? p.reduce((a, b) => a + b) / p.length : 0; };
    layer.sort((a, b) => centre(a) - centre(b));
    for (let i = 0; i < layer.length; i += PER_ROW) { const row = layer.slice(i, i + PER_ROW); row.forEach((id, k) => { pos[id] = { i: k - (row.length - 1) / 2 }; }); rows.push(row); }
  }
  const width = Math.max(...rows.map((r) => r.length)) * (W + GX) + 120, height = rows.length * (H + GY) - GY + 24;
  rows.forEach((row, r) => row.forEach((id) => Object.assign(pos[id], { x: width / 2 + pos[id].i * (W + GX), y: 12 + H / 2 + r * (H + GY), r })));
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'diagram', role: 'img', 'aria-label': 'Map of how the ideas connect' });
  svg.style.maxWidth = `${width}px`;
  const defs = s('defs', {}), arrow = s('marker', { id: 'arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' });
  arrow.append(s('path', { d: 'M0 0L8 4L0 8z', class: 'tip' })); defs.append(arrow); svg.append(defs);
  const labels = [];
  for (const e of edges) {
    const a = pos[e.from], b = pos[e.to]; let d, lx, ly;
    if (b.r === a.r + 1) {
      const y1 = a.y + H / 2, y2 = b.y - H / 2 - 2; d = `M${a.x} ${y1}C${a.x} ${y1 + 40} ${b.x} ${y2 - 40} ${b.x} ${y2}`; lx = (a.x + b.x) / 2; ly = (y1 + y2) / 2;
    } else {
      // Longer links swing out past the boxes in between.
      const side = a.x + b.x >= width ? 1 : -1, x1 = a.x + side * W / 2, x2 = b.x + side * (W / 2 + 2);
      const far = side > 0 ? Math.min(width - 6, Math.max(x1, x2) + 70) : Math.max(6, Math.min(x1, x2) - 70);
      d = `M${x1} ${a.y}C${far} ${a.y} ${far} ${b.y} ${x2} ${b.y}`; lx = (x1 + x2) / 8 + far * 0.75; ly = (a.y + b.y) / 2;
    }
    svg.append(s('path', { d, class: 'edge', 'marker-end': 'url(#arrow)' })); labels.push(s('text', { x: lx, y: ly + 4, class: 'edge-label' }, e.label));
  }
  for (const n of nodes) {
    const { x, y } = pos[n.id], lines = wrap(n.label);
    svg.append(s('rect', { x: x - W / 2, y: y - H / 2, width: W, height: H, rx: 6, class: `node ${n.type}` }));
    lines.forEach((l, i) => svg.append(s('text', { x, y: y + 5 + (i - (lines.length - 1) / 2) * 17, class: 'node-label' }, l)));
  }
  svg.append(...labels);
  return svg;
}
