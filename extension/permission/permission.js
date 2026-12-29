const msg = document.getElementById('msg'),
  again = document.getElementById('again');
async function askMic() {
  try {
    (await navigator.mediaDevices.getUserMedia({ audio: true }))
      .getTracks()
      .forEach((t) => t.stop());
    await chrome.runtime.sendMessage({ to: 'panel', kind: 'mic-allowed' }).catch(() => {});
    window.close();
  } catch (e) {
    msg.textContent =
      e.name === 'NotFoundError'
        ? 'No microphone was found. Connect one and try again.'
        : 'The microphone is blocked. On a Mac, check System Settings, Privacy & Security, Microphone, and turn on Google Chrome. Then try again. You can still use highlights without it.';
    again.hidden = false;
  }
}
again.onclick = askMic;
askMic();
