const DEFAULT_ENABLED = true;
const API_BASE_URL = "http://127.0.0.1:8000";
const FETCH_TIMEOUT_MS = 20000;
const HEALTH_TIMEOUT_MS = 3000;
const SETTINGS_CACHE_TTL_MS = 30000;
const MAX_TEXT_LENGTH = 4000;
const ALLOWED_CLASSIFICATIONS = new Set([
  "SAFE",
  "POTENTIAL_SPOILER",
  "MAJOR_SPOILER"
]);
const MAX_ANALYSIS_STARTS_PER_WINDOW = 10;
const ANALYSIS_START_WINDOW_MS = 60000;
const MAX_CONCURRENT_ANALYSES = 2;
const MAX_RETRYABLE_RETRIES = 2;
const RETRY_BACKOFF_MS = [10000, 20000];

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

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeProtectedShows(data) {
  if (!data || !Array.isArray(data.protectedShows)) {
    return null;
  }

  const normalized = [];
  for (const item of data.protectedShows) {
    if (!item || typeof item.show !== "string" || !item.show.trim()) {
      continue;
    }
    const season = Number(item.season);
    const episode = Number(item.episode);
    if (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 0) {
      continue;
    }
    normalized.push({
      show: item.show.trim(),
      season,
      episode
    });
  }
  return normalized;
}

function makeFailClosedResult(show, reason) {
  return {
    show: show || "Protected show",
    classification: "POTENTIAL_SPOILER",
    reason,
    confidence: 0,
    source: "fallback",
    retryable: false
  };
}

function validateAnalyzeResult(data, fallbackShow) {
  if (!data || typeof data !== "object") {
    return null;
  }
  if (!ALLOWED_CLASSIFICATIONS.has(data.classification)) {
    return null;
  }
  const show =
    typeof data.show === "string" && data.show.trim()
      ? data.show.trim()
      : fallbackShow || "Protected show";
  const reason =
    typeof data.reason === "string" && data.reason.trim()
      ? data.reason.trim()
      : "Kept blurred for manual review.";
  const confidence =
    typeof data.confidence === "number" &&
    Number.isFinite(data.confidence) &&
    data.confidence >= 0 &&
    data.confidence <= 1
      ? data.confidence
      : 0;
  const source =
    typeof data.source === "string" && data.source.trim()
      ? data.source.trim()
      : "gemini";

  return {
    show,
    classification: data.classification,
    reason,
    confidence,
    source,
    retryable: data.retryable === true
  };
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function fingerprintShows(shows) {
  const rows = (Array.isArray(shows) ? shows : [])
    .map((item) => ({
      show: typeof item?.show === "string" ? item.show.trim().toLowerCase() : "",
      season: Number(item?.season),
      episode: Number(item?.episode)
    }))
    .filter((item) => item.show)
    .sort(
      (a, b) =>
        a.show.localeCompare(b.show) || a.season - b.season || a.episode - b.episode
    );
  return JSON.stringify(rows);
}

let progressFingerprint = null;
let progressGeneration = 0;
const analysisQueue = [];
const dedupeInFlight = new Map();
const dedupeResults = new Map();
const analysisStartTimestamps = [];
let activeAnalyses = 0;

function noteProtectedShows(shows, initial = false) {
  const next = fingerprintShows(shows);
  if (progressFingerprint === null) {
    progressFingerprint = next;
    return;
  }
  if (initial || next === progressFingerprint) {
    return;
  }
  progressFingerprint = next;
  progressGeneration += 1;
  dedupeResults.clear();
  dedupeInFlight.clear();
  console.log("[SpoilerShield] Viewing progress changed. Cleared analysis dedupe cache.");
}

function analysisDedupeKey(body) {
  const text = body.text.replace(/\s+/g, " ").trim().toLowerCase();
  const show = (body.show || "").trim().toLowerCase();
  const contentType = body.contentType === "comment" ? "comment" : "post";
  const subreddit = (body.subreddit || "").trim().toLowerCase();
  return JSON.stringify([text, show, contentType, subreddit]);
}

function prepareAnalyzeBody(payload) {
  const rawText = typeof payload?.text === "string" ? payload.text.trim() : "";
  const show =
    typeof payload?.show === "string" && payload.show.trim()
      ? payload.show.trim()
      : null;
  const contentType = payload?.contentType === "comment" ? "comment" : "post";
  const subreddit =
    typeof payload?.subreddit === "string" && payload.subreddit.trim()
      ? payload.subreddit.trim().slice(0, 100)
      : null;

  if (!rawText) {
    return {
      ok: false,
      result: makeFailClosedResult(show, "No text available to check. Kept blurred for review.")
    };
  }

  return {
    ok: true,
    body: {
      text: rawText.slice(0, MAX_TEXT_LENGTH),
      show,
      contentType,
      subreddit
    }
  };
}

function normalizePriority(value) {
  if (value === 0 || value === 1 || value === 2) {
    return value;
  }
  return 2;
}

async function waitForAnalysisStartSlot() {
  while (true) {
    const now = Date.now();
    while (
      analysisStartTimestamps.length > 0 &&
      now - analysisStartTimestamps[0] >= ANALYSIS_START_WINDOW_MS
    ) {
      analysisStartTimestamps.shift();
    }
    if (analysisStartTimestamps.length < MAX_ANALYSIS_STARTS_PER_WINDOW) {
      analysisStartTimestamps.push(now);
      return;
    }
    const oldest = analysisStartTimestamps[0];
    const waitMs = Math.max(ANALYSIS_START_WINDOW_MS - (now - oldest) + 25, 25);
    await delay(waitMs);
  }
}

function dequeueNextJob() {
  let bestIndex = 0;
  for (let i = 1; i < analysisQueue.length; i += 1) {
    if (analysisQueue[i].priority < analysisQueue[bestIndex].priority) {
      bestIndex = i;
      if (analysisQueue[bestIndex].priority === 0) {
        break;
      }
    }
  }
  return analysisQueue.splice(bestIndex, 1)[0];
}

function pumpAnalysisQueue() {
  while (activeAnalyses < MAX_CONCURRENT_ANALYSES && analysisQueue.length > 0) {
    const job = dequeueNextJob();
    activeAnalyses += 1;
    runAnalysisJob(job).finally(() => {
      activeAnalyses -= 1;
      pumpAnalysisQueue();
    });
  }
}

async function runAnalysisJob(job) {
  let outcome;
  try {
    let attempt = 0;
    while (true) {
      await waitForAnalysisStartSlot();
      outcome = await analyzeWithBackend(job.body);
      const retryable = outcome?.result?.retryable === true;
      if (!retryable || attempt >= MAX_RETRYABLE_RETRIES) {
        break;
      }
      attempt += 1;
      console.warn(
        `[SpoilerShield] Gemini rate limit. Retry ${attempt}/${MAX_RETRYABLE_RETRIES} after ${RETRY_BACKOFF_MS[attempt - 1]}ms.`
      );
      await delay(RETRY_BACKOFF_MS[attempt - 1]);
    }

    if (job.generation === progressGeneration && outcome?.result?.retryable !== true) {
      dedupeResults.set(job.key, outcome);
    }
    job.resolve(outcome);
  } catch (error) {
    console.error("[SpoilerShield] Analysis queue job failed:", error);
    job.resolve({
      ok: false,
      result: makeFailClosedResult(
        job.body?.show,
        "Backend unavailable or returned an error. Kept blurred for manual review."
      )
    });
  } finally {
    if (dedupeInFlight.get(job.key)?.promise === job.promise) {
      dedupeInFlight.delete(job.key);
    }
  }
}

function scheduleAnalysis(payload, rawPriority = 2) {
  const prepared = prepareAnalyzeBody(payload);
  if (!prepared.ok) {
    return Promise.resolve(prepared);
  }

  const priority = normalizePriority(rawPriority);
  const key = analysisDedupeKey(prepared.body);
  const cached = dedupeResults.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existing = dedupeInFlight.get(key);
  if (existing) {
    if (priority < existing.job.priority) {
      existing.job.priority = priority;
    }
    return existing.promise;
  }

  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  const job = {
    key,
    body: prepared.body,
    priority,
    generation: progressGeneration,
    promise,
    resolve
  };
  dedupeInFlight.set(key, { promise, job });
  analysisQueue.push(job);
  pumpAnalysisQueue();
  return promise;
}

async function getProtectedShows(forceRefresh = false) {
  const stored = await chrome.storage.local.get([
    "cachedProtectedShows",
    "cachedSettingsAt"
  ]);
  const cachedShows = Array.isArray(stored.cachedProtectedShows)
    ? stored.cachedProtectedShows
    : [];
  const cachedAt = typeof stored.cachedSettingsAt === "number" ? stored.cachedSettingsAt : 0;
  const cacheIsFresh = Date.now() - cachedAt < SETTINGS_CACHE_TTL_MS;

  if (!forceRefresh && cacheIsFresh && cachedAt > 0) {
    return {
      ok: true,
      protectedShows: cachedShows,
      backendOnline: true,
      fromCache: true
    };
  }

  try {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/settings`,
      { method: "GET" },
      HEALTH_TIMEOUT_MS
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const json = await response.json();
    const protectedShows = normalizeProtectedShows(json);
    if (protectedShows === null) {
      throw new Error("Invalid settings payload");
    }

    await chrome.storage.local.set({
      cachedProtectedShows: protectedShows,
      cachedSettingsAt: Date.now()
    });

    return {
      ok: true,
      protectedShows,
      backendOnline: true,
      fromCache: false
    };
  } catch (error) {
    console.warn("[SpoilerShield] Could not fetch /settings:", error?.message || error);
    return {
      ok: cachedShows.length > 0,
      protectedShows: cachedShows,
      backendOnline: false,
      fromCache: cachedShows.length > 0,
      error: "Backend is unreachable on http://127.0.0.1:8000"
    };
  }
}

async function analyzeWithBackend(body) {
  const show = body.show;
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const json = await response.json();
    const validated = validateAnalyzeResult(json, show);
    if (!validated) {
      throw new Error("Invalid analysis response schema");
    }

    return { ok: true, result: validated };
  } catch (error) {
    const isAbort = error?.name === "AbortError";
    console.warn(
      "[SpoilerShield] /analyze failed:",
      isAbort ? "Request timed out" : error?.message || error
    );

    return {
      ok: false,
      result: makeFailClosedResult(
        show,
        isAbort
          ? "Backend check timed out. Kept blurred for manual review."
          : "Backend unavailable or returned an error. Kept blurred for manual review."
      )
    };
  }
}

async function checkBackendStatus(forceRefresh = false) {
  try {
    const healthRes = await fetchWithTimeout(
      `${API_BASE_URL}/health`,
      { method: "GET" },
      HEALTH_TIMEOUT_MS
    );
    if (!healthRes.ok) {
      return { ok: false, backendOnline: false, protectedShows: [] };
    }

    const settingsResult = await getProtectedShows(forceRefresh);
    return {
      ok: true,
      backendOnline: settingsResult.backendOnline,
      protectedShows: settingsResult.protectedShows || []
    };
  } catch (error) {
    console.warn("[SpoilerShield] Health check failed:", error?.message || error);
    const stored = await chrome.storage.local.get("cachedProtectedShows");
    return {
      ok: false,
      backendOnline: false,
      protectedShows: Array.isArray(stored.cachedProtectedShows)
        ? stored.cachedProtectedShows
        : []
    };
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

      if (message?.type === "GET_SETTINGS") {
        const result = await getProtectedShows(Boolean(message.forceRefresh));
        sendResponse(result);
        return;
      }

      if (message?.type === "ANALYZE_TEXT") {
        const result = await scheduleAnalysis(message.payload, message.priority);
        sendResponse(result);
        return;
      }

      if (message?.type === "CHECK_BACKEND") {
        const result = await checkBackendStatus(Boolean(message.forceRefresh));
        sendResponse(result);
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

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes.cachedProtectedShows) {
    return;
  }
  noteProtectedShows(changes.cachedProtectedShows.newValue);
});

chrome.storage.local.get("cachedProtectedShows").then((stored) => {
  noteProtectedShows(stored.cachedProtectedShows, true);
}).catch((error) => {
  console.warn("[SpoilerShield] Could not read cached shows for dedupe:", error);
});
