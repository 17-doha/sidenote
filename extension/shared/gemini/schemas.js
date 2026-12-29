// Response formats Gemini must follow, in its OpenAPI-style schema dialect.
import { CARD_TYPES } from '../card-types.js';

const TEXT = { type: 'STRING' };
const FLAG = { type: 'BOOLEAN' };
const list = (items) => ({ type: 'ARRAY', items });
const object = (properties, required = Object.keys(properties)) => ({
  type: 'OBJECT',
  properties,
  required,
  propertyOrdering: Object.keys(properties),
});
const CARD_TYPE = { type: 'STRING', enum: CARD_TYPES };

export const NOTES_SCHEMA = object({
  items: list(
    object({
      ref: TEXT,
      said: TEXT,
      about_lesson: FLAG,
      card_id: TEXT,
      type: CARD_TYPE,
      title: TEXT,
      meaning: TEXT,
      meaning_from: { type: 'STRING', enum: ['lesson', 'general'] },
      example: TEXT,
      my_words: TEXT,
      correction: TEXT,
    }),
  ),
});

export const REVIEW_SCHEMA = object({
  summary: list(TEXT),
  nodes: list(object({ id: TEXT, label: TEXT, type: CARD_TYPE })),
  edges: list(object({ from: TEXT, to: TEXT, label: TEXT })),
  questions: list(object({ q: TEXT, a: TEXT })),
});
