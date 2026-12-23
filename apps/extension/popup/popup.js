const statusPill = document.getElementById("statusPill");
const statusDescription = document.getElementById("statusDescription");
const toggleBtn = document.getElementById("toggleBtn");
const backendPill = document.getElementById("backendPill");
const showsSummary = document.getElementById("showsSummary");
const refreshBtn = document.getElementById("refreshBtn");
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
    ? "Monitoring Reddit & local demo feed."
    : "Protection is paused. Click below to resume.";

  toggleBtn.textContent = enabled ? "Pause Protection" : "Enable Protection";
  toggleBtn.setAttribute("aria-pressed", String(enabled));
  toggleBtn.classList.toggle("is-paused", !enabled);
}

function renderBackendStatus(online, protectedShows = []) {
  backendPill.classList.remove("backend-online", "backend-offline", "backend-unknown");

  if (online) {
    backendPill.textContent = "Online";
    backendPill.classList.add("backend-online");
  } else {
    backendPill.textContent = "Offline";
    backendPill.classList.add("backend-offline");
  }

  if (!online && protectedShows.length === 0) {
    showsSummary.textContent =
      "Cannot reach http://127.0.0.1:8000. Start FastAPI to enable AI checks.";
    return;
  }

  if (protectedShows.length === 0) {
    showsSummary.textContent = "Connected, but no protected shows are saved yet.";
    return;
  }

  const labels = protectedShows.map(
    (entry) => `${entry.show} (S${entry.season}E${entry.episode})`
  );
  showsSummary.textContent = online
    ? `Protecting: ${labels.join(", ")}`
    : `Offline (cached): ${labels.join(", ")}`;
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

async function loadBackendStatus(forceRefresh = false) {
  try {
    refreshBtn.disabled = true;
    const response = await chrome.runtime.sendMessage({
      type: "CHECK_BACKEND",
      forceRefresh
    });

    renderBackendStatus(
      Boolean(response?.backendOnline),
      Array.isArray(response?.protectedShows) ? response.protectedShows : []
    );
  } catch (error) {
    console.error("[SpoilerShield] Failed to check backend:", error);
    renderBackendStatus(false, []);
  } finally {
    refreshBtn.disabled = false;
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

refreshBtn.addEventListener("click", () => {
  loadBackendStatus(true);
});

document.addEventListener("DOMContentLoaded", async () => {
  await loadStatus();
  await loadBackendStatus(false);
});
