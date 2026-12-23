const DEFAULT_ENABLED = true;

async function updateBadge(enabled) {
  try {
    await chrome.action.setBadgeText({ text: enabled ? "ON" : "OFF" });
    await chrome.action.setBadgeBackgroundColor({
      color: enabled ? "#16a34a" : "#64748b"
    });
  } catch (error) {
    console.error("[SpoilerShield] Failed to update badge:", error);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const stored = await chrome.storage.local.get("protectionEnabled");
    const enabled =
      typeof stored.protectionEnabled === "boolean"
        ? stored.protectionEnabled
        : DEFAULT_ENABLED;

    await chrome.storage.local.set({ protectionEnabled: enabled });
    await updateBadge(enabled);
    console.log("[SpoilerShield] Extension installed and initialized.");
  } catch (error) {
    console.error("[SpoilerShield] Error during onInstalled:", error);
  }
});

chrome.runtime.onStartup.addListener(async () => {
  try {
    const { protectionEnabled = DEFAULT_ENABLED } =
      await chrome.storage.local.get("protectionEnabled");
    await updateBadge(protectionEnabled);
  } catch (error) {
    console.error("[SpoilerShield] Error during onStartup:", error);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === "GET_STATUS") {
        const { protectionEnabled = DEFAULT_ENABLED } =
          await chrome.storage.local.get("protectionEnabled");
        sendResponse({ ok: true, protectionEnabled });
        return;
      }

      if (message?.type === "SET_STATUS") {
        const enabled = Boolean(message.protectionEnabled);
        await chrome.storage.local.set({ protectionEnabled: enabled });
        await updateBadge(enabled);
        sendResponse({ ok: true, protectionEnabled: enabled });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (error) {
      console.error("[SpoilerShield] Message handler error:", error);
      sendResponse({ ok: false, error: error.message });
    }
  })();

  return true;
});
