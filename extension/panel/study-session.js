import { requestNotes } from '../shared/gemini/requests.js';
import { saveSession } from '../shared/storage.js';
import { Recorder } from './audio/recorder.js';
import { LessonTab } from './lesson-tab.js';
import { listeningState } from './listening-state.js';
import { NoteQueue } from './note-queue.js';
import * as notes from './session-notes.js';

const HIGHLIGHT_DELAY = 2500; // time to adjust a selection, or say why it matters
const KNOWN_CARDS = 60;

/**
 * One lesson being studied. Connects the tab, microphone and queue to the saved notes.
 * `view` needs: status(state), notes(), notice(text, { brief }), level(value).
 */
export class StudySession {
  #lessonText = '';
  #ref = 0;

  constructor({ session, tabId, settings, micBlocked, view }) {
    Object.assign(this, { session, settings, micBlocked, view });
    this.micOn = true;
    this.talkOver = false;
    this.leftOut = [];
    this.tab = new LessonTab({
      tabId,
      origin: session.origin,
      onChange: () => this.#update(),
      onTitle: (title) => this.#rename(title),
      onClosed: () =>
        view.notice(
          'The lesson tab was closed. Your notes are saved. Press Finish, or open the lesson again from the start page.',
        ),
    });
    this.recorder = new Recorder({
      onClip: (wav) => this.#addClip(wav),
      onLevel: (value) => view.level(value),
    });
    this.queue = new NoteQueue({
      send: (batch) => this.#send(batch),
      onChange: () => this.#changed(),
      onError: ({ message }) => view.notice(message),
      onGiveUp: (batch) => notes.keepAsWritten(session, batch),
    });
  }

  async start() {
    chrome.runtime.onMessage.addListener(this.#onMessage);
    for (const card of this.session.cards.filter(({ pending }) => pending)) this.#enqueue(card);
    await this.tab.open();
    this.#changed();
  }

  /** Closes the mic and gives notes still being written up to 30 seconds to land. */
  async settle() {
    this.micOn = false;
    this.#update();
    await this.recorder.settled;
    for (let i = 0; i < 60 && this.queue.length && !this.queue.stalled; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  stop() {
    chrome.runtime.onMessage.removeListener(this.#onMessage);
    this.#save();
    this.queue.stop();
    this.tab.close();
    this.recorder.set(false);
  }

  toggleMic() {
    this.micOn = !this.micOn;
    this.talkOver = false;
    this.#update();
  }
  toggleTalkOver() {
    this.talkOver = !this.talkOver;
    if (this.talkOver) this.micOn = true;
    this.#update();
  }
  async followPage() {
    await this.tab.follow();
    this.session.origin = this.tab.origin;
    this.#save();
  }
  addTyped(text) {
    this.queue.add({ ref: this.#nextRef('t'), kind: 'typed note', text, time: this.tab.videoTime });
  }
  rescue(text) {
    this.leftOut = this.leftOut.filter((line) => line !== text);
    this.addTyped(text);
    this.#changed();
  }
  editCard(card, field, value) {
    if (value || field !== 'title') card[field] = value;
    this.#changed();
  }
  removeCard(card) {
    this.session.cards = this.session.cards.filter((other) => other !== card);
    this.queue.remove(card.id);
    this.#changed();
  }

  #onMessage = (message, sender) => {
    if (message.to !== 'panel') return;
    if (message.kind === 'mic-allowed') {
      this.micBlocked = false;
      this.#update();
    } else if (message.kind === 'talk-over') {
      this.toggleTalkOver();
    } else if (sender.tab?.id === this.tab.tabId && !this.tab.away) {
      if (message.kind === 'media') this.tab.reportMedia(sender.frameId, message);
      if (message.kind === 'highlight') this.#addHighlight(message);
      if (message.kind === 'too-long') {
        this.view.notice('That selection is very long. Highlight a shorter part to save it.', {
          brief: true,
        });
      }
    }
  };

  #nextRef(prefix) {
    return `${prefix}${++this.#ref}`;
  }
  #enqueue({ id, quote, context }) {
    this.queue.add({ ref: id, kind: 'highlight', text: quote, context }, HIGHLIGHT_DELAY);
  }
  #addHighlight(selection) {
    if (notes.hasHighlight(this.session, selection)) return;
    const open = this.queue.openHighlight;
    const card = open && notes.findCard(this.session, open.ref);
    if (card && notes.isResize(card, selection.text)) {
      notes.resizeHighlight(card, selection);
      Object.assign(open, { text: selection.text, context: selection.context });
      this.queue.postpone(HIGHLIGHT_DELAY);
    } else {
      this.#enqueue(notes.addHighlight(this.session, selection));
    }
    this.#changed();
  }
  #addClip(wav) {
    this.talkOver = false; // talking over the video takes one remark at a time
    this.queue.add({ ref: this.#nextRef('a'), kind: 'audio', wav, time: this.tab.videoTime });
    this.#update();
  }

  async #send(batch) {
    const page = await this.tab.read();
    if (page) this.#lessonText = page.text;
    const answer = await requestNotes({
      key: this.settings.key,
      lang: this.settings.lang,
      page: { title: this.session.title, text: this.#lessonText, captions: page?.captions },
      cards: this.session.cards.slice(-KNOWN_CARDS),
      items: batch,
    });
    this.leftOut.unshift(...notes.applyAnswer(this.session, answer.items ?? [], batch));
    this.view.notice('');
  }

  #rename(title) {
    if (this.session.title !== this.session.url || /^https?:/.test(title)) return;
    this.session.title = title;
    this.#changed();
  }
  #save() {
    this.session.updated = Date.now();
    saveSession(this.session).catch(({ message }) => this.view.notice(`Couldn't save: ${message}`));
  }
  #changed() {
    this.#save();
    this.view.notes();
    this.tab.highlight(
      this.session.cards
        .filter(({ quote }) => quote)
        .map(({ quote, context, type }) => ({ text: quote, context, type })),
    );
    this.#update();
  }
  #update() {
    const state = listeningState({
      away: this.tab.away,
      onLessonTab: this.tab.focused,
      micOn: this.micOn,
      micBlocked: this.micBlocked,
      videoPlaying: this.tab.videoPlaying,
      talkOver: this.talkOver,
    });
    this.recorder.set(state.listening).catch(() => {
      if (this.micBlocked) return;
      this.micBlocked = true;
      this.#update();
    });
    this.view.status({ ...state, writing: this.queue.sending });
  }
}
