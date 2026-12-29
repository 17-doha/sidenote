import { askReview } from './gemini.js';
import { TYPE_NAMES, cardView, el, markdown } from './notes.js';
import { diagram } from './diagram.js';

const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id'), store = chrome.storage.local;
const got = await store.get([`session:${id}`, `review:${id}`, 'settings']);
const session = got[`session:${id}`], settings = got.settings || {};
let review = got[`review:${id}`]?.data;
const say = (t) => { $('msg').textContent = t; };

function show() {
  if (!review) return;
  $('sum').hidden = !review.summary?.length;
  $('sum').querySelector('ul').replaceChildren(...review.summary.map((t) => el('li', { dir: 'auto', textContent: t })));
  const svg = diagram(review); $('map').hidden = !svg; if (svg) $('map').querySelector('div').replaceChildren(svg);
  $('quiz').hidden = !review.questions?.length;
  $('quiz').querySelector('div').replaceChildren(...review.questions.map(({ q, a }) => el('details', {}, el('summary', { dir: 'auto', textContent: q }), el('p', { dir: 'auto', textContent: a }))));
}
async function build() {
  $('redo').disabled = true; say('Building your summary, diagram and questions…');
  try {
    review = await askReview({ key: settings.key, lang: settings.lang, session });
    await store.set({ [`review:${id}`]: { data: review, cards: session.updated } }); show(); say('');
  } catch (e) { say(`${e.message} Your notes are below. Press Rebuild summary to try again.`); }
  $('redo').disabled = false;
}

if (!session) { $('title').textContent = 'These notes were deleted'; document.querySelector('.tools').hidden = true; $('notes').hidden = true; }
else {
  document.title = `Review: ${session.title}`; $('title').textContent = session.title; $('url').textContent = session.url; $('url').href = session.url;
  for (const [type, name] of Object.entries(TYPE_NAMES)) {
    const cards = session.cards.filter((c) => c.type === type);
    if (cards.length) $('notes').append(el('div', { cls: 'group' }, el('h3', { textContent: name }), el('div', { cls: 'grid' }, ...cards.map((c) => cardView(c)))));
  }
  $('redo').onclick = build; $('print').onclick = () => print();
  $('copy').onclick = async () => {
    await navigator.clipboard.writeText(`Make a Claude doc from these study notes. Keep my own words, the diagram and the questions.\n\n${markdown(session, review)}`);
    say('Copied. Paste it into a Claude chat to get a document.');
  };
  $('save').onclick = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([markdown(session, review)], { type: 'text/markdown' })), download: `${session.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'notes'}.md` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  show();
  if (session.cards.length && got[`review:${id}`]?.cards !== session.updated) build();
}
