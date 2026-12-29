(() => {
  const parts = (globalThis.__sidenoteParts ??= {});
  const MAX_TEXT = 24000;
  const BLOCKS =
    'p, li, td, th, h1, h2, h3, h4, h5, blockquote, pre, dd, dt, figcaption, section, div';

  parts.collapseSpaces = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

  parts.closestBlock = (node) =>
    (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest(BLOCKS);

  /** The lesson's readable text. Very long pages are cut to the part being read. */
  parts.readPage = () => {
    const main = [...document.querySelectorAll('main, article, [role=main]')].find(
      (element) => element.innerText.length > 400,
    );
    const text = ((main ?? document.body)?.innerText ?? '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text.length <= MAX_TEXT) return text;
    const scrolled = scrollY / Math.max(1, document.documentElement.scrollHeight);
    const ideal = Math.floor(scrolled * text.length - MAX_TEXT / 3);
    const start = Math.min(text.length - MAX_TEXT, Math.max(0, ideal));
    return text.slice(start, start + MAX_TEXT);
  };
})();
