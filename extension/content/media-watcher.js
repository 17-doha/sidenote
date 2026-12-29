// Content scripts can't be ES modules, so each file adds one part to a shared object.
(() => {
  const parts = (globalThis.__sidenoteParts ??= {});
  const EVENTS = ['play', 'playing', 'pause', 'ended', 'volumechange', 'emptied'];
  const REPORT_EVERY = 1000;

  const allMedia = () => [...document.querySelectorAll('video, audio')];
  const isAudible = (media) =>
    !media.paused && !media.ended && !media.muted && media.volume > 0 && media.readyState > 2;
  const isDecoration = (media) => media.muted && media.loop;

  /** The lesson's own player: of everything that has been started, the longest. */
  const mainMedia = () =>
    allMedia()
      .filter((media) => media.currentTime > 0 || !media.paused)
      .sort((a, b) => (b.duration || 0) - (a.duration || 0))[0];

  /** Reports whether this frame is playing sound, on every change and once a second. */
  parts.watchMedia = (onReport) => {
    const report = () => {
      const media = allMedia().filter((item) => !isDecoration(item));
      if (media.length) onReport({ playing: media.some(isAudible), time: parts.mediaTime() });
    };
    for (const event of EVENTS) document.addEventListener(event, report, true);
    const timer = setInterval(report, REPORT_EVERY);
    report();
    return () => {
      clearInterval(timer);
      for (const event of EVENTS) document.removeEventListener(event, report, true);
    };
  };

  parts.mediaTime = () => mainMedia()?.currentTime ?? null;

  /** What was said in the last two minutes, if the player has captions loaded. */
  parts.recentCaptions = () => {
    const media = mainMedia();
    for (const track of media?.textTracks ?? []) {
      const recent = [...(track.cues ?? [])].filter(
        (cue) => cue.endTime > media.currentTime - 120 && cue.startTime <= media.currentTime + 2,
      );
      if (recent.length) {
        return recent
          .map((cue) => cue.text)
          .join(' ')
          .slice(-4000);
      }
    }
    return '';
  };
})();
