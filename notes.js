export const TYPE_NAMES = { term: 'Terms', idea: 'Ideas', example: 'Examples', question: 'Questions' };
export const clock = (s) => s == null ? '' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function el(tag, props = {}, ...kids) {
  const { cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}

export async function allSessions() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all).filter(([k]) => k.startsWith('session:')).map(([, v]) => v).sort((a, b) => b.updated - a.updated);
}

/** One note card. `edit(field, value)` and `remove()` are optional. */
export function cardView(card, { edit, remove } = {}) {
  const editable = (node, field) => {
    if (edit) {
      node.contentEditable = 'plaintext-only'; node.spellcheck = false;
      node.setAttribute('role', 'textbox'); node.setAttribute('aria-label', `Edit ${field}`);
      node.onblur = () => { const v = node.innerText.trim(); if (v !== card[field]) edit(field, v); };
    }
    return node;
  };
  const art = el('article', { cls: `card ${card.type}${card.pending ? ' pending' : ''}` },
    el('h3', { dir: 'auto' }, editable(el('span', { cls: 'mark', textContent: card.title }), 'title')),
    card.meaning && editable(el('p', { cls: 'meaning', dir: 'auto', textContent: card.meaning }), 'meaning'),
    card.meaning && card.meaningFrom === 'general' && el('p', { cls: 'hint', textContent: "The lesson doesn't define this, so the meaning is Gemini's own." }),
    card.example && el('p', { cls: 'example', dir: 'auto' }, el('b', { textContent: 'In the lesson: ' }), card.example),
    !card.pending && card.quote && card.quote !== card.title && el('p', { cls: 'hint', dir: 'auto', textContent: `Highlighted: “${card.quote}”` }),
    ...card.words.map((w) => el('blockquote', { dir: 'auto', textContent: w })),
    card.correction && el('p', { cls: 'correction', dir: 'auto' }, el('b', { textContent: 'Check: ' }), card.correction),
    el('footer', {}, el('span', { textContent: card.pending ? 'Writing the meaning…' : [clock(card.time), card.quote ? 'highlighted' : 'said or typed'].filter(Boolean).join(' · ') }),
      remove && el('button', { cls: 'link', type: 'button', textContent: 'Delete', onclick: remove, ariaLabel: `Delete ${card.title}` })));
  return art;
}

export function markdown(session, review) {
  const out = [`# ${session.title}`, '', session.url, ''];
  if (review?.summary?.length) out.push('## What I learned', '', ...review.summary.map((s) => `- ${s}`), '');
  if (review?.edges?.length) {
    const clean = (s) => s.replace(/["|\n]/g, ' ');
    out.push('## How it connects', '', '```mermaid', 'graph TD', ...review.nodes.map((n) => `  ${n.id}["${clean(n.label)}"]`), ...review.edges.map((e) => `  ${e.from} -->|"${clean(e.label)}"| ${e.to}`), '```', '');
  }
  for (const [type, name] of Object.entries(TYPE_NAMES)) {
    const cards = session.cards.filter((c) => c.type === type);
    if (!cards.length) continue;
    out.push(`## ${name}`, '');
    for (const c of cards) {
      out.push(`### ${c.title}`, '');
      if (c.meaning) out.push(c.meaning, '');
      if (c.example) out.push(`**In the lesson:** ${c.example}`, '');
      if (c.quote && c.quote !== c.title) out.push(`**Highlighted:** ${c.quote}`, '');
      for (const w of c.words) out.push(`> My note: ${w}`, '');
      if (c.correction) out.push(`**Check:** ${c.correction}`, '');
    }
  }
  if (review?.questions?.length) out.push('## Test myself', '', ...review.questions.flatMap((q, i) => [`${i + 1}. ${q.q}`, `   Answer: ${q.a}`]), '');
  return out.join('\n');
}
