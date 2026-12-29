import { byId, el } from '../shared/dom.js';
import { listModels } from '../shared/gemini/client.js';
import { deleteSession, listSessions, saveSettings } from '../shared/storage.js';

const isWebPage = (url) => /^https?:/.test(url ?? '');
const isProtected = (url) => url.startsWith('https://chromewebstore.google.com');

/** The start page: API key, which lesson to follow, earlier lessons and settings. */
export class HomeView {
  constructor({ settings, onOpen }) {
    Object.assign(this, { settings, onOpen });
    byId('saveKey').onclick = () => this.#saveFirstKey();
    byId('key').onchange = async () => {
      this.#error(await this.#setKey(byId('key').value));
      this.#showKeyState();
    };
    byId('lang').onchange = () => {
      settings.lang = byId('lang').value;
      saveSettings(settings);
    };
    byId('useTab').onclick = () => this.#useCurrentTab();
    byId('linkForm').onsubmit = (event) => {
      event.preventDefault();
      this.#openLink(byId('link').value.trim());
    };
  }

  async show() {
    byId('home').hidden = false;
    byId('key').value = this.settings.key;
    byId('lang').value = this.settings.lang;
    this.#error('');
    this.#showKeyState();
    const sessions = await listSessions();
    byId('past').hidden = !sessions.length;
    byId('pastList').replaceChildren(...sessions.map((session) => this.#pastLesson(session)));
  }
  hide() {
    byId('home').hidden = true;
  }

  #error(text) {
    byId('homeError').textContent = text;
    byId('homeError').hidden = !text;
  }
  #showKeyState() {
    byId('needKey').hidden = Boolean(this.settings.key);
    byId('useTab').disabled = !this.settings.key;
  }

  /** Saves a key and checks it with Gemini. Returns a problem to show, or ''. */
  async #setKey(value) {
    this.settings.key = value.trim();
    let problem = this.settings.key ? '' : 'Paste a key first.';
    if (!problem) {
      try {
        await listModels(this.settings.key);
      } catch (error) {
        if (error.kind === 'key') this.settings.key = '';
        problem = error.message;
      }
    }
    await saveSettings(this.settings);
    return problem;
  }
  async #saveFirstKey() {
    byId('keyResult').textContent = 'Checking…';
    const problem = await this.#setKey(byId('firstKey').value);
    byId('keyResult').textContent = problem;
    if (!problem) this.show();
  }

  async #useCurrentTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!isWebPage(tab?.url) || isProtected(tab.url)) {
      this.#error("Chrome doesn't let extensions read this page. Open your lesson first.");
      return;
    }
    this.onOpen({ tab });
  }
  async #openLink(link) {
    if (!this.settings.key) return this.#error('Add your Gemini key first.');
    if (!isWebPage(link) || !URL.canParse(link)) {
      return this.#error('Paste a full link that starts with https://');
    }
    byId('link').value = '';
    this.onOpen({ tab: await chrome.tabs.create({ url: link }) });
  }

  #pastLesson(session) {
    const count = session.cards.length;
    const date = new Date(session.updated).toLocaleDateString();
    const resume = async () =>
      this.onOpen({ tab: await chrome.tabs.create({ url: session.url }), session });
    const remove = async ({ target }) => {
      if (!target.dataset.confirmed) {
        target.dataset.confirmed = 'yes';
        target.textContent = 'Delete these notes for good?';
        return;
      }
      await deleteSession(session.id);
      this.show();
    };
    return el(
      'div',
      { cls: 'past' },
      el('span', { textContent: session.title }),
      el('span', { cls: 'soft', textContent: `${date} · ${count} note${count === 1 ? '' : 's'}` }),
      el(
        'div',
        { cls: 'row' },
        el('button', {
          textContent: 'Continue',
          disabled: !this.settings.key,
          onclick: resume,
        }),
        el('button', { textContent: 'Review', onclick: () => openReview(session.id) }),
        el('button', { cls: 'link', textContent: 'Delete', onclick: remove }),
      ),
    );
  }
}

export const openReview = (id) =>
  chrome.tabs.create({ url: chrome.runtime.getURL(`review/review.html?id=${id}`) });
