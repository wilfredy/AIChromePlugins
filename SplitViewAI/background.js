chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "search-grok",
    title: "Search Grok for '%s'",
    contexts: ["selection"]
  });
  
  chrome.contextMenus.create({
    id: "search-google",
    title: "Search Google / Google AI for '%s'",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!info.selectionText) return;
  
  let query = encodeURIComponent(info.selectionText);
  let url = "";
  
  if (info.menuItemId === "search-grok") {
    url = `https://grok.com/?q=${query}`;
  } else if (info.menuItemId === "search-google") {
    url = `https://www.google.com/search?q=${query}`;
  }

  if (url) {
    // Check if we already have an open AI search popup window
    const storage = await chrome.storage.session.get(['popupWindowId', 'popupTabId']);
    const popupWindowId = storage.popupWindowId;
    const popupTabId = storage.popupTabId;

    let windowExists = false;
    if (popupWindowId) {
      try {
        const win = await chrome.windows.get(popupWindowId);
        windowExists = !!win;
      } catch (e) {
        // The window was closed by the user
        windowExists = false;
      }
    }

    if (windowExists && popupTabId) {
      // Reuse the existing window: update the tab's URL and bring window to front
      chrome.tabs.update(popupTabId, { url: url, active: true }).catch(() => {});
      chrome.windows.update(popupWindowId, { focused: true }).catch(() => {});
    } else {
      // No existing window: get the current window to calculate split view dimensions
      chrome.windows.getCurrent((currentWindow) => {
        let screenWidth = currentWindow.width;
        let screenHeight = currentWindow.height;
        let leftOffset = currentWindow.left;
        let topOffset = currentWindow.top;
        
        // Calculate the half width
        const halfWidth = Math.floor(screenWidth / 2);

        // 1. Shrink the current window to the left half
        chrome.windows.update(currentWindow.id, {
          state: "normal", // ensure it's not maxed so it can be resized
          width: halfWidth,
          height: screenHeight,
          left: leftOffset,
          top: topOffset
        }, () => {
          // 2. Open the AI search in a new popup window on the right half
          chrome.windows.create({
            url: url,
            type: "popup",
            width: halfWidth,
            height: screenHeight,
            left: leftOffset + halfWidth,
            top: topOffset
          }, (newWindow) => {
            // Save the newly created window and tab ID to session storage so we can reuse them next time
            if (newWindow && newWindow.tabs && newWindow.tabs.length > 0) {
              chrome.storage.session.set({
                popupWindowId: newWindow.id,
                popupTabId: newWindow.tabs[0].id
              });
            }
          });
        });
      });
    }
  }
});
