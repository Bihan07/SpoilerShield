const statusPill = document.getElementById("statusPill");
const toggleBtn = document.getElementById("toggleBtn");
const toggleText = document.getElementById("toggleText");
const togglePauseIcon = document.getElementById("togglePauseIcon");
const toggleResumeIcon = document.getElementById("toggleResumeIcon");
const backendPill = document.getElementById("backendPill");
const backendMessage = document.getElementById("backendMessage");
const showCount = document.getElementById("showCount");
const showsList = document.getElementById("showsList");
const refreshBtn = document.getElementById("refreshBtn");
const errorMessage = document.getElementById("errorMessage");
const pairingMessage = document.getElementById("pairingMessage");
const pairingCodeInput = document.getElementById("pairingCodeInput");
const pairingCodeLabel = document.getElementById("pairingCodeLabel");
const pairBtn = document.getElementById("pairBtn");
const disconnectBtn = document.getElementById("disconnectBtn");

const SHOW_POSTER_FILES = Object.freeze({
  "attack on titan": "attack-on-titan.jpg",
  "better call saul": "better-call-saul.jpg",
  "breaking bad": "breaking-bad.jpg",
  "brooklyn nine-nine": "brooklyn-nine-nine.jpg",
  dark: "dark.jpg",
  friends: "friends.jpg",
  "game of thrones": "game-of-thrones.jpg",
  "how i met your mother": "how-i-met-your-mother.jpg",
  legacies: "legacies.jpg",
  lost: "lost.jpg",
  "modern family": "modern-family.jpg",
  "money heist": "money-heist.jpg",
  narcos: "narcos.jpg",
  "peaky blinders": "peaky-blinders.jpg",
  severance: "severance.jpg",
  sherlock: "sherlock.jpg",
  "stranger things": "stranger-things.jpg",
  succession: "succession.jpg",
  "the last of us": "the-last-of-us.jpg",
  "the office": "the-office.jpg",
  "the originals": "the-originals.jpg",
  "the sopranos": "the-sopranos.jpg",
  "the vampire diaries": "the-vampire-diaries.jpg",
  "the wire": "the-wire.jpg",
});

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function renderPairingState(connected) {
  pairingCodeInput.hidden = connected;
  pairingCodeLabel.hidden = connected;
  pairBtn.hidden = connected;
  disconnectBtn.hidden = !connected;
  pairingMessage.textContent = connected
    ? "Connected to your SpoilerShield dashboard account. Protected shows sync from this account."
    : "Connect to Dashboard to sync your protected shows and viewing progress.";
}

function renderStatus(enabled) {
  const isEnabled = Boolean(enabled);
  statusPill.textContent = isEnabled ? "Active" : "Paused";
  statusPill.classList.toggle("status-on", isEnabled);
  statusPill.classList.toggle("status-off", !isEnabled);

  toggleText.textContent = isEnabled ? "Pause Protection" : "Resume Protection";
  toggleBtn.setAttribute("aria-pressed", String(isEnabled));
  toggleBtn.classList.toggle("is-paused", !isEnabled);
  togglePauseIcon.classList.toggle("is-visible", isEnabled);
  toggleResumeIcon.classList.toggle("is-visible", !isEnabled);
}

function getPosterUrl(showTitle) {
  const normalizedTitle = showTitle.trim().toLowerCase().replace(/\s+/g, " ");
  const filename = SHOW_POSTER_FILES[normalizedTitle];
  return filename ? chrome.runtime.getURL(`popup/posters/${filename}`) : null;
}

function createShowItem(show) {
  const article = document.createElement("article");
  article.className = "show-item";

  const posterFrame = document.createElement("div");
  posterFrame.className = "poster-frame";

  const posterImage = document.createElement("img");
  posterImage.className = "poster-image";
  posterImage.alt = `${show.show} poster`;
  posterImage.loading = "lazy";
  posterImage.decoding = "async";

  const posterFallback = document.createElement("span");
  posterFallback.className = "poster-fallback";
  posterFallback.textContent = "Artwork unavailable";
  const posterUrl = getPosterUrl(show.show);
  if (posterUrl) {
    posterImage.src = posterUrl;
    posterImage.addEventListener(
      "error",
      () => {
        posterImage.remove();
        posterFrame.append(posterFallback);
      },
      { once: true },
    );
    posterFrame.append(posterImage);
  } else {
    posterFrame.append(posterFallback);
  }

  const info = document.createElement("div");
  info.className = "show-info";

  const title = document.createElement("h3");
  title.className = "show-title";
  title.textContent = show.show;

  const progress = document.createElement("p");
  progress.className = "show-progress";
  progress.textContent = `Season ${show.season} · Episode ${show.episode}`;

  const badge = document.createElement("span");
  badge.className = "protected-badge";
  const check = document.createElement("span");
  check.className = "protected-check";
  check.setAttribute("aria-hidden", "true");
  check.textContent = "✓";
  badge.append(check, document.createTextNode("Protected"));

  info.append(title, progress, badge);
  article.append(posterFrame, info);
  return article;
}

function renderProtectedShows(protectedShows, online, authRequired = false) {
  const shows = Array.isArray(protectedShows)
    ? protectedShows.filter(
        (show) =>
          show &&
          typeof show.show === "string" &&
          show.show.trim() &&
          Number.isFinite(Number(show.season)) &&
          Number.isFinite(Number(show.episode)),
      )
    : [];

  showCount.textContent = `${shows.length} ${shows.length === 1 ? "show" : "shows"}`;
  showsList.replaceChildren();

  if (shows.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "shows-empty";
    emptyMessage.textContent = authRequired
      ? "Pair this extension with your dashboard to load protected shows."
      : online
        ? "No protected shows are saved yet."
        : "Protected shows are unavailable while the backend is offline.";
    showsList.append(emptyMessage);
    return;
  }

  showsList.append(...shows.map(createShowItem));
}

function renderBackendStatus(online, protectedShows = [], authRequired = false) {
  backendPill.classList.remove(
    "backend-online",
    "backend-offline",
    "backend-unknown",
  );

  if (authRequired) {
    backendPill.textContent = "Pairing required";
    backendPill.classList.add("backend-offline");
    backendMessage.textContent =
      "Pair this extension with your dashboard to sync settings and enable analysis.";
  } else if (online) {
    backendPill.textContent = "Online";
    backendPill.classList.add("backend-online");
    backendMessage.textContent = protectedShows.length
      ? "Settings synced."
      : "No protected shows saved yet.";
  } else {
    backendPill.textContent = "Offline";
    backendPill.classList.add("backend-offline");
    backendMessage.textContent = protectedShows.length
      ? "Showing cached settings."
      : "Start FastAPI to load protected shows.";
  }

  renderProtectedShows(protectedShows, online, authRequired);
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
    refreshBtn.classList.add("is-loading");
    const response = await chrome.runtime.sendMessage({
      type: "CHECK_BACKEND",
      forceRefresh,
    });

    const authRequired = response?.authRequired === true;
    if (authRequired) {
      renderPairingState(false);
    }
    const protectedShows =
      !authRequired && Array.isArray(response?.protectedShows)
        ? response.protectedShows
        : [];
    if (authRequired) {
      showError(
        response.error ||
          "Pair this extension with your dashboard to sync settings and enable analysis.",
      );
    } else {
      clearError();
    }
    renderBackendStatus(
      Boolean(response?.backendOnline),
      protectedShows,
      authRequired,
    );
  } catch (error) {
    console.error("[SpoilerShield] Failed to check backend:", error);
    renderBackendStatus(false, []);
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.classList.remove("is-loading");
  }
}

async function loadPairingStatus() {
  try {
    const response = await chrome.runtime.sendMessage({
      type: "GET_PAIRING_STATUS",
    });
    if (!response?.ok) {
      showError(response?.error || "Could not read extension connection status.");
      renderPairingState(false);
      return;
    }
    renderPairingState(response.connected === true);
  } catch (error) {
    console.error("[SpoilerShield] Failed to load pairing status:", error);
    renderPairingState(false);
    showError("Extension background worker is unavailable.");
  }
}

pairBtn.addEventListener("click", async () => {
  const pairingCode = pairingCodeInput.value.trim();
  if (!pairingCode) {
    showError("Enter the temporary pairing code shown on your dashboard.");
    pairingCodeInput.focus();
    return;
  }

  clearError();
  pairBtn.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({
      type: "PAIR_EXTENSION",
      pairingCode,
    });
    if (!response?.ok) {
      showError(response?.error || "Could not connect this extension.");
      return;
    }

    pairingCodeInput.value = "";
    renderPairingState(true);
    pairingMessage.textContent =
      "Connected to your SpoilerShield dashboard account. Protected shows sync from this account.";
    await loadBackendStatus(true);
  } catch (error) {
    console.error("[SpoilerShield] Extension pairing failed:", error);
    showError(error.message || "Could not connect this extension.");
  } finally {
    pairBtn.disabled = false;
  }
});

disconnectBtn.addEventListener("click", async () => {
  disconnectBtn.disabled = true;
  clearError();
  try {
    const response = await chrome.runtime.sendMessage({
      type: "DISCONNECT_EXTENSION",
    });
    if (!response?.ok) {
      showError(response?.error || "Could not disconnect this extension.");
      return;
    }
    renderPairingState(false);
    pairingMessage.textContent = response.revocationConfirmed
      ? "Disconnected and revoked. This credential can no longer access your account."
      : "Disconnected from this browser. Revoke this device from the dashboard if it is lost.";
    await loadBackendStatus(true);
  } catch (error) {
    console.error("[SpoilerShield] Extension disconnect failed:", error);
    showError(error.message || "Could not disconnect this extension.");
  } finally {
    disconnectBtn.disabled = false;
  }
});

toggleBtn.addEventListener("click", async () => {
  try {
    clearError();
    const currentlyEnabled = toggleBtn.getAttribute("aria-pressed") === "true";
    const nextEnabled = !currentlyEnabled;

    toggleBtn.disabled = true;
    const response = await chrome.runtime.sendMessage({
      type: "SET_STATUS",
      protectionEnabled: nextEnabled,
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
  await loadPairingStatus();
  await loadBackendStatus(false);
});
