import { el } from './dom.js';

const clock = (s) =>
  s == null ? '' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One note card. `edit(field, value)` and `remove()` are optional. */
export function cardView(card, { edit, remove } = {}) {
  const editable = (node, field) => {
    if (edit) {
      node.contentEditable = 'plaintext-only';
      node.spellcheck = false;
      node.setAttribute('role', 'textbox');
      node.setAttribute('aria-label', `Edit ${field}`);
      node.onblur = () => {
        const v = node.innerText.trim();
        if (v !== card[field]) edit(field, v);
      };
    }
    return node;
  };
  const art = el(
    'article',
    { cls: `card ${card.type}${card.pending ? ' pending' : ''}` },
    el(
      'h3',
      { dir: 'auto' },
      editable(el('span', { cls: 'mark', textContent: card.title }), 'title'),
    ),
    card.meaning &&
      editable(el('p', { cls: 'meaning', dir: 'auto', textContent: card.meaning }), 'meaning'),
    card.meaning &&
      card.meaningFrom === 'general' &&
      el('p', {
        cls: 'hint',
        textContent: "The lesson doesn't define this, so the meaning is Gemini's own.",
      }),
    card.example &&
      el(
        'p',
        { cls: 'example', dir: 'auto' },
        el('b', { textContent: 'In the lesson: ' }),
        card.example,
      ),
    !card.pending &&
      card.quote &&
      card.quote !== card.title &&
      el('p', { cls: 'hint', dir: 'auto', textContent: `Highlighted: “${card.quote}”` }),
    ...card.words.map((w) => el('blockquote', { dir: 'auto', textContent: w })),
    card.correction &&
      el(
        'p',
        { cls: 'correction', dir: 'auto' },
        el('b', { textContent: 'Check: ' }),
        card.correction,
      ),
    el(
      'footer',
      {},
      el('span', {
        textContent: card.pending
          ? 'Writing the meaning…'
          : [clock(card.time), card.quote ? 'highlighted' : 'said or typed']
              .filter(Boolean)
              .join(' · '),
      }),
      remove &&
        el('button', {
          cls: 'link',
          type: 'button',
          textContent: 'Delete',
          onclick: remove,
          ariaLabel: `Delete ${card.title}`,
        }),
    ),
  );
  return art;
}
