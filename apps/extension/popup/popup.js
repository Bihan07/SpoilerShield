const statusPill = document.getElementById("statusPill");
const statusDescription = document.getElementById("statusDescription");
const toggleBtn = document.getElementById("toggleBtn");
const errorMessage = document.getElementById("errorMessage");

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function renderStatus(enabled) {
  statusPill.textContent = enabled ? "Active" : "Paused";
  statusPill.classList.toggle("status-on", enabled);
  statusPill.classList.toggle("status-off", !enabled);

  statusDescription.textContent = enabled
    ? "Ready to monitor Reddit posts and comments."
    : "Protection is paused. Click below to resume.";

  toggleBtn.textContent = enabled ? "Pause Protection" : "Enable Protection";
  toggleBtn.setAttribute("aria-pressed", String(enabled));
  toggleBtn.classList.toggle("is-paused", !enabled);
}

async function loadStatus() {
  try {
    clearError();
    const response = await chrome.runtime.sendMessage({ type: "GET_STATUS" });

    if (!response?.ok) {
      showError("Could not read extension status.");
      return;
    }

    renderStatus(response.protectionEnabled);
  } catch (error) {
    console.error("[SpoilerShield] Failed to load status:", error);
    showError("Extension background worker is unavailable.");
  }
}

toggleBtn.addEventListener("click", async () => {
  try {
    clearError();
    const currentlyEnabled = toggleBtn.getAttribute("aria-pressed") === "true";
    const nextEnabled = !currentlyEnabled;

    toggleBtn.disabled = true;
    const response = await chrome.runtime.sendMessage({
      type: "SET_STATUS",
      protectionEnabled: nextEnabled
    });

    if (!response?.ok) {
      showError("Failed to update protection status.");
      return;
    }

    renderStatus(response.protectionEnabled);
  } catch (error) {
    console.error("[SpoilerShield] Failed to toggle status:", error);
    showError("Could not save protection setting.");
  } finally {
    toggleBtn.disabled = false;
  }
});

document.addEventListener("DOMContentLoaded", loadStatus);
