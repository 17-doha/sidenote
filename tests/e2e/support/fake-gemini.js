const BLANK = {
  said: '',
  about_lesson: true,
  card_id: '',
  type: 'term',
  title: '',
  meaning: '',
  meaning_from: 'lesson',
  example: '',
  my_words: '',
  correction: '',
};
const REMARKS = [
  {
    said: 'Meridian is a schema type',
    title: 'Meridian',
    my_words: 'Meridian is a schema type',
    correction: 'Meridian is the example company.',
  },
  { said: 'What is for dinner', about_lesson: false },
];
const REVIEW = {
  summary: ['A judge returns a verdict.'],
  nodes: [
    { id: 'a', label: 'Judge', type: 'term' },
    { id: 'b', label: 'Verdict', type: 'term' },
  ],
  edges: [{ from: 'a', to: 'b', label: 'returns' }],
  questions: [{ q: 'What does a judge return?', a: 'A verdict.' }],
};

/** Stands in for the Gemini API. The first remark is about the lesson; later ones aren't. */
export class FakeGemini {
  requests = [];
  remarks = 0;

  async install(context) {
    await context.route('https://generativelanguage.googleapis.com/**', (route) => {
      const body = route.request().postDataJSON();
      if (!body) {
        return route.fulfill({ json: { models: [{ name: 'models/gemini-3.5-flash-lite' }] } });
      }
      const { parts } = body.contents[0];
      const isReview = 'summary' in body.generationConfig.responseSchema.properties;
      if (!isReview) this.requests.push(parts[0].text);
      const answer = isReview ? REVIEW : { items: this.#describe(parts) };
      return route.fulfill({
        json: { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] },
      });
    });
  }

  #describe(parts) {
    return parts.flatMap(({ text = '' }) => {
      const [, ref, kind, value] =
        text.match(/^ref (\w+), (audio clip|highlight|typed note):(.*)/s) ?? [];
      if (!ref) return [];
      if (kind === 'audio clip') {
        const remark = REMARKS[Math.min(this.remarks++, REMARKS.length - 1)];
        return [{ ...BLANK, ref, ...remark }];
      }
      const [, title] = value.match(/"(.*?)"/);
      return [{ ...BLANK, ref, title, meaning: `Meaning of ${title}` }];
    });
  }
}
