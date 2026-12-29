// Runs only in frames of the tab the learner chose. Injected repeatedly, so it must start once.
(() => {
  if (globalThis.__sidenote) return;
  const parts = globalThis.__sidenoteParts;

  const send = (message) => {
    try {
      chrome.runtime.sendMessage({ to: 'panel', ...message }).catch(() => {});
    } catch {
      stop(); // the extension was reloaded or removed
    }
  };

  const highlighter = parts.createHighlighter();
  const stopWatchers = [];
  function stop() {
    for (const stopWatcher of stopWatchers) stopWatcher();
    highlighter.clear();
    delete globalThis.__sidenote;
  }

  globalThis.__sidenote = {
    paint: highlighter.paint,
    page: () => ({ text: parts.readPage(), captions: parts.recentCaptions() }),
    stop,
  };
  stopWatchers.push(
    parts.watchSelection({
      onSelect: (selection) => send({ kind: 'highlight', time: parts.mediaTime(), ...selection }),
      onTooLong: () => send({ kind: 'too-long' }),
    }),
    parts.watchMedia((state) => send({ kind: 'media', ...state })),
  );
})();
