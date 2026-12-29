chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
// Keep the API key and notes out of reach of web pages' content scripts.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.commands.onCommand.addListener((command) => {
  if (command === 'talk-over')
    chrome.runtime.sendMessage({ to: 'panel', kind: 'talk-over' }).catch(() => {});
});
