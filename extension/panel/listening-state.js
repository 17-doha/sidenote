/** Decides whether the microphone should be open, and says why in words. */
export function listeningState({ away, onLessonTab, micOn, micBlocked, videoPlaying, talkOver }) {
  const off = (label) => ({ listening: false, label });
  if (away) return off('Paused. This tab left the lesson site');
  if (!onLessonTab) return off("Paused. You're not on the lesson tab");
  if (!micOn) return off('Mic off. Highlights still count');
  if (micBlocked) return off("Highlights only. The mic isn't allowed yet");
  if (videoPlaying && !talkOver) return off('Video playing, mic off');
  return { listening: true, label: videoPlaying ? 'Listening over the video' : 'Listening' };
}
