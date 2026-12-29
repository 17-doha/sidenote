import { CARD_TYPE_LABELS } from './card-types.js';

/** The whole lesson as Markdown, with the concept map as a Mermaid diagram. */
export function toMarkdown(session, review) {
  const out = [`# ${session.title}`, '', session.url, ''];
  if (review?.summary?.length)
    out.push('## What I learned', '', ...review.summary.map((s) => `- ${s}`), '');
  if (review?.edges?.length) {
    const clean = (s) => s.replace(/["|\n]/g, ' ');
    out.push(
      '## How it connects',
      '',
      '```mermaid',
      'graph TD',
      ...review.nodes.map((n) => `  ${n.id}["${clean(n.label)}"]`),
      ...review.edges.map((e) => `  ${e.from} -->|"${clean(e.label)}"| ${e.to}`),
      '```',
      '',
    );
  }
  for (const [type, name] of Object.entries(CARD_TYPE_LABELS)) {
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
  if (review?.questions?.length)
    out.push(
      '## Test myself',
      '',
      ...review.questions.flatMap((q, i) => [`${i + 1}. ${q.q}`, `   Answer: ${q.a}`]),
      '',
    );
  return out.join('\n');
}
