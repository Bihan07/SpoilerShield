const DEFAULT_ENABLED = true;
const API_BASE_URL = "https://spoilershield-backend.onrender.com";
const FETCH_TIMEOUT_MS = 20000;
const HEALTH_TIMEOUT_MS = 60000;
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
const EXTENSION_CREDENTIAL_KEY = "extensionCredential";
const EXTENSION_CREDENTIAL_PATTERN = /^ssx_[a-f0-9]{32}_[A-Za-z0-9_-]{43}$/;
const TRUSTED_STORAGE_READY = Promise.resolve()
  .then(() =>
    chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })
  )
  .then(() => true)
  .catch((error) => {
    console.error(
      "[SpoilerShield] Secure extension storage could not be initialized:",
      error?.message || error
    );
    return false;
  });
let settingsAuthRequired = false;
let settingsAuthFailureVersion = 0;
let protectedShowsStorageQueue = Promise.resolve();
let activeExtensionCredential = null;
let extensionCredentialLoaded = false;

async function readExtensionAuthState(extraKeys = []) {
  if (!(await TRUSTED_STORAGE_READY)) {
    throw new Error("Secure extension storage is unavailable.");
  }

  const stored = await chrome.storage.local.get([
    EXTENSION_CREDENTIAL_KEY,
    "protectedShowsAuthRequired",
    ...extraKeys
  ]);
  const credential =
    typeof stored[EXTENSION_CREDENTIAL_KEY] === "string"
      ? stored[EXTENSION_CREDENTIAL_KEY]
      : null;
  if (!extensionCredentialLoaded || activeExtensionCredential !== credential) {
    if (extensionCredentialLoaded) {
      settingsAuthFailureVersion += 1;
    }
    activeExtensionCredential = credential;
    extensionCredentialLoaded = true;
  }

  return {
    credential,
    authRequired:
      settingsAuthRequired || stored.protectedShowsAuthRequired === true,
    stored
  };
}

function getCredentialDeviceId(credential) {
  const match =
    typeof credential === "string"
      ? EXTENSION_CREDENTIAL_PATTERN.exec(credential)
      : null;
  return match ? match[0].slice(4, 36) : null;
}

async function notifyContentScripts(message) {
  try {
    const tabs = await chrome.tabs.query({
      url: [
        "https://www.reddit.com/*",
        "https://old.reddit.com/*",
        "https://new.reddit.com/*",
        "http://127.0.0.1:5500/*",
        "http://localhost:5500/*"
      ]
    });
    await Promise.allSettled(
      tabs
        .filter((tab) => Number.isInteger(tab.id))
        .map((tab) => chrome.tabs.sendMessage(tab.id, message))
    );
  } catch (error) {
    console.warn(
      "[SpoilerShield] Could not notify open Reddit tabs:",
      error?.message || error
    );
  }
}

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

async function clearProtectedShowsAfterUnauthorized(requestCredential) {
  const expectedCredential = requestCredential || null;
  if (
    extensionCredentialLoaded &&
    activeExtensionCredential !== expectedCredential
  ) {
    return false;
  }

  settingsAuthFailureVersion += 1;
  settingsAuthRequired = true;
  let cleared = false;
  try {
    await queueProtectedShowsStorageUpdate(async () => {
      const stored = await chrome.storage.local.get([
        EXTENSION_CREDENTIAL_KEY,
        "protectedShowsAuthRequired"
      ]);
      const storedCredential =
        typeof stored[EXTENSION_CREDENTIAL_KEY] === "string"
          ? stored[EXTENSION_CREDENTIAL_KEY]
          : null;
      if (storedCredential !== expectedCredential) {
        activeExtensionCredential = storedCredential;
        extensionCredentialLoaded = true;
        settingsAuthRequired = stored.protectedShowsAuthRequired === true;
        return;
      }

      activeExtensionCredential = null;
      extensionCredentialLoaded = true;
      try {
        await chrome.storage.local.remove([
          EXTENSION_CREDENTIAL_KEY,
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
        cleared = true;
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

  if (cleared) {
    noteProtectedShows([]);
    await notifyContentScripts({ type: "SPOILERSHIELD_AUTH_REQUIRED" });
  }
  return cleared;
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
  let authState;
  try {
    authState = await readExtensionAuthState([
      "cachedProtectedShows",
      "cachedSettingsAt",
      "cachedSettingsDeviceId"
    ]);
  } catch (error) {
    console.error(
      "[SpoilerShield] Secure extension storage is unavailable:",
      error?.message || error
    );
    return {
      ok: false,
      authRequired: true,
      protectedShows: [],
      backendOnline: false,
      fromCache: false,
      error: PAIRING_REQUIRED_MESSAGE
    };
  }

  const { credential, stored } = authState;
  const deviceId = getCredentialDeviceId(credential);
  const hasMatchingCache =
    deviceId !== null && stored.cachedSettingsDeviceId === deviceId;
  const authRequired =
    authState.authRequired || !credential || deviceId === null;
  settingsAuthRequired = authRequired;
  const cachedShows =
    !authRequired &&
    hasMatchingCache &&
    Array.isArray(stored.cachedProtectedShows)
      ? stored.cachedProtectedShows
      : [];
  const cachedAt =
    !authRequired &&
    hasMatchingCache &&
    typeof stored.cachedSettingsAt === "number"
      ? stored.cachedSettingsAt
      : 0;
  const cacheIsFresh = Date.now() - cachedAt < SETTINGS_CACHE_TTL_MS;

  if (!credential || deviceId === null) {
    if (
      stored.protectedShowsAuthRequired !== true ||
      stored.cachedProtectedShows !== undefined ||
      stored.cachedSettingsAt !== undefined ||
      stored[EXTENSION_CREDENTIAL_KEY] !== undefined
    ) {
      await clearProtectedShowsAfterUnauthorized(credential);
    }
    return {
      ok: false,
      authRequired: true,
      protectedShows: [],
      backendOnline: false,
      fromCache: false,
      error: PAIRING_REQUIRED_MESSAGE
    };
  }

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
      {
        method: "GET",
        headers: { Authorization: `Bearer ${credential}` }
      },
      HEALTH_TIMEOUT_MS
    );

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized(credential);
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

    if (
      requestAuthFailureVersion !== settingsAuthFailureVersion ||
      activeExtensionCredential !== credential
    ) {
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
      if (
        requestAuthFailureVersion !== settingsAuthFailureVersion ||
        activeExtensionCredential !== credential
      ) {
        return false;
      }

      const current = await chrome.storage.local.get(EXTENSION_CREDENTIAL_KEY);
      if (current[EXTENSION_CREDENTIAL_KEY] !== credential) {
        return false;
      }
      await chrome.storage.local.set({
        cachedProtectedShows: protectedShows,
        cachedSettingsAt: Date.now(),
        cachedSettingsDeviceId: deviceId,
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
    await notifyContentScripts({
      type: "SPOILERSHIELD_SETTINGS_UPDATED",
      protectedShows
    });

    return {
      ok: true,
      protectedShows,
      backendOnline: true,
      fromCache: false
    };
  } catch (error) {
    console.warn("[SpoilerShield] Could not fetch /settings:", error?.message || error);
    const authFailureOccurred =
      requestAuthFailureVersion !== settingsAuthFailureVersion ||
      activeExtensionCredential !== credential;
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
        : "Backend is unreachable on https://spoilershield-backend.onrender.com"
    };
  }
}

async function analyzeWithBackend(body) {
  const show = body.show;
  let credential = null;
  try {
    const authState = await readExtensionAuthState();
    credential = authState.credential;
    if (!credential || authState.authRequired) {
      if (!credential) {
        await clearProtectedShowsAfterUnauthorized(null);
      }
      return {
        ok: false,
        authRequired: true,
        result: makeFailClosedResult(show, ANALYSIS_PAIRING_REQUIRED_MESSAGE)
      };
    }

    const response = await fetchWithTimeout(`${API_BASE_URL}/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${credential}`
      },
      body: JSON.stringify(body)
    });

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized(credential);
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
      authRequired: !credential,
      result: makeFailClosedResult(
        show,
        !credential
          ? ANALYSIS_PAIRING_REQUIRED_MESSAGE
          : isAbort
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
  let credential = null;
  try {
    const authState = await readExtensionAuthState();
    credential = authState.credential;
    if (!credential || authState.authRequired) {
      if (!credential) {
        await clearProtectedShowsAfterUnauthorized(null);
      }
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

    const response = await fetchWithTimeout(`${API_BASE_URL}/analyze/batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${credential}`
      },
      body: JSON.stringify({
        items: jobs.map((job) => ({
          id: job.id,
          ...job.body
        }))
      })
    });

    if (response.status === 401) {
      await clearProtectedShowsAfterUnauthorized(credential);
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
    if (!isAbort && credential) {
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

async function getOfflineSettingsStatus() {
  try {
    const authState = await readExtensionAuthState([
      "cachedProtectedShows",
      "cachedSettingsDeviceId"
    ]);
    const deviceId = getCredentialDeviceId(authState.credential);
    const authRequired =
      authState.authRequired ||
      !authState.credential ||
      deviceId === null;
    const cacheMatchesUser =
      !authRequired && authState.stored.cachedSettingsDeviceId === deviceId;
    if (!authState.credential) {
      await clearProtectedShowsAfterUnauthorized(null);
    }
    return {
      authRequired,
      protectedShows:
        cacheMatchesUser &&
        Array.isArray(authState.stored.cachedProtectedShows)
          ? authState.stored.cachedProtectedShows
          : []
    };
  } catch {
    return { authRequired: true, protectedShows: [] };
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
      const offlineSettings = await getOfflineSettingsStatus();
      return {
        ok: false,
        backendOnline: false,
        authRequired: offlineSettings.authRequired,
        error: offlineSettings.authRequired
          ? PAIRING_REQUIRED_MESSAGE
          : undefined,
        protectedShows: offlineSettings.protectedShows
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
    const offlineSettings = await getOfflineSettingsStatus();
    return {
      ok: false,
      backendOnline: false,
      authRequired: offlineSettings.authRequired,
      error: offlineSettings.authRequired
        ? PAIRING_REQUIRED_MESSAGE
        : undefined,
      protectedShows: offlineSettings.protectedShows
    };
  }
}

function isPopupSender(sender) {
  return (
    sender?.id === chrome.runtime.id &&
    sender?.url === chrome.runtime.getURL("popup/popup.html")
  );
}

function pairingErrorForStatus(status) {
  if (status === 401) {
    return "That pairing code is invalid, expired, or already used.";
  }
  if (status === 429) {
    return "Too many pairing attempts. Please wait before trying again.";
  }
  if (status >= 500) {
    return "The pairing service is temporarily unavailable.";
  }
  return "Could not connect this extension. Check the code and try again.";
}

async function pairExtension(pairingCode) {
  if (!(await TRUSTED_STORAGE_READY)) {
    return {
      ok: false,
      error: "Secure extension storage is unavailable in this Chrome version."
    };
  }
  if (typeof pairingCode !== "string" || !pairingCode.trim()) {
    return { ok: false, error: "Enter the pairing code shown on your dashboard." };
  }

  let response;
  try {
    response = await fetchWithTimeout(`${API_BASE_URL}/extension/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pairingCode: pairingCode.trim() })
    });
  } catch (error) {
    console.warn("[SpoilerShield] Pairing exchange could not reach the backend.");
    return {
      ok: false,
      error: error?.name === "AbortError"
        ? "Pairing timed out. Please try again."
        : "Could not reach the pairing service."
    };
  }

  if (!response.ok) {
    return { ok: false, error: pairingErrorForStatus(response.status) };
  }

  let result;
  try {
    result = await response.json();
  } catch {
    return { ok: false, error: "The pairing service returned an invalid response." };
  }
  if (
    typeof result?.credential !== "string" ||
    !EXTENSION_CREDENTIAL_PATTERN.test(result.credential)
  ) {
    return { ok: false, error: "The pairing service returned an invalid credential." };
  }

  try {
    await queueProtectedShowsStorageUpdate(async () => {
      await chrome.storage.local.remove([
        "cachedProtectedShows",
        "cachedSettingsAt",
        "cachedSettingsDeviceId"
      ]);
      await chrome.storage.local.set({
        [EXTENSION_CREDENTIAL_KEY]: result.credential,
        protectedShowsAuthRequired: false
      });
      settingsAuthFailureVersion += 1;
      settingsAuthRequired = false;
      activeExtensionCredential = result.credential;
      extensionCredentialLoaded = true;
    });
  } catch (error) {
    console.error(
      "[SpoilerShield] Could not safely store the paired extension credential:",
      error?.message || error
    );
    return {
      ok: false,
      error: "Could not securely save the connection. Please try pairing again."
    };
  }

  noteProtectedShows([]);
  await notifyContentScripts({ type: "SPOILERSHIELD_AUTH_REQUIRED" });
  const settingsResult = await getProtectedShows(true);
  if (settingsResult.authRequired) {
    return {
      ok: false,
      error: settingsResult.error || PAIRING_REQUIRED_MESSAGE
    };
  }
  return { ok: true, connected: true };
}

async function disconnectExtension() {
  let credential = null;
  let revocationConfirmed = false;
  try {
    const authState = await readExtensionAuthState();
    credential = authState.credential;
  } catch {
    // The local credential is still removed below if secure storage is accessible.
  }

  if (credential) {
    try {
      const response = await fetchWithTimeout(
        `${API_BASE_URL}/extension/disconnect`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${credential}` }
        },
        HEALTH_TIMEOUT_MS
      );
      revocationConfirmed = response.ok;
    } catch {
      revocationConfirmed = false;
    }
  }

  try {
    await queueProtectedShowsStorageUpdate(async () => {
      await chrome.storage.local.remove([
        EXTENSION_CREDENTIAL_KEY,
        "cachedProtectedShows",
        "cachedSettingsAt",
        "cachedSettingsDeviceId"
      ]);
      await chrome.storage.local.set({ protectedShowsAuthRequired: true });
      settingsAuthFailureVersion += 1;
      settingsAuthRequired = true;
      activeExtensionCredential = null;
      extensionCredentialLoaded = true;
    });
  } catch (error) {
    console.error(
      "[SpoilerShield] Could not safely clear the extension credential:",
      error?.message || error
    );
    return {
      ok: false,
      error: "Could not safely disconnect this extension. Please try again."
    };
  }

  noteProtectedShows([]);
  await notifyContentScripts({ type: "SPOILERSHIELD_AUTH_REQUIRED" });
  return { ok: true, revocationConfirmed };
}

async function getPairingStatus() {
  try {
    const authState = await readExtensionAuthState();
    return {
      ok: true,
      connected: Boolean(authState.credential) && !authState.authRequired
    };
  } catch {
    return {
      ok: false,
      connected: false,
      error: "Secure extension storage is unavailable."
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

      if (
        message?.type === "GET_PAIRING_STATUS" ||
        message?.type === "PAIR_EXTENSION" ||
        message?.type === "DISCONNECT_EXTENSION"
      ) {
        if (!isPopupSender(sender)) {
          sendResponse({ ok: false, error: "Only the extension popup can manage pairing." });
          return;
        }
        if (message.type === "GET_PAIRING_STATUS") {
          sendResponse(await getPairingStatus());
          return;
        }
        if (message.type === "PAIR_EXTENSION") {
          sendResponse(await pairExtension(message.pairingCode));
          return;
        }
        sendResponse(await disconnectExtension());
        return;
      }

      if (message?.type === "SET_STATUS") {
        const enabled = Boolean(message.protectionEnabled);
        await chrome.storage.local.set({ protectionEnabled: enabled });
        await updateBadge(enabled);
        await notifyContentScripts({
          type: "SPOILERSHIELD_PROTECTION_STATUS_CHANGED",
          protectionEnabled: enabled
        });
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
