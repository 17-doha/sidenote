import { cardView } from '../shared/card-view.js';
import { byId, el } from '../shared/dom.js';

/** The panel while a lesson is being studied. */
export class LiveView {
  #noticeTimer = 0;

  constructor({ onFinish, onAllowMic }) {
    byId('mic').onclick = () => this.study.toggleMic();
    byId('over').onclick = () => this.study.toggleTalkOver();
    byId('refollow').onclick = () => this.study.followPage();
    byId('grant').onclick = onAllowMic;
    byId('finish').onclick = onFinish;
    byId('typeForm').onsubmit = (event) => {
      event.preventDefault();
      const text = byId('typed').value.trim();
      if (text) this.study.addTyped(text);
      byId('typed').value = '';
    };
  }

  show(study) {
    this.study = study;
    this.notice('');
    byId('live').hidden = false;
  }
  hide() {
    byId('live').hidden = true;
  }
  finishing(busy) {
    byId('finish').disabled = busy;
    byId('finish').textContent = busy ? 'Finishing…' : 'Finish';
  }

  status({ listening, label, writing }) {
    const { micOn, micBlocked, talkOver, tab } = this.study;
    const text = writing ? `${label}. Writing…` : label;
    // Unchanged text is left alone so screen readers don't repeat it every second.
    if (byId('statusText').textContent !== text) byId('statusText').textContent = text;
    byId('status').classList.toggle('on', listening);
    byId('mic').textContent = micOn ? 'Mic on' : 'Mic off';
    byId('mic').ariaPressed = String(micOn);
    byId('over').ariaPressed = String(talkOver);
    byId('over').disabled = !micOn || micBlocked;
    byId('grant').hidden = !micBlocked;
    byId('refollow').hidden = !tab.away;
  }
  level(value) {
    byId('level').firstElementChild.style.transform = `scaleX(${Math.min(1, value * 8)})`;
  }
  notice(text, { brief = false } = {}) {
    clearTimeout(this.#noticeTimer);
    byId('notice').textContent = text;
    byId('notice').hidden = !text;
    if (brief) this.#noticeTimer = setTimeout(() => this.notice(''), 5000);
  }

  notes() {
    const { session } = this.study;
    byId('title').textContent = session.title;
    this.#leftOut();
    if (document.activeElement?.isContentEditable) return; // don't redraw a card being edited
    byId('empty').hidden = session.cards.length > 0;
    byId('cards').hidden = !session.cards.length;
    byId('cards').replaceChildren(...session.cards.toReversed().map((card) => this.#card(card)));
  }
  #card(card) {
    return cardView(card, {
      // Wait for focus to leave the field before redrawing it.
      edit: (field, value) => setTimeout(() => this.study.editCard(card, field, value)),
      remove: () => this.study.removeCard(card),
    });
  }
  #leftOut() {
    const { leftOut } = this.study;
    byId('ignored').hidden = !leftOut.length;
    byId('ignored').querySelector('summary').textContent = `Left out (${leftOut.length})`;
    byId('ignored')
      .querySelector('div')
      .replaceChildren(
        ...leftOut.map((text) =>
          el(
            'div',
            { cls: 'line' },
            el('span', { dir: 'auto', textContent: text }),
            el('button', {
              type: 'button',
              textContent: 'Keep',
              ariaLabel: `Keep: ${text}`,
              onclick: () => this.study.rescue(text),
            }),
          ),
        ),
      );
  }
}
