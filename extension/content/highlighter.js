(() => {
  const parts = (globalThis.__sidenoteParts ??= {});
  const TYPES = ['term', 'idea', 'example', 'question']; // styled in highlighter.css
  const MAX_TEXT = 400000;
  const HIDDEN = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);
  const highlightName = (type) => `sidenote-${type}`;

  /**
   * Joins the page's text into one string with single spaces. `origins[i]` is the node and
   * offset that character i came from, so a match can be turned back into a range.
   */
  function flattenPage() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (node) =>
      HIDDEN.has(node.parentElement?.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    );
    const origins = [];
    let text = '';
    let previousBlock = null;
    const append = (character, node, offset) => {
      if (character === ' ' && text.endsWith(' ')) return;
      text += character;
      origins.push([node, offset]);
    };
    for (let node; (node = walker.nextNode()) && text.length < MAX_TEXT;) {
      const block = parts.closestBlock(node);
      if (block !== previousBlock && text) append(' ', node, 0);
      previousBlock = block;
      for (let i = 0; i < node.data.length; i++) {
        append(/\s/.test(node.data[i]) ? ' ' : node.data[i], node, i);
      }
    }
    return { text, origins };
  }

  function findRange(page, { text, context }) {
    const near = context ? page.text.indexOf(context) : 0;
    const start = page.text.indexOf(text, Math.max(0, near));
    if (start < 0) return null;
    const [firstNode, firstOffset] = page.origins[start];
    const [lastNode, lastOffset] = page.origins[start + text.length - 1];
    const range = document.createRange();
    range.setStart(firstNode, firstOffset);
    range.setEnd(lastNode, lastOffset + 1);
    return range;
  }

  /** Colours saved text using CSS highlights, so the page's own HTML is never changed. */
  parts.createHighlighter = () => {
    let painted = '';
    return {
      paint(list) {
        if (!globalThis.CSS?.highlights || !document.body) return;
        const state = JSON.stringify(list) + document.body.textContent.length;
        if (state === painted) return;
        painted = state;
        const page = flattenPage();
        for (const type of TYPES) {
          const ranges = list
            .filter((item) => item.type === type)
            .map((item) => findRange(page, item))
            .filter(Boolean);
          CSS.highlights.set(highlightName(type), new Highlight(...ranges));
        }
      },
      clear() {
        for (const type of TYPES) globalThis.CSS?.highlights?.delete(highlightName(type));
      },
    };
  };
})();
