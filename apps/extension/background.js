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
const ALLOWED_ANALYSIS_SOURCES = new Set([
  "mock",
  "gemini",
  "cache",
  "fallback"
]);
const MAX_CONCURRENT_ANALYSES = 6;
const MAX_ANALYSIS_BATCH_SIZE = 5;
const BATCH_COLLECTION_WINDOW_MS = 500;
const MAX_RETRYABLE_RETRIES = 3;
const RETRY_BACKOFF_MS = [2000, 5000, 10000];
const PAIRING_REQUIRED_MESSAGE =
  "Pair this extension with your SpoilerShield dashboard to sync settings and enable analysis.";
const ANALYSIS_PAIRING_REQUIRED_MESSAGE =
  "Pair this extension with your SpoilerShield dashboard to enable analysis. Kept blurred for manual review.";
let settingsAuthRequired = false;
let settingsAuthFailureVersion = 0;
let protectedShowsStorageQueue = Promise.resolve();

function queueProtectedShowsStorageUpdate(update) {
  const updatePromise = protectedShowsStorageQueue.then(update, update);
  protectedShowsStorageQueue = updatePromise.catch(() => {});
  return updatePromise;
}

async function updateBadge(enabled) {
  try {
    await chrome.action.setBadgeText({ text: enabled ? "ON" : "OFF" });
    await chrome.action.setBadgeBackgroundColor({
      color: enabled ? "#FEFE2F" : "#414141"
    });
    await chrome.action.setBadgeTextColor({
      color: enabled ? "#000000" : "#FFFFFF"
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
let activeAnalyses = 0;
let batchCollectionTimer = null;
let analysisQueueReady = false;
let nextAnalysisJobId = 0;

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

async function clearProtectedShowsAfterUnauthorized() {
  settingsAuthFailureVersion += 1;
  settingsAuthRequired = true;
  try {
    await queueProtectedShowsStorageUpdate(async () => {
      try {
        await chrome.storage.local.remove([
          "cachedProtectedShows",
          "cachedSettingsAt"
        ]);
      } catch (error) {
        console.error(
          "[SpoilerShield] Could not remove cached settings after an unauthorized response:",
          error
        );
      }

      try {
        await chrome.storage.local.set({ protectedShowsAuthRequired: true });
      } catch (error) {
        console.error(
          "[SpoilerShield] Could not persist the pairing-required state:",
          error
        );
      }
    });
  } catch (error) {
    console.error(
      "[SpoilerShield] Could not update settings after an unauthorized response:",
      error
    );
  }

  noteProtectedShows([]);
}

function analysisDedupeKey(body, uniqueRequestId = "") {
  const text = body.text.replace(/\s+/g, " ").trim().toLowerCase();
  const show = (body.show || "").trim().toLowerCase();
  const contentType = body.contentType === "comment" ? "comment" : "post";
  const subreddit = (body.subreddit || "").trim().toLowerCase();
  const identity =
    body.origin === "reddit" ? body.redditItemId || uniqueRequestId : "";
  return JSON.stringify([
    body.origin,
    identity,
    text,
    show,
    contentType,
    subreddit
  ]);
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
  const origin = payload?.origin === "detection_lab" ? "detection_lab" : "reddit";
  const rawRedditItemId =
    typeof payload?.redditItemId === "string" ? payload.redditItemId.trim() : "";
  const redditItemId =
    origin === "reddit" && rawRedditItemId.length <= 120
      ? rawRedditItemId || null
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
      subreddit,
      origin,
      redditItemId
    }
  };
}

function normalizePriority(value) {
  if (Number.isInteger(value) && value >= 0 && value <= 5) {
    return value;
  }
  return 2;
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
  if (analysisQueue.length === 0) {
    if (batchCollectionTimer !== null) {
      clearTimeout(batchCollectionTimer);
      batchCollectionTimer = null;
    }
    analysisQueueReady = false;
    return;
  }

  if (analysisQueue.length >= MAX_ANALYSIS_BATCH_SIZE) {
    analysisQueueReady = true;
    if (batchCollectionTimer !== null) {
      clearTimeout(batchCollectionTimer);
      batchCollectionTimer = null;
    }
  } else if (!analysisQueueReady && batchCollectionTimer === null) {
    batchCollectionTimer = setTimeout(() => {
      batchCollectionTimer = null;
      analysisQueueReady = true;
      pumpAnalysisQueue();
    }, BATCH_COLLECTION_WINDOW_MS);
  }

  if (!analysisQueueReady || activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
    return;
  }

  const availableSlots = MAX_CONCURRENT_ANALYSES - activeAnalyses;
  const batchSize = Math.min(
    MAX_ANALYSIS_BATCH_SIZE,
    analysisQueue.length,
    availableSlots
  );
  const jobs = [];
  for (let i = 0; i < batchSize; i += 1) {
    jobs.push(dequeueNextJob());
  }

  if (analysisQueue.length === 0) {
    analysisQueueReady = false;
  }
  activeAnalyses += jobs.length;
  runAnalysisBatch(jobs).finally(() => {
    activeAnalyses -= jobs.length;
    pumpAnalysisQueue();
  });
}

function makeAnalysisJobId() {
  nextAnalysisJobId += 1;
  return `analysis-${Date.now().toString(36)}-${nextAnalysisJobId.toString(36)}`;
}

function resolveAnalysisJob(job, outcome) {
  if (
    job.generation === progressGeneration &&
    outcome?.ok === true &&
    outcome?.result?.source !== "fallback"
  ) {
    dedupeResults.set(job.key, outcome);
  }
  job.resolve(outcome);

  if (dedupeInFlight.get(job.key)?.promise === job.promise) {
    dedupeInFlight.delete(job.key);
  }
}

async function runAnalysisBatch(jobs) {
  try {
    const batchOutcome = await analyzeBatchWithBackend(jobs);
    if (batchOutcome.fallbackToSingle) {
      await Promise.all(jobs.map((job) => runAnalysisJob(job)));
      return;
    }

    await Promise.all(
      jobs.map((job) =>
        runAnalysisJob(
          job,
          batchOutcome.outcomes.get(job.id) || {
            ok: false,
            result: makeFailClosedResult(
              job.body.show,
              "Backend returned no result. Kept blurred for manual review."
            )
          }
        )
      )
    );
  } catch (error) {
    console.error("[SpoilerShield] Analysis batch failed:", error);
    await Promise.all(
      jobs.map((job) =>
        runAnalysisJob(job, {
          ok: false,
          result: makeFailClosedResult(
            job.body.show,
            "Backend unavailable or returned an error. Kept blurred for manual review."
          )
        })
      )
    );
  }
}

async function runAnalysisJob(job, initialOutcome = null) {
  let outcome = initialOutcome;
  try {
    let attempt = 0;
    while (!outcome || outcome?.result?.retryable === true) {
      if (outcome) {
        if (attempt >= MAX_RETRYABLE_RETRIES) {
          break;
        }
        console.warn(
          `[SpoilerShield] Gemini rate limit. Retry ${attempt + 1}/${MAX_RETRYABLE_RETRIES} after ${RETRY_BACKOFF_MS[attempt]}ms.`
        );
        await delay(RETRY_BACKOFF_MS[attempt]);
        attempt += 1;
      }
      outcome = await analyzeWithBackend(job.body);
    }

    resolveAnalysisJob(job, outcome);
  } catch (error) {
    console.error("[SpoilerShield] Analysis queue job failed:", error);
    resolveAnalysisJob(job, {
      ok: false,
      result: makeFailClosedResult(
        job.body?.show,
        "Backend unavailable or returned an error. Kept blurred for manual review."
      )
    });
  }
}

function scheduleAnalysis(payload, rawPriority = 2) {
  const prepared = prepareAnalyzeBody(payload);
  if (!prepared.ok) {
    return Promise.resolve(prepared);
  }

  const priority = normalizePriority(rawPriority);
  const uniqueRequestId =
    prepared.body.origin === "reddit" && !prepared.body.redditItemId
      ? makeAnalysisJobId()
      : "";
  const key = analysisDedupeKey(prepared.body, uniqueRequestId);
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
    id: makeAnalysisJobId(),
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
  const requestAuthFailureVersion = settingsAuthFailureVersion;
  const stored = await chrome.storage.local.get([
    "cachedProtectedShows",
    "cachedSettingsAt",
    "protectedShowsAuthRequired"
  ]);
  const authRequired =
    settingsAuthRequired || stored.protectedShowsAuthRequired === true;
  settingsAuthRequired = authRequired;
  const cachedShows = !authRequired && Array.isArray(stored.cachedProtectedShows)
    ? stored.cachedProtectedShows
    : [];
  const cachedAt =
    !authRequired && typeof stored.cachedSettingsAt === "number"
      ? stored.cachedSettingsAt
      : 0;
  const cacheIsFresh = Date.now() - cachedAt < SETTINGS_CACHE_TTL_MS;

  if (authRequired && !forceRefresh) {
    return {
      ok: false,
      authRequired: true,
      protectedShows: [],
      backendOnline: false,
      fromCache: false,
      error: PAIRING_REQUIRED_MESSAGE
    };
  }

  if (!forceRefresh && !authRequired && cacheIsFresh && cachedAt > 0) {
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

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized();
      return {
        ok: false,
        authRequired: true,
        protectedShows: [],
        backendOnline: false,
        fromCache: false,
        error: PAIRING_REQUIRED_MESSAGE
      };
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const json = await response.json();
    const protectedShows = normalizeProtectedShows(json);
    if (protectedShows === null) {
      throw new Error("Invalid settings payload");
    }

    if (requestAuthFailureVersion !== settingsAuthFailureVersion) {
      return {
        ok: false,
        authRequired: true,
        protectedShows: [],
        backendOnline: false,
        fromCache: false,
        error: PAIRING_REQUIRED_MESSAGE
      };
    }

    const settingsSaved = await queueProtectedShowsStorageUpdate(async () => {
      if (requestAuthFailureVersion !== settingsAuthFailureVersion) {
        return false;
      }

      await chrome.storage.local.set({
        cachedProtectedShows: protectedShows,
        cachedSettingsAt: Date.now(),
        protectedShowsAuthRequired: false
      });

      if (requestAuthFailureVersion !== settingsAuthFailureVersion) {
        return false;
      }

      settingsAuthRequired = false;
      return true;
    });
    if (!settingsSaved) {
      return {
        ok: false,
        authRequired: true,
        protectedShows: [],
        backendOnline: false,
        fromCache: false,
        error: PAIRING_REQUIRED_MESSAGE
      };
    }

    noteProtectedShows(protectedShows);

    return {
      ok: true,
      protectedShows,
      backendOnline: true,
      fromCache: false
    };
  } catch (error) {
    console.warn("[SpoilerShield] Could not fetch /settings:", error?.message || error);
    const authFailureOccurred =
      requestAuthFailureVersion !== settingsAuthFailureVersion;
    const pairingRequired = authRequired || authFailureOccurred;
    const availableShows = pairingRequired ? [] : cachedShows;
    return {
      ok: availableShows.length > 0,
      protectedShows: availableShows,
      backendOnline: false,
      fromCache: availableShows.length > 0,
      authRequired: pairingRequired,
      error: pairingRequired
        ? PAIRING_REQUIRED_MESSAGE
        : "Backend is unreachable on http://127.0.0.1:8000"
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

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized();
      return {
        ok: false,
        authRequired: true,
        result: makeFailClosedResult(show, ANALYSIS_PAIRING_REQUIRED_MESSAGE)
      };
    }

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

function validateBatchAnalyzeResult(data, fallbackShow) {
  if (
    !data ||
    typeof data !== "object" ||
    typeof data.show !== "string" ||
    !data.show.trim() ||
    typeof data.reason !== "string" ||
    !data.reason.trim() ||
    typeof data.confidence !== "number" ||
    !Number.isFinite(data.confidence) ||
    data.confidence < 0 ||
    data.confidence > 1 ||
    !ALLOWED_ANALYSIS_SOURCES.has(data.source) ||
    typeof data.retryable !== "boolean"
  ) {
    return null;
  }

  const validated = validateAnalyzeResult(data, fallbackShow);
  if (!validated) {
    return null;
  }
  if (
    (validated.source === "fallback" &&
      validated.classification !== "POTENTIAL_SPOILER") ||
    (validated.retryable &&
      (validated.source !== "fallback" ||
        validated.classification !== "POTENTIAL_SPOILER"))
  ) {
    return null;
  }
  return validated;
}

function validateBatchAnalyzeResponse(data, jobs) {
  const outcomes = new Map();
  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  const failJob = (job, reason) => ({
    ok: false,
    result: makeFailClosedResult(job.body.show, reason)
  });

  if (!data || typeof data !== "object" || !Array.isArray(data.results)) {
    for (const job of jobs) {
      outcomes.set(
        job.id,
        failJob(job, "Backend returned an invalid batch. Kept blurred for manual review.")
      );
    }
    return outcomes;
  }

  const resultCounts = new Map();
  const resultsById = new Map();
  for (const result of data.results) {
    if (!result || typeof result !== "object" || typeof result.id !== "string") {
      continue;
    }
    if (!jobsById.has(result.id)) {
      console.warn("[SpoilerShield] Batch response included an unknown item ID.");
      continue;
    }
    resultCounts.set(result.id, (resultCounts.get(result.id) || 0) + 1);
    if (resultCounts.get(result.id) === 1) {
      resultsById.set(result.id, result);
    }
  }

  for (const job of jobs) {
    const count = resultCounts.get(job.id) || 0;
    if (count === 0) {
      outcomes.set(
        job.id,
        failJob(job, "Backend omitted this batch item. Kept blurred for manual review.")
      );
      continue;
    }
    if (count > 1) {
      outcomes.set(
        job.id,
        failJob(job, "Backend returned duplicate results for this item. Kept blurred for manual review.")
      );
      continue;
    }

    const result = validateBatchAnalyzeResult(
      resultsById.get(job.id),
      job.body.show
    );
    outcomes.set(
      job.id,
      result
        ? { ok: true, result }
        : failJob(
            job,
            "Backend returned an invalid result. Kept blurred for manual review."
          )
    );
  }

  return outcomes;
}

async function analyzeBatchWithBackend(jobs) {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/analyze/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: jobs.map((job) => ({
          id: job.id,
          ...job.body
        }))
      })
    });

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized();
      const outcomes = new Map();
      for (const job of jobs) {
        outcomes.set(job.id, {
          ok: false,
          authRequired: true,
          result: makeFailClosedResult(
            job.body.show,
            ANALYSIS_PAIRING_REQUIRED_MESSAGE
          )
        });
      }
      return { fallbackToSingle: false, outcomes };
    }

    if (!response.ok) {
      console.warn(
        "[SpoilerShield] /analyze/batch failed:",
        `HTTP ${response.status}; falling back to /analyze.`
      );
      return { fallbackToSingle: true };
    }

    const json = await response.json();
    return {
      fallbackToSingle: false,
      outcomes: validateBatchAnalyzeResponse(json, jobs)
    };
  } catch (error) {
    const isAbort = error?.name === "AbortError";
    console.warn(
      "[SpoilerShield] /analyze/batch failed:",
      isAbort ? "Request timed out" : error?.message || error
    );
    if (!isAbort) {
      return { fallbackToSingle: true };
    }

    const outcomes = new Map();
    for (const job of jobs) {
      outcomes.set(job.id, {
        ok: false,
        result: makeFailClosedResult(
          job.body.show,
          "Backend check timed out. Kept blurred for manual review."
        )
      });
    }
    return { fallbackToSingle: false, outcomes };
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
      const stored = await chrome.storage.local.get("protectedShowsAuthRequired");
      const authRequired =
        settingsAuthRequired || stored.protectedShowsAuthRequired === true;
      settingsAuthRequired = authRequired;
      return {
        ok: false,
        backendOnline: false,
        authRequired,
        error: authRequired ? PAIRING_REQUIRED_MESSAGE : undefined,
        protectedShows: []
      };
    }

    const settingsResult = await getProtectedShows(forceRefresh);
    if (settingsResult.authRequired) {
      return {
        ok: false,
        backendOnline: true,
        authRequired: true,
        error: settingsResult.error,
        protectedShows: settingsResult.protectedShows || []
      };
    }
    return {
      ok: true,
      backendOnline: settingsResult.backendOnline,
      protectedShows: settingsResult.protectedShows || []
    };
  } catch (error) {
    console.warn("[SpoilerShield] Health check failed:", error?.message || error);
    const stored = await chrome.storage.local.get([
      "cachedProtectedShows",
      "protectedShowsAuthRequired"
    ]);
    const authRequired =
      settingsAuthRequired || stored.protectedShowsAuthRequired === true;
    settingsAuthRequired = authRequired;
    return {
      ok: false,
      backendOnline: false,
      authRequired,
      error: authRequired ? PAIRING_REQUIRED_MESSAGE : undefined,
      protectedShows: !authRequired && Array.isArray(stored.cachedProtectedShows)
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

    await chrome.storage.local.remove("demoModeEnabled");
    await chrome.storage.local.set({ protectionEnabled: enabled });
    await updateBadge(enabled);
    console.log("[SpoilerShield] Extension installed and initialized.");
  } catch (error) {
    console.error("[SpoilerShield] Error during onInstalled:", error);
  }
});

chrome.runtime.onStartup.addListener(async () => {
  try {
    await chrome.storage.local.remove("demoModeEnabled");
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
