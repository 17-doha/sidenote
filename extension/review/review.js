import { CARD_TYPE_LABELS } from '../shared/card-types.js';
import { cardView } from '../shared/card-view.js';
import { byId, el } from '../shared/dom.js';
import { requestReview } from '../shared/gemini/requests.js';
import { toMarkdown } from '../shared/markdown.js';
import { loadReview, loadSession, loadSettings, saveReview } from '../shared/storage.js';
import { drawDiagram } from './diagram.js';

const CLAUDE_REQUEST =
  'Make a Claude doc from these study notes. Keep my own words, the diagram and the questions.';

const id = new URLSearchParams(location.search).get('id');
const [session, savedReview, settings] = await Promise.all([
  loadSession(id),
  loadReview(id),
  loadSettings(),
]);
let review = savedReview?.data;

const say = (text) => {
  byId('msg').textContent = text;
};

function fillSection(sectionId, containerTag, children) {
  const section = byId(sectionId);
  section.hidden = !children.length;
  section.querySelector(containerTag).replaceChildren(...children);
}

function showReview() {
  if (!review) return;
  const { summary = [], questions = [] } = review;
  const diagram = drawDiagram(review);
  fillSection(
    'sum',
    'ul',
    summary.map((line) => el('li', { dir: 'auto', textContent: line })),
  );
  fillSection('map', 'div', diagram ? [diagram] : []);
  fillSection(
    'quiz',
    'div',
    questions.map(({ q, a }) =>
      el(
        'details',
        {},
        el('summary', { dir: 'auto', textContent: q }),
        el('p', { dir: 'auto', textContent: a }),
      ),
    ),
  );
}

function showNotes() {
  for (const [type, label] of Object.entries(CARD_TYPE_LABELS)) {
    const cards = session.cards.filter((card) => card.type === type);
    if (!cards.length) continue;
    byId('notes').append(
      el(
        'div',
        { cls: 'group' },
        el('h3', { textContent: label }),
        el('div', { cls: 'grid' }, ...cards.map((card) => cardView(card))),
      ),
    );
  }
}

async function buildReview() {
  byId('redo').disabled = true;
  say('Building your summary, diagram and questions…');
  try {
    review = await requestReview({ key: settings.key, lang: settings.lang, session });
    await saveReview(session, review);
    showReview();
    say('');
  } catch ({ message }) {
    say(`${message} Your notes are below. Press Rebuild summary to try again.`);
  }
  byId('redo').disabled = false;
}

async function copyForClaude() {
  await navigator.clipboard.writeText(`${CLAUDE_REQUEST}\n\n${toMarkdown(session, review)}`);
  say('Copied. Paste it into a Claude chat to get a document.');
}

function downloadNotes() {
  const name = session.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim();
  const file = new Blob([toMarkdown(session, review)], { type: 'text/markdown' });
  const href = URL.createObjectURL(file);
  el('a', { href, download: `${name.slice(0, 60) || 'notes'}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

if (session) {
  document.title = `Review: ${session.title}`;
  byId('title').textContent = session.title;
  byId('url').textContent = session.url;
  byId('url').href = session.url;
  byId('redo').onclick = buildReview;
  byId('print').onclick = () => print();
  byId('copy').onclick = copyForClaude;
  byId('save').onclick = downloadNotes;
  showNotes();
  showReview();
  if (session.cards.length && savedReview?.cards !== session.updated) buildReview();
} else {
  byId('title').textContent = 'These notes were deleted';
  document.querySelector('.tools').hidden = true;
  byId('notes').hidden = true;
}
