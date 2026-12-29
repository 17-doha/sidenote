const MIN_GAP = 4500; // keeps calls under the free per-minute limit
const MAX_ITEMS = 12;
const MAX_AUDIO = 4;
const MAX_TRIES = 3;

/**
 * Sends notes to Gemini in small batches, one batch at a time, and retries failures.
 * `send(batch)` does the call. `onGiveUp(batch)` gets notes that can never succeed.
 */
export class NoteQueue {
  #items = [];
  #timer = 0;
  #lastCall = 0;
  #notBefore = 0;
  #stopped = false;

  constructor({ send, onChange, onError, onGiveUp }) {
    Object.assign(this, { send, onChange, onError, onGiveUp });
    this.sending = false;
  }

  get length() {
    return this.#items.length;
  }
  /** True while a failure means nothing will be sent for a while. */
  get stalled() {
    return this.#notBefore > Date.now();
  }
  /** Notes that exist only here. Highlights are already saved as cards. */
  get unsaved() {
    return this.#items.filter(({ kind }) => kind !== 'highlight').length;
  }

  add(item, delay = 300) {
    this.#items.push(item);
    this.#schedule(delay);
  }
  /** The newest highlight, if it hasn't been sent and can still be changed. */
  get openHighlight() {
    const item = this.#items.findLast(({ kind }) => kind === 'highlight');
    return item && !item.sent ? item : null;
  }
  postpone(delay) {
    this.#schedule(delay);
  }
  remove(ref) {
    this.#items = this.#items.filter((item) => item.ref !== ref);
  }
  stop() {
    this.#stopped = true;
    this.#items = [];
    clearTimeout(this.#timer);
  }

  #schedule(delay) {
    if (this.#stopped || this.#notBefore === Infinity) return;
    const at = Math.max(Date.now() + delay, this.#lastCall + MIN_GAP, this.#notBefore);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#flush(), at - Date.now());
  }

  #nextBatch() {
    let audio = 0;
    return this.#items
      .filter(({ kind }) => kind !== 'audio' || ++audio <= MAX_AUDIO)
      .slice(0, MAX_ITEMS);
  }
  #drop(batch) {
    this.#items = this.#items.filter((item) => !batch.includes(item));
  }

  async #flush() {
    if (this.sending || this.#stopped || !this.#items.length) return;
    const batch = this.#nextBatch();
    for (const item of batch) item.sent = true;
    this.sending = true;
    this.#lastCall = Date.now();
    this.onChange();
    try {
      await this.send(batch);
      this.#drop(batch);
      this.#notBefore = 0;
    } catch (error) {
      if (!this.#stopped) this.#recover(batch, error);
    } finally {
      this.sending = false;
      if (!this.#stopped) {
        this.onChange();
        if (this.#items.length) this.#schedule(300);
      }
    }
  }

  #recover(batch, error) {
    for (const item of batch) item.sent = false;
    if (error.kind === 'request' || error.kind === 'empty') {
      for (const item of batch) item.tries = (item.tries ?? 0) + 1;
      if (batch.some(({ tries }) => tries >= MAX_TRIES)) {
        this.#drop(batch);
        this.onGiveUp(batch);
      }
    }
    // A rejected key can't fix itself, so stop trying.
    this.#notBefore = error.kind === 'key' ? Infinity : Date.now() + (error.wait || 5000);
    this.onError(error);
  }
}
