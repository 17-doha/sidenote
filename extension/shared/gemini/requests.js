import { ask } from './client.js';
import { notesPrompt, reviewPrompt } from './prompts.js';
import { NOTES_SCHEMA, REVIEW_SCHEMA } from './schemas.js';

const quote = JSON.stringify;

function describeLesson({ title, text, captions }, cards) {
  const sections = [`<lesson title=${quote(title)}>`, text];
  if (captions) sections.push(`[Video captions just before now]\n${captions}`);
  sections.push('</lesson>');
  const known = cards.map((card) => `${card.id}: ${card.title}`).join('\n') || '(none)';
  return `${sections.join('\n')}\n\nExisting cards:\n${known}\n\nNew inputs:`;
}

function describeItem({ ref, kind, text, context, wav }) {
  if (kind === 'audio') {
    return [
      { text: `ref ${ref}, audio clip:` },
      { inlineData: { mimeType: 'audio/wav', data: wav } },
    ];
  }
  const around = context ? ` (surrounding text: ${quote(context)})` : '';
  return [{ text: `ref ${ref}, ${kind}: ${quote(text)}${around}` }];
}

/** Turns new highlights, typed notes and audio clips into card data. */
export const requestNotes = ({ key, lang, page, cards, items }) =>
  ask({
    key,
    system: notesPrompt(lang),
    parts: [{ text: describeLesson(page, cards) }, ...items.flatMap(describeItem)],
    schema: NOTES_SCHEMA,
  });

/** Builds the summary, concept map and recall questions for a finished lesson. */
export function requestReview({ key, lang, session }) {
  const cards = session.cards.map(({ title, type, meaning, example, words, correction }) => ({
    title,
    type,
    meaning,
    example,
    learner_said: words,
    correction,
  }));
  return ask({
    key,
    system: reviewPrompt(lang),
    parts: [{ text: quote({ lesson: session.title, cards }) }],
    schema: REVIEW_SCHEMA,
  });
}
