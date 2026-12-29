// Rules for how highlights, remarks and Gemini's answers become cards. No browser APIs here.
const MAX_TITLE = 80;
const shorten = (text) => (text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 2)}…` : text);

export function createSession({ url, title }) {
  const now = Date.now();
  return {
    id: String(now),
    url,
    origin: new URL(url).origin,
    title: title && !/^https?:/.test(title) ? title : url,
    started: now,
    updated: now,
    count: 0,
    cards: [],
  };
}

export const findCard = (session, id) => session.cards.find((card) => card.id === id);

export function addCard(session, props) {
  const card = {
    id: `n${++session.count}`,
    type: 'term',
    title: '',
    meaning: '',
    meaningFrom: 'lesson',
    example: '',
    words: [],
    correction: '',
    quote: '',
    context: '',
    time: null,
    ...props,
  };
  session.cards.push(card);
  return card;
}

export const hasHighlight = (session, { text, context }) =>
  session.cards.some((card) => card.quote === text && card.context === context);

export const addHighlight = (session, { text, context, time }) =>
  addCard(session, { title: shorten(text), quote: text, context, time, pending: true });

/** Growing or shrinking a selection changes the same highlight instead of making a second one. */
export const isResize = (card, text) => text.includes(card.quote) || card.quote.includes(text);

export const resizeHighlight = (card, { text, context }) =>
  Object.assign(card, { quote: text, context, title: shorten(text) });

/** Merges Gemini's answer into the session. Returns remarks that weren't about the lesson. */
export function applyAnswer(session, items, batch) {
  const leftOut = [];
  for (const item of items) {
    const input = batch.find(({ ref }) => ref === item.ref);
    if (!input) continue;
    if (input.kind === 'audio' && !item.about_lesson) {
      if (item.said?.trim()) leftOut.push(item.said.trim());
      continue;
    }
    if (input.kind === 'highlight') describeHighlight(findCard(session, input.ref), item);
    else addRemark(session, item, input);
  }
  settle(session, batch);
  return leftOut;
}

function describeHighlight(card, item) {
  if (!card) return; // deleted while Gemini was answering
  card.type = item.type;
  card.title = item.title || card.title;
  fillIn(card, item);
}

function addRemark(session, item, input) {
  const words =
    input.kind === 'typed note' ? input.text : (item.my_words || item.said || '').trim();
  let card = findCard(session, item.card_id);
  if (!card) {
    if (!item.title && !words) return;
    card = addCard(session, {
      type: item.type,
      title: item.title || shorten(words),
      time: input.time,
    });
  }
  if (words) card.words.push(words);
  if (item.type === 'question') card.type = 'question';
  fillIn(card, item);
}

function fillIn(card, item) {
  if (item.meaning && (!card.meaning || item.type === 'question')) {
    card.meaning = item.meaning;
    card.meaningFrom = item.meaning_from;
  }
  card.example ||= item.example || '';
  if (item.correction) card.correction = item.correction;
}

const settle = (session, batch) => {
  for (const { ref } of batch) {
    const card = findCard(session, ref);
    if (card) card.pending = false;
  }
};

/** When Gemini can't handle a batch, keeps the learner's own text rather than losing it. */
export function keepAsWritten(session, batch) {
  settle(session, batch);
  for (const { ref, text, time } of batch) {
    if (text && !findCard(session, ref)) {
      addCard(session, { type: 'idea', title: shorten(text), words: [text], time });
    }
  }
}
