const LOOK_EVERY = 1000;
const INJECT_EVERY = 4000; // picks up frames and content that load late
const FRAME_EXPIRES = 3000;
const SOUND_LAG = 4000; // how long Chrome may keep reporting sound after a pause

const CONTENT_SCRIPTS = [
  'content/media-watcher.js',
  'content/page-text.js',
  'content/selection-watcher.js',
  'content/highlighter.js',
  'content/main.js', // starts the others, so it comes last
];

/** The one tab being studied: whether the learner is on it, what plays in it, and its text. */
export class LessonTab {
  #frames = new Map(); // frameId -> { playing, time, at }
  #soundSince = 0;
  #highlights = [];
  #timers = [];

  constructor({ tabId, origin, onChange, onTitle, onClosed }) {
    Object.assign(this, { tabId, origin, onChange, onTitle, onClosed });
    this.away = false;
    this.focused = false;
  }

  async open() {
    chrome.tabs.onUpdated.addListener(this.#updated);
    chrome.tabs.onActivated.addListener(this.#look);
    chrome.windows.onFocusChanged.addListener(this.#look);
    this.#timers = [
      setInterval(this.#look, LOOK_EVERY),
      setInterval(() => this.#inject(), INJECT_EVERY),
    ];
    await this.#addStyles();
    await this.#look();
  }

  close() {
    chrome.tabs.onUpdated.removeListener(this.#updated);
    chrome.tabs.onActivated.removeListener(this.#look);
    chrome.windows.onFocusChanged.removeListener(this.#look);
    this.#timers.forEach(clearInterval);
    this.#run(() => window.__sidenote?.stop());
  }

  /** Accepts the page the tab is on now as part of the lesson. */
  async follow() {
    const { url } = await chrome.tabs.get(this.tabId);
    this.origin = new URL(url).origin;
    await this.#look();
    await this.#addStyles();
    this.#inject();
  }

  highlight(list) {
    this.#highlights = list;
    this.#inject();
  }

  reportMedia(frameId, { playing, time }) {
    this.#frames.set(frameId, { playing, time, at: Date.now() });
    this.onChange();
  }

  get videoTime() {
    return this.#liveFrames.find(({ time }) => time != null)?.time ?? null;
  }

  get videoPlaying() {
    const frames = this.#liveFrames;
    if (frames.some(({ playing }) => playing)) return true;
    // Chrome's "tab is making sound" flag catches players we can't see inside.
    return this.#soundSince > 0 && (!frames.length || Date.now() - this.#soundSince > SOUND_LAG);
  }

  /** The lesson's readable text and recent captions, or null if the page can't be read. */
  async read() {
    if (this.away) return null;
    const results = await this.#run(() => window.__sidenote?.page());
    const pages = results.map(({ result }) => result).filter(Boolean);
    if (!pages.length) return null;
    const main = pages.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    const embedded = pages
      .filter((page) => page !== main && page.text.length > 200)
      .map(({ text }) => text.slice(0, 2000));
    return {
      text: [main.text, ...embedded].join('\n\n'),
      captions: pages
        .map(({ captions }) => captions)
        .filter(Boolean)
        .join(' '),
    };
  }

  get #liveFrames() {
    return [...this.#frames.values()].filter(({ at }) => Date.now() - at < FRAME_EXPIRES);
  }
  get #target() {
    return { tabId: this.tabId, allFrames: true };
  }
  #run(func, args = []) {
    return chrome.scripting.executeScript({ target: this.#target, func, args }).catch(() => []);
  }

  #look = async () => {
    const tab = await chrome.tabs.get(this.tabId).catch(() => null);
    if (!tab) {
      this.focused = false;
      this.#soundSince = 0;
      this.onClosed();
    } else {
      const win = await chrome.windows.get(tab.windowId).catch(() => null);
      this.focused = tab.active && (win?.focused ?? false);
      const audible = tab.audible && !tab.mutedInfo?.muted;
      this.#soundSince = audible ? this.#soundSince || Date.now() : 0;
      if (tab.url?.startsWith('http')) this.away = new URL(tab.url).origin !== this.origin;
    }
    this.onChange();
  };

  #updated = async (id, info) => {
    if (id !== this.tabId) return;
    if (info.title) this.onTitle(info.title);
    if (info.url || info.status === 'loading') this.#frames.clear();
    if (info.status || info.url || 'audible' in info) await this.#look();
    if (info.status === 'complete') {
      await this.#addStyles();
      this.#inject();
    }
  };

  async #addStyles() {
    if (this.away) return;
    const files = ['content/highlighter.css'];
    await chrome.scripting.insertCSS({ target: this.#target, files }).catch(() => {});
  }
  async #inject() {
    if (this.away) return;
    const files = CONTENT_SCRIPTS;
    // Fails while a page is loading, or on pages Chrome protects. The next pass retries.
    await chrome.scripting.executeScript({ target: this.#target, files }).catch(() => {});
    await this.#run((list) => window.__sidenote?.paint(list), [this.#highlights]);
  }
}
