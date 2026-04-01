// Service worker — relay messages between popup and content script
// Popup keeps itself open but can't receive tab messages directly in MV3.
// We use a simple broadcast: content -> background -> all extension views.

chrome.runtime.onMessage.addListener((msg, sender) => {
  // Forward progress/done/error from content script to the popup
  if (['progress', 'done', 'error'].includes(msg.action)) {
    // Send to all extension views (popup)
    chrome.runtime.sendMessage(msg).catch(() => {
      // Popup may be closed — silently ignore
    });
  }
});
