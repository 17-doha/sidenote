import { byId } from '../shared/dom.js';
import { loadSettings } from '../shared/storage.js';
import { HomeView, openReview } from './home-view.js';
import { LiveView } from './live-view.js';
import { createSession } from './session-notes.js';
import { StudySession } from './study-session.js';

const LOCK = 'sidenote-panel';

async function run() {
  const home = new HomeView({ settings: await loadSettings(), onOpen: start });
  const live = new LiveView({ onFinish: finish, onAllowMic: askForMic });
  let study = null;
  let warned = false;

  async function start({ tab, session }) {
    const mic = await navigator.permissions.query({ name: 'microphone' });
    const micBlocked = mic.state !== 'granted';
    study = new StudySession({
      session: session ?? createSession({ url: tab.pendingUrl || tab.url, title: tab.title }),
      tabId: tab.id,
      settings: home.settings,
      micBlocked,
      view: live,
    });
    warned = false;
    home.hide();
    live.show(study);
    if (micBlocked) askForMic();
    await study.start();
  }

  async function finish() {
    live.finishing(true);
    await study.settle();
    live.finishing(false);
    const { unsaved } = study.queue;
    if (unsaved && !warned) {
      warned = true;
      const waiting = unsaved === 1 ? 'note is' : 'notes are';
      live.notice(
        `${unsaved} spoken or typed ${waiting} still waiting for Gemini and will be lost if you finish now. Press Finish again to finish anyway.`,
      );
      return;
    }
    const { id, cards } = study.session;
    study.stop();
    live.hide();
    await home.show();
    if (cards.length) openReview(id);
  }

  await home.show();
}

// Chrome can't show a permission prompt inside a side panel, so it gets its own window.
const askForMic = () =>
  chrome.windows.create({
    url: chrome.runtime.getURL('permission/permission.html'),
    type: 'popup',
    width: 460,
    height: 340,
  });

// Two panels writing the same notes would overwrite each other, so only one may run.
navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => {
  if (!lock) {
    byId('blocked').hidden = false;
    return;
  }
  await run();
  await new Promise(() => {}); // hold the lock while this panel is open
});
