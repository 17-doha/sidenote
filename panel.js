import { Recorder } from './recorder.js';
import { askNotes, listModels } from './gemini.js';
import { allSessions, cardView, el } from './notes.js';

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
let settings = { key: '', lang: 'en' };
let session = null, tabId = null, windowId = null;
let micOn = true, micBlocked = false, over = false, finishing = false;
let focused = false, active = false, away = false, audibleSince = 0;
const frames = new Map();          // frameId -> { playing, time, at }
let queue = [], ignored = [], sending = false, timer = 0, lastCall = 0, dueAt = 0;

const recorder = new Recorder({
  onClip: (wav) => {
    if (!session) return;
    queue.push({ ref: `a${Date.now()}`, kind: 'audio', wav, time: videoTime() });
    if (over) { over = false; }
    gate(); schedule(300);
  },
  onLevel: (v) => { $('level').firstChild.style.transform = `scaleX(${Math.min(1, v * 8)})`; },
});

// ---------- when to listen ----------
const live = () => [...frames.values()].filter((f) => Date.now() - f.at < 3000);
const videoTime = () => live().find((f) => f.time != null)?.time ?? null;
function playing() {
  const known = live();
  if (known.some((f) => f.playing)) return true;
  // The tab's own "making sound" flag catches players we can't see inside, but it lags after a pause.
  return audibleSince > 0 && (!known.length || Date.now() - audibleSince > 4000);
}
function gate() {
  if (!session) { recorder.set(false); return; }
  const video = playing();
  let text, on = false;
  if (away) text = 'Paused. This tab left the lesson site';
  else if (!active || !focused) text = "Paused. You're not on the lesson tab";
  else if (!micOn) text = 'Mic off. Highlights still count';
  else if (micBlocked) text = "Highlights only. The mic isn't allowed yet";
  else if (video && !over) text = 'Video playing, mic off';
  else { on = true; text = over && video ? 'Listening over the video' : 'Listening'; }
  if (sending) text += '. Writing…';
  recorder.set(on).catch(() => { if (!micBlocked) { micBlocked = true; gate(); } });
  if ($('statusText').textContent !== text) $('statusText').textContent = text;
  $('status').className = on ? 'on' : '';
  $('mic').textContent = micOn ? 'Mic on' : 'Mic off'; $('mic').ariaPressed = String(micOn);
  $('over').ariaPressed = String(over); $('over').disabled = !micOn || micBlocked;
  $('grant').hidden = !micBlocked; $('refollow').hidden = !away;
}

async function look() {
  if (!session) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) { notice('The lesson tab was closed. Your notes are saved. Press Finish, or open the lesson again from the start page.'); active = false; audibleSince = 0; gate(); return; }
  windowId = tab.windowId; active = tab.active;
  focused = (await chrome.windows.get(windowId).catch(() => null))?.focused ?? false;
  audibleSince = tab.audible && !tab.mutedInfo?.muted ? audibleSince || Date.now() : 0;
  if (tab.url?.startsWith('http')) away = new URL(tab.url).origin !== session.origin;
  gate();
}
async function inject() {
  if (!session || away || !tabId) return;
  const target = { tabId, allFrames: true };
  const list = session.cards.filter((c) => c.quote).map((c) => ({ text: c.quote, context: c.context, type: c.type }));
  try {
    await chrome.scripting.executeScript({ target, files: ['content.js'] });
    await chrome.scripting.executeScript({ target, func: (l) => window.__sidenote?.paint(l), args: [list] });
  } catch { /* page still loading, or one Chrome protects */ }
}
async function style() {
  if (session && !away) await chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ['content.css'] }).catch(() => {});
}
chrome.tabs.onUpdated.addListener(async (id, info) => {
  if (id !== tabId) return;
  if (info.url || info.status === 'loading') frames.clear();
  if (info.status || info.url || 'audible' in info) await look();
  if (info.status === 'complete') { await style(); inject(); }
});
chrome.tabs.onActivated.addListener(look);
chrome.windows.onFocusChanged.addListener(look);
setInterval(look, 1000); setInterval(inject, 4000);

chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.to !== 'panel') return;
  if (m.kind === 'mic-allowed') { micBlocked = false; gate(); return; }
  if (!session) return;
  if (m.kind === 'talk-over') return talkOver();
  if (sender.tab?.id !== tabId || away) return;
  if (m.kind === 'media') { frames.set(sender.frameId, { playing: m.playing, time: m.time, at: Date.now() }); gate(); }
  if (m.kind === 'too-long') notice('That selection is very long. Highlight a shorter part to save it.', true);
  if (m.kind === 'highlight') highlight(m);
});

// ---------- collecting ----------
const newCard = (props) => ({ id: `n${++session.count}`, type: 'term', title: '', meaning: '', meaningFrom: 'lesson', example: '', words: [], correction: '', quote: '', context: '', time: null, ...props });
function highlight({ text, context, time }) {
  if (session.cards.some((c) => c.quote === text && c.context === context)) return;
  // Growing or shrinking a selection replaces the one just made.
  const prev = queue.findLast((q) => q.kind === 'highlight');
  const card = prev && session.cards.find((c) => c.id === prev.ref);
  if (card && !prev.sent && (text.includes(card.quote) || card.quote.includes(text))) {
    Object.assign(card, { quote: text, context, title: short(text) }); Object.assign(prev, { text, context });
  } else {
    const c = newCard({ title: short(text), quote: text, context, time, pending: true });
    session.cards.push(c); queue.push({ ref: c.id, kind: 'highlight', text, context });
  }
  save(); render(); schedule(2500);
}
const short = (t) => (t.length > 80 ? `${t.slice(0, 78)}…` : t);
function typed(text) { queue.push({ ref: `t${Date.now()}`, kind: 'typed note', text, time: videoTime() }); schedule(300); }
function talkOver() {
  over = !over; if (!micOn && over) micOn = true;
  gate();
}

// ---------- sending ----------
function schedule(ms) {
  // Space calls out so the free per-minute limit is rarely hit.
  const at = Math.max(Date.now() + ms, lastCall + 4500, dueAt);
  clearTimeout(timer); timer = setTimeout(send, at - Date.now());
}
async function lesson() {
  const empty = { title: session.title, text: session.pageText || '', captions: '' };
  if (away) return empty;
  const got = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => window.__sidenote?.page() }).catch(() => []);
  const pages = got.map((g) => g.result).filter(Boolean);
  if (!pages.length) return empty;
  const main = pages.reduce((a, b) => (b.text.length > a.text.length ? b : a));
  const rest = pages.filter((p) => p !== main && p.text.length > 200).map((p) => p.text.slice(0, 2000));
  session.pageText = main.text;
  return { title: session.title, text: [main.text, ...rest].join('\n\n'), captions: pages.map((p) => p.captions).filter(Boolean).join(' ') };
}
async function send() {
  if (sending || !session || !queue.length) return;
  const s = session;
  let audio = 0; const batch = queue.filter((q) => q.kind !== 'audio' || ++audio <= 4).slice(0, 12);
  batch.forEach((q) => { q.sent = true; });
  sending = true; lastCall = Date.now(); gate();
  try {
    const page = await lesson();
    const known = s.cards.slice(-60).map(({ id, title }) => ({ id, title }));
    const res = await askNotes({ key: settings.key, lang: settings.lang, page, cards: known, items: batch });
    if (session !== s) return;
    apply(res.items || [], batch);
    queue = queue.filter((q) => !batch.includes(q)); dueAt = 0; notice('');
  } catch (e) {
    if (session !== s) return;
    batch.forEach((q) => { q.sent = false; });
    notice(e.message);
    if (e.kind === 'request' || e.kind === 'empty') {
      // Try twice more, then keep the learner's own text rather than lose it.
      batch.forEach((q) => { q.tries = (q.tries || 0) + 1; });
      if (batch.some((q) => q.tries >= 3)) { giveUp(batch); queue = queue.filter((q) => !batch.includes(q)); }
    }
    dueAt = e.kind === 'key' ? Infinity : Date.now() + (e.wait || 5000);
  } finally {
    sending = false; save(); render(); gate();
    if (session && queue.length && dueAt !== Infinity) schedule(300);
  }
}
function giveUp(batch) {
  for (const q of batch) {
    const c = session.cards.find((x) => x.id === q.ref);
    if (c) c.pending = false;
    else if (q.text) session.cards.push(newCard({ type: 'idea', title: short(q.text), words: [q.text], time: q.time }));
  }
}
function apply(items, batch) {
  for (const it of items) {
    const q = batch.find((b) => b.ref === it.ref); if (!q) continue;
    if (q.kind === 'audio' && !it.about_lesson) { if (it.said?.trim()) ignored.unshift(it.said.trim()); continue; }
    const words = q.kind === 'typed note' ? q.text : (it.my_words || (q.kind === 'audio' ? it.said : '')).trim();
    let c = session.cards.find((x) => x.id === (q.kind === 'highlight' ? q.ref : it.card_id));
    if (q.kind === 'highlight' && !c) continue;       // deleted meanwhile
    if (!c) {
      if (!it.title && !words) continue;
      c = newCard({ type: it.type, title: it.title || short(words), time: q.time }); session.cards.push(c);
    } else if (q.kind === 'highlight') { c.type = it.type; c.title = it.title || c.title; }
    if (words && q.kind !== 'highlight') c.words.push(words);
    if (it.type === 'question') c.type = 'question';
    if (it.meaning && (!c.meaning || it.type === 'question')) { c.meaning = it.meaning; c.meaningFrom = it.meaning_from; }
    c.example ||= it.example || '';
    if (it.correction) c.correction = it.correction;
    c.pending = false;
  }
  for (const q of batch) { const c = session.cards.find((x) => x.id === q.ref); if (c) c.pending = false; }
}

// ---------- showing ----------
function save() { if (session) { session.updated = Date.now(); store.set({ [`session:${session.id}`]: session }).catch((e) => notice(`Couldn't save: ${e.message}`)); } }
let noticeTimer = 0;
function notice(text, brief) {
  clearTimeout(noticeTimer);
  $('notice').textContent = text; $('notice').hidden = !text;
  if (brief) noticeTimer = setTimeout(() => notice(''), 5000);
}
function render() {
  if (!session || document.activeElement?.isContentEditable) return;
  $('cards').replaceChildren(...session.cards.toReversed().map((c) => cardView(c, {
    edit: (field, value) => { if (value || field !== 'title') c[field] = value; save(); setTimeout(render); },
    remove: () => { session.cards = session.cards.filter((x) => x !== c); queue = queue.filter((q) => q.ref !== c.id); save(); render(); inject(); },
  })));
  $('empty').hidden = session.cards.length > 0; $('cards').hidden = !session.cards.length;
  $('ignored').hidden = !ignored.length;
  $('ignored').querySelector('summary').textContent = `Left out (${ignored.length})`;
  $('ignored').querySelector('div').replaceChildren(...ignored.map((t) => el('div', { cls: 'line' }, el('span', { dir: 'auto', textContent: t }),
    el('button', { type: 'button', textContent: 'Keep', ariaLabel: `Keep: ${t}`, onclick: () => { ignored = ignored.filter((x) => x !== t); typed(t); render(); } }))));
  inject();
}

async function begin(tab, old) {
  tabId = tab.id; const url = tab.pendingUrl || tab.url;
  session = old || { id: String(Date.now()), url, origin: new URL(url).origin, title: tab.title && !/^https?:/.test(tab.title) ? tab.title : url, started: Date.now(), count: 0, cards: [] };
  for (const c of session.cards) if (c.pending) queue.push({ ref: c.id, kind: 'highlight', text: c.quote, context: c.context });
  frames.clear(); ignored = []; dueAt = 0; micOn = true; over = false; away = false;
  $('home').hidden = true; $('live').hidden = false; notice('');
  micBlocked = (await navigator.permissions.query({ name: 'microphone' })).state !== 'granted';
  if (!old) {
    const named = (id, info) => { if (id !== tabId || !info.title || /^https?:/.test(info.title)) return; session.title = info.title; $('title').textContent = info.title; save(); chrome.tabs.onUpdated.removeListener(named); };
    if (session.title === url) chrome.tabs.onUpdated.addListener(named);
  }
  $('title').textContent = session.title;
  if (micBlocked) allowMic();
  await style(); await look(); render(); if (queue.length) schedule(300);
}
const allowMic = () => chrome.windows.create({ url: 'permission.html', type: 'popup', width: 460, height: 340 });

async function home() {
  $('live').hidden = true; $('home').hidden = false; $('homeError').hidden = true;
  $('needKey').hidden = !!settings.key; $('useTab').disabled = !settings.key;
  $('key').value = settings.key; $('lang').value = settings.lang;
  const list = await allSessions(); $('past').hidden = !list.length;
  $('pastList').replaceChildren(...list.map((s) => el('div', { cls: 'past' }, el('span', { textContent: s.title }), el('span', { cls: 'soft', textContent: `${new Date(s.updated).toLocaleDateString()} · ${s.cards.length} note${s.cards.length === 1 ? '' : 's'}` }),
    el('div', { cls: 'row' },
      el('button', { textContent: 'Continue', disabled: !settings.key, onclick: async () => begin(await chrome.tabs.create({ url: s.url }), s) }),
      el('button', { textContent: 'Review', onclick: () => chrome.tabs.create({ url: `review.html?id=${s.id}` }) }),
      el('button', { cls: 'link', textContent: 'Delete', onclick: async (e) => {
        if (e.target.dataset.sure) { await store.remove([`session:${s.id}`, `review:${s.id}`]); home(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Delete these notes for good?'; }
      } })))));
}
const homeError = (t) => { $('homeError').textContent = t; $('homeError').hidden = !t; };
async function setKey(key) {
  settings.key = key.trim(); await store.set({ settings });
  if (!settings.key) return 'Paste a key first.';
  try { await listModels(settings.key); return ''; } catch (e) { if (e.kind === 'key') { settings.key = ''; await store.set({ settings }); } return e.message; }
}

$('saveKey').onclick = async () => { $('keyResult').textContent = 'Checking…'; const bad = await setKey($('firstKey').value); if (settings.key && !bad) return home(); $('keyResult').textContent = bad; };
$('key').onchange = async () => { homeError(await setKey($('key').value)); $('useTab').disabled = !settings.key; $('needKey').hidden = !!settings.key; };
$('lang').onchange = () => { settings.lang = $('lang').value; store.set({ settings }); };
$('useTab').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!/^https?:/.test(tab?.url || '') || tab.url.startsWith('https://chromewebstore.google.com')) return homeError("Chrome doesn't let extensions read this page. Open your lesson first.");
  begin(tab);
};
$('linkForm').onsubmit = async (e) => {
  e.preventDefault(); if (!settings.key) return homeError('Add your Gemini key first.');
  let url; try { url = new URL($('link').value.trim()); } catch { /* handled below */ }
  if (!/^https?:$/.test(url?.protocol || '')) return homeError('Paste a full link that starts with https://');
  $('link').value = ''; begin(await chrome.tabs.create({ url: url.href }));
};
$('mic').onclick = () => { micOn = !micOn; over = false; gate(); };
$('over').onclick = talkOver;
$('grant').onclick = allowMic;
$('refollow').onclick = async () => { const tab = await chrome.tabs.get(tabId); session.origin = new URL(tab.url).origin; save(); await look(); await style(); inject(); };
$('typeForm').onsubmit = (e) => { e.preventDefault(); const t = $('typed').value.trim(); if (t) { typed(t); $('typed').value = ''; } };
$('finish').onclick = async () => {
  if (finishing) return; finishing = true; $('finish').disabled = true; $('finish').textContent = 'Finishing…';
  micOn = false; gate(); await recorder.busy.catch(() => {});
  // Give notes still being written a moment to land.
  for (let i = 0; i < 60 && (sending || queue.length) && dueAt <= Date.now(); i++) await new Promise((r) => setTimeout(r, 500));
  const s = session, lost = queue.filter((q) => q.kind !== 'highlight').length;
  if (lost && !confirmLost) { confirmLost = true; notice(`${lost} spoken or typed note${lost > 1 ? 's are' : ' is'} still waiting for Gemini and will be lost if you finish now. Press Finish again to finish anyway.`); done(); return; }
  save();
  chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => window.__sidenote?.stop() }).catch(() => {});
  session = null; tabId = null; queue = []; ignored = []; confirmLost = false; clearTimeout(timer); gate(); done(); home();
  if (s.cards.length) chrome.tabs.create({ url: `review.html?id=${s.id}` });
};
let confirmLost = false;
const done = () => { finishing = false; $('finish').disabled = false; $('finish').textContent = 'Finish'; };

navigator.locks.request('sidenote-panel', { ifAvailable: true }, async (lock) => {
  if (!lock) { $('blocked').hidden = false; return; }
  settings = { ...settings, ...(await store.get('settings')).settings };
  await home();
  await new Promise(() => {}); // hold the lock while this panel is open
});
