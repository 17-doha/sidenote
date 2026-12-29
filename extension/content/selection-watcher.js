(() => {
  const parts = (globalThis.__sidenoteParts ??= {});
  const SETTLE = 700; // a selection counts once it stops changing
  const MIN_LENGTH = 2;
  const MAX_LENGTH = 1500;
  const CONTEXT = 300; // characters kept on each side

  function surroundingText(block, text) {
    const all = parts.collapseSpaces(block?.innerText);
    const at = Math.max(0, all.indexOf(text));
    return all.slice(Math.max(0, at - CONTEXT), at + text.length + CONTEXT);
  }

  /** Calls `onSelect({ text, context })` for each finished selection, or `onTooLong()`. */
  parts.watchSelection = ({ onSelect, onTooLong }) => {
    let lastText = '';
    let timer = 0;
    let dragging = false;

    const check = () => {
      if (dragging) return;
      const selection = getSelection();
      const text = parts.collapseSpaces(String(selection ?? ''));
      if (text === lastText) return;
      const block = parts.closestBlock(selection?.anchorNode);
      if (block?.isContentEditable) return;
      lastText = text;
      if (text.length < MIN_LENGTH) return;
      if (text.length > MAX_LENGTH) onTooLong();
      else onSelect({ text, context: surroundingText(block, text) });
    };
    const checkSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(check, SETTLE);
    };
    const startDrag = () => {
      dragging = true;
    };
    const endDrag = () => {
      dragging = false;
      checkSoon();
    };

    const listeners = [
      ['pointerdown', startDrag],
      ['pointerup', endDrag],
      ['pointercancel', endDrag],
      ['selectionchange', checkSoon],
    ];
    for (const [event, listener] of listeners) document.addEventListener(event, listener, true);
    return () => {
      clearTimeout(timer);
      for (const [event, listener] of listeners) {
        document.removeEventListener(event, listener, true);
      }
    };
  };
})();
