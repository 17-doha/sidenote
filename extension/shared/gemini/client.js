const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT = 60_000;
const HOUR = 3_600_000;

// Free-tier models, best fit first. The first one the key can use wins.
const PREFERRED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

/**
 * `kind` says what the caller can do about it:
 * - key: the learner must fix the API key
 * - offline, busy, limit: try again after `wait` milliseconds
 * - request, empty: this content failed, and may keep failing
 * - model, minute, daily: handled here by trying another model
 */
export class ApiError extends Error {
  constructor(kind, message, wait = 0) {
    super(message);
    this.kind = kind;
    this.wait = wait;
  }
}

function toApiError(status, body) {
  const details = JSON.stringify(body);
  const message = body.error?.message || `Error ${status}`;
  if (status === 401 || /API_KEY_INVALID|API key (not valid|expired)/i.test(details)) {
    return new ApiError('key', 'Gemini rejected this API key. Check it in Settings.');
  }
  if (status === 403) return new ApiError('key', `Gemini refused access: ${message}`);
  if (status === 404) return new ApiError('model', message);
  if (status === 429) {
    const seconds = Number(details.match(/"retryDelay":"([\d.]+)s"/)?.[1] ?? 30);
    const kind = /PerDay/i.test(details) ? 'daily' : 'minute';
    return new ApiError(kind, 'Free limit reached for now.', (seconds + 1) * 1000);
  }
  if (status >= 500) return new ApiError('busy', 'Gemini is busy. Retrying.', 10_000);
  return new ApiError('request', message);
}

async function call(path, key, body) {
  let response;
  try {
    response = await fetch(`${BASE_URL}/${path}`, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      'offline',
      "Can't reach Gemini. Your notes are safe and I'll retry.",
      10_000,
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw toApiError(response.status, data);
  return data;
}

const modelsByKey = new Map();

/** The models this key can use, best first. Also serves as a check that the key works. */
export async function listModels(key) {
  if (!modelsByKey.has(key)) {
    const { models = [] } = await call('models?pageSize=1000', key);
    const available = new Set(models.map(({ name }) => name.replace('models/', '')));
    const usable = PREFERRED_MODELS.filter((model) => available.has(model));
    modelsByKey.set(key, usable.length ? usable : PREFERRED_MODELS);
  }
  return modelsByKey.get(key);
}

function parseAnswer(data) {
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text ?? '')
    .join('');
  try {
    return JSON.parse(text.replace(/^```(?:json)?|```$/g, ''));
  } catch {
    throw new ApiError('empty', 'Gemini sent back an unreadable answer.', 3000);
  }
}

const restingUntil = new Map(); // model -> when it may be tried again
const REST = {
  model: () => Infinity,
  daily: () => Date.now() + HOUR,
  minute: ({ wait }) => Date.now() + wait,
};

/** Asks Gemini for JSON matching `schema`, moving to another model when one hits its limit. */
export async function ask({ key, system, parts, schema }) {
  if (!key) throw new ApiError('key', 'Add your Gemini API key in Settings.');
  const models = await listModels(key);
  const restEnds = (model) => restingUntil.get(model) ?? 0;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  };
  for (const model of models) {
    if (restEnds(model) > Date.now()) continue;
    try {
      return parseAnswer(await call(`models/${model}:generateContent`, key, body));
    } catch (error) {
      if (!REST[error.kind]) throw error;
      restingUntil.set(model, REST[error.kind](error));
    }
  }
  const soonest = Math.min(...models.map(restEnds));
  if (soonest === Infinity) {
    throw new ApiError('request', 'No Gemini model is available for this key.');
  }
  throw new ApiError(
    'limit',
    "Gemini's free limit is used up for now. Your notes are waiting and will finish by themselves.",
    Math.min(Math.max(soonest - Date.now(), 2000), 600_000),
  );
}
