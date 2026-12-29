// Everything Sidenote keeps lives in chrome.storage.local, under these keys.
const store = chrome.storage.local;
const sessionKey = (id) => `session:${id}`;
const reviewKey = (id) => `review:${id}`;
const DEFAULT_SETTINGS = { key: '', lang: 'en' };

export async function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...(await store.get('settings')).settings };
}
export const saveSettings = (settings) => store.set({ settings });

export async function listSessions() {
  const all = await store.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith('session:'))
    .map(([, session]) => session)
    .sort((a, b) => b.updated - a.updated);
}
export const loadSession = async (id) => (await store.get(sessionKey(id)))[sessionKey(id)];
export const saveSession = (session) => store.set({ [sessionKey(session.id)]: session });
export const deleteSession = (id) => store.remove([sessionKey(id), reviewKey(id)]);

/** A review records the session's `updated` time, so a stale one can be rebuilt. */
export const loadReview = async (id) => (await store.get(reviewKey(id)))[reviewKey(id)];
export const saveReview = (session, data) =>
  store.set({ [reviewKey(session.id)]: { data, cards: session.updated } });
