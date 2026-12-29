// Injected only into the tab the learner chose, never into other tabs.
(() => {
  if (window.__sidenote) return;
  const send = (m) => { try { chrome.runtime.sendMessage({ to: 'panel', ...m }).catch(() => {}); } catch { stop(); } };
  const squash = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const media = () => [...document.querySelectorAll('video,audio')];
  const audible = (m) => !m.paused && !m.ended && !m.muted && m.volume > 0 && m.readyState > 2;
  const current = () => media().filter((m) => m.currentTime > 0 || !m.paused).sort((a, b) => (b.duration || 0) - (a.duration || 0))[0];

  const report = () => {
    const all = media().filter((m) => !(m.muted && m.loop));
    if (all.length) send({ kind: 'media', playing: all.some(audible), time: current()?.currentTime ?? null });
  };
  const events = ['play', 'playing', 'pause', 'ended', 'volumechange', 'emptied'];
  events.forEach((e) => document.addEventListener(e, report, true));
  const beat = setInterval(report, 1000);

  let last = '', timer = 0, down = false;
  const block = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest('p,li,td,th,h1,h2,h3,h4,h5,blockquote,pre,dd,dt,figcaption,section,div');
  const check = () => {
    if (down) return;
    const sel = getSelection();
    const text = squash(String(sel || ''));
    if (text.length < 2) { last = ''; return; }
    if (text === last) return;
    const el = block(sel.anchorNode);
    if (el?.isContentEditable) return;
    last = text;
    if (text.length > 1500) return send({ kind: 'too-long' });
    const around = squash(el?.innerText || '');
    const at = Math.max(0, around.indexOf(text));
    send({ kind: 'highlight', text, context: around.slice(Math.max(0, at - 300), at + text.length + 300), time: current()?.currentTime ?? null });
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(check, 700); };
  const onDown = () => { down = true; };
  const onUp = () => { down = false; later(); };
  document.addEventListener('pointerdown', onDown, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);
  document.addEventListener('selectionchange', later);

  function stop() {
    clearInterval(beat); clearTimeout(timer);
    events.forEach((e) => document.removeEventListener(e, report, true));
    document.removeEventListener('pointerdown', onDown, true);
    removeEventListener('pointerup', onUp, true);
    removeEventListener('pointercancel', onUp, true);
    document.removeEventListener('selectionchange', later);
    for (const t of ['term', 'idea', 'example', 'question']) globalThis.CSS?.highlights?.delete(`sidenote-${t}`);
    delete window.__sidenote;
  }

  let painted = '';
  function paint(list) {
    if (!globalThis.CSS?.highlights || !document.body) return;
    const stamp = JSON.stringify(list) + document.body.textContent.length;
    if (stamp === painted) return;
    painted = stamp;
    // Flatten the page to one whitespace-normalised string, remembering where each character came from.
    let flat = ''; const from = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(n.parentElement?.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    let prevBlock = null;
    for (let n; (n = walk.nextNode()) && flat.length < 400000;) {
      const b = block(n);
      if (b !== prevBlock && flat && !flat.endsWith(' ')) { flat += ' '; from.push([n, 0]); }
      prevBlock = b;
      for (let i = 0; i < n.data.length; i++) {
        const c = /\s/.test(n.data[i]) ? ' ' : n.data[i];
        if (c === ' ' && flat.endsWith(' ')) continue;
        flat += c; from.push([n, i]);
      }
    }
    const ranges = {};
    for (const { text, context, type } of list) {
      const near = context ? flat.indexOf(context) : -1;
      const at = flat.indexOf(text, Math.max(0, near));
      if (at < 0) continue;
      const r = document.createRange();
      const [a, ai] = from[at], [z, zi] = from[at + text.length - 1];
      r.setStart(a, ai); r.setEnd(z, zi + 1);
      (ranges[type] ||= []).push(r);
    }
    for (const t of ['term', 'idea', 'example', 'question']) CSS.highlights.set(`sidenote-${t}`, new Highlight(...(ranges[t] || [])));
  }

  function page() {
    const root = [...document.querySelectorAll('main,article,[role=main]')].find((e) => e.innerText.length > 400) || document.body;
    let text = (root?.innerText || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    const max = 24000;
    if (text.length > max) {
      const pos = scrollY / Math.max(1, document.documentElement.scrollHeight);
      const start = Math.min(text.length - max, Math.max(0, Math.floor(pos * text.length - max / 3)));
      text = text.slice(start, start + max);
    }
    const m = current(); let captions = '';
    for (const track of m?.textTracks || []) {
      const cues = [...(track.cues || [])].filter((c) => c.endTime > m.currentTime - 120 && c.startTime <= m.currentTime + 2);
      if (cues.length) { captions = cues.map((c) => c.text).join(' ').slice(-4000); break; }
    }
    return { title: document.title, text, captions };
  }
  window.__sidenote = { page, paint, stop };
  report();
})();
