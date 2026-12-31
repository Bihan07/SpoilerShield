/**
 * Backend-ready API service layer for SpoilerShield.
 *
 * FastAPI endpoints:
 * - GET  /health     Backend service health
 * - GET  /settings   Returns { protectedShows: [{ show, season, episode }] }
 * - POST /settings   Full replacement of { protectedShows: [...] }
 * - GET  /activity   Returns { activity: [...], total: number }
 * - GET  /stats      Returns persistent lifetime activity statistics
 * - POST /analyze    Accepts { text, show, contentType, subreddit }
 *
 * Environment variables (configure in dashboard/.env):
 * - VITE_API_BASE_URL   Base URL of the FastAPI server (default: http://localhost:8000)
 * - VITE_USE_MOCK_API   "true" for sample data, "false" for live FastAPI calls
 *
 * Note: UI-only preferences (`protectionEnabled`, `sensitivity`, `redditEnabled`,
 * `blurPotentialSpoilers`) live in src/services/preferences.js (localStorage) and
 * are NEVER sent to FastAPI.
 */

import {
  MOCK_ACTIVITY,
  MOCK_DASHBOARD_STATS,
  MOCK_PROTECTED_SHOWS,
  MOCK_PROTECTION_STATUS,
} from '../data/mockData'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

const REQUEST_TIMEOUT_MS = 12000

// Keep sample mode for development, but always use the authenticated API in production.
export const isMockMode =
  !import.meta.env.PROD && import.meta.env.VITE_USE_MOCK_API !== 'false'

// In-memory mock copy for `protectedShows` so changes persist across navigation in mock mode.
let mockProtectedShowsStore = MOCK_PROTECTED_SHOWS.protectedShows.map((item) => ({
  show: item.show,
  season: item.season,
  episode: item.episode,
}))

const CLASSIFICATION_MAP = {
  SAFE: 'Safe',
  SAFE_CONTENT: 'Safe',
  'NO SPOILER': 'Safe',
  POTENTIAL_SPOILER: 'Potential Spoiler',
  'POTENTIAL SPOILER': 'Potential Spoiler',
  MAJOR_SPOILER: 'Major Spoiler',
  'MAJOR SPOILER': 'Major Spoiler',
}

const ACTIVITY_STATS_FIELDS = [
  'contentAnalysed',
  'spoilersDetected',
  'safe',
  'potentialSpoilers',
  'majorSpoilers',
  'unclassifiedRedditItems',
  'unidentifiedRedditAnalyses',
  'detectionLabSubmissions',
  'fallbackResults',
]

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function isValidWeekdayActivity(value) {
  return (
    Array.isArray(value) &&
    value.length === WEEKDAY_LABELS.length &&
    value.every(
      (item, index) =>
        item &&
        item.weekday === WEEKDAY_LABELS[index] &&
        Number.isInteger(item.count) &&
        item.count >= 0,
    )
  )
}

/**
 * Normalizes backend UPPER_SNAKE_CASE or Title Case classifications into the
 * dashboard's canonical labels: 'Safe' | 'Potential Spoiler' | 'Major Spoiler'.
 */
export function normalizeClassification(value) {
  if (typeof value !== 'string') return 'Unknown'
  const trimmed = value.trim()
  if (!trimmed) return 'Unknown'

  const mapped = CLASSIFICATION_MAP[trimmed.toUpperCase()]
  return mapped ?? trimmed
}

function normalizeProtectedShows(data) {
  const list = Array.isArray(data?.protectedShows) ? data.protectedShows : []
  return list
    .filter((item) => item && typeof item.show === 'string')
    .map((item) => ({
      show: item.show,
      season: Number(item.season),
      episode: Number(item.episode),
    }))
}

function normalizeActivityItem(item, index) {
  if (!item || typeof item !== 'object') return null

  const rawVisibility = item.visibility
  const visibility =
    rawVisibility === 'hidden' || rawVisibility === 'revealed'
      ? rawVisibility
      : null

  return {
    id: item.id ?? `activity-${index}`,
    timestamp: item.timestamp ?? '',
    show: item.show ?? 'Unknown Show',
    classification: normalizeClassification(item.classification),
    preview: item.textPreview ?? item.preview ?? '',
    reason: typeof item.reason === 'string' && item.reason.trim() ? item.reason.trim() : null,
    confidence:
      typeof item.confidence === 'number' && Number.isFinite(item.confidence)
        ? item.confidence
        : null,
    contentType:
      typeof item.contentType === 'string' && item.contentType.trim()
        ? item.contentType.trim()
        : null,
    subreddit:
      typeof item.subreddit === 'string' && item.subreddit.trim()
        ? item.subreddit.trim()
        : null,
    source:
      typeof item.source === 'string' && item.source.trim()
        ? item.source.trim()
        : null,
    origin: typeof item.origin === 'string' ? item.origin : null,
    isConfirmed:
      typeof item.isConfirmed === 'boolean' ? item.isConfirmed : null,
    redditItemId:
      typeof item.redditItemId === 'string' ? item.redditItemId : null,
    visibility,
  }
}

function delay(ms = 200) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractFastApiErrorDetail(payload) {
  if (!payload || typeof payload !== 'object') return ''
  const { detail } = payload
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((entry) => {
        if (typeof entry === 'string') return entry
        const field = Array.isArray(entry?.loc) ? entry.loc[entry.loc.length - 1] : ''
        const msg = entry?.msg || 'Invalid value'
        return field ? `${field}: ${msg}` : msg
      })
      .join(' · ')
  }
  return ''
}

async function apiRequest(path, options = {}, expectedUserId, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const headers = new Headers(options.headers)
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (path !== '/health') {
      if (typeof expectedUserId !== 'string' || !expectedUserId) {
        throw new Error(
          'An authenticated user is required for this request. Please retry after your session loads.',
        )
      }
      const { getSupabaseAccessToken } = await import('./supabase')
      const accessToken = await getSupabaseAccessToken(expectedUserId)
      headers.set('Authorization', `Bearer ${accessToken}`)
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    })

    const contentType = response.headers.get('content-type') || ''
    const isJson = contentType.includes('application/json')

    if (!response.ok) {
      let detailMessage = ''
      if (isJson) {
        try {
          const errorBody = await response.json()
          detailMessage = extractFastApiErrorDetail(errorBody)
        } catch {
          // Ignore malformed error body and fall back to status error
        }
      }

      if (response.status === 422) {
        throw new Error(
          detailMessage || `Validation error while calling ${path} (HTTP 422).`,
        )
      }
      if (response.status >= 500) {
        throw new Error(
          detailMessage || `Backend server error on ${path} (HTTP ${response.status}).`,
        )
      }
      throw new Error(
        detailMessage || `Request to ${path} failed (HTTP ${response.status}).`,
      )
    }

    if (!isJson) {
      throw new Error(`Unexpected non-JSON response received from ${path}.`)
    }

    try {
      return await response.json()
    } catch {
      throw new Error(`Could not parse JSON response from ${path}.`)
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(
        `Request to ${path} timed out. Check that the backend at ${API_BASE_URL} is responsive.`,
      )
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Unable to reach the backend at ${API_BASE_URL}. Confirm FastAPI is running and CORS allows this origin.`,
      )
    }
    throw err
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * GET /health
 * Returns backend connection health status. Mock mode is honestly labeled.
 */
export async function getHealth() {
  if (isMockMode) {
    await delay(100)
    return {
      status: 'mock',
      backendConnected: false,
      message: 'Sample data mode is active (backend not connected).',
    }
  }

  const data = await apiRequest('/health', {}, undefined, 75000)
  return {
    status: 'connected',
    backendConnected: true,
    data,
    message: 'FastAPI backend is reachable.',
  }
}

export async function generateExtensionPairingCode(userId) {
  if (isMockMode) {
    throw new Error('Extension pairing is unavailable in sample mode.')
  }

  const data = await apiRequest(
    '/extension/pairing-codes',
    { method: 'POST' },
    userId,
  )
  if (
    !data ||
    typeof data.pairingCode !== 'string' ||
    typeof data.expiresAt !== 'string' ||
    Number.isNaN(Date.parse(data.expiresAt))
  ) {
    throw new Error('Unexpected response format from extension pairing.')
  }
  return data
}

export async function getExtensionDevices(userId) {
  if (isMockMode) {
    throw new Error('Extension pairing is unavailable in sample mode.')
  }

  const data = await apiRequest('/extension/devices', {}, userId)
  if (
    !Array.isArray(data) ||
    data.some(
      (device) =>
        !device ||
        typeof device.deviceId !== 'string' ||
        typeof device.createdAt !== 'string',
    )
  ) {
    throw new Error('Unexpected response format from paired extensions.')
  }
  return data
}

export async function revokeExtensionDevice(deviceId, userId) {
  if (isMockMode) {
    throw new Error('Extension pairing is unavailable in sample mode.')
  }

  const data = await apiRequest(
    `/extension/devices/${encodeURIComponent(deviceId)}`,
    { method: 'DELETE' },
    userId,
  )
  if (data?.revoked !== true) {
    throw new Error('The extension could not be revoked.')
  }
  return data
}

/**
 * GET /settings
 * Retrieves strictly `{ protectedShows: [{ show, season, episode }] }`.
 */
export async function getSettings(userId) {
  if (isMockMode) {
    await delay(180)
    return {
      protectedShows: mockProtectedShowsStore.map((item) => ({ ...item })),
    }
  }

  const data = await apiRequest('/settings', {}, userId)
  return {
    protectedShows: normalizeProtectedShows(data),
  }
}

/**
 * POST /settings
 * Full-replacement update sending ONLY `{ protectedShows: [...] }`.
 */
export async function saveSettings(nextSettings, userId) {
  const sanitizedPayload = {
    protectedShows: normalizeProtectedShows(nextSettings),
  }

  if (isMockMode) {
    await delay(180)
    mockProtectedShowsStore = sanitizedPayload.protectedShows.map((item) => ({
      ...item,
    }))
    return {
      protectedShows: mockProtectedShowsStore.map((item) => ({ ...item })),
    }
  }

  const data = await apiRequest('/settings', {
    method: 'POST',
    body: JSON.stringify(sanitizedPayload),
  }, userId)

  return {
    protectedShows: Array.isArray(data?.protectedShows)
      ? normalizeProtectedShows(data)
      : sanitizedPayload.protectedShows.map((item) => ({ ...item })),
  }
}

/**
 * GET /activity
 * Returns normalized activity plus cursor metadata when the backend supports it.
 */
export async function getActivity({ origin, limit = 20, cursor, userId } = {}) {
  if (isMockMode) {
    await delay(200)
    const normalized = MOCK_ACTIVITY.map(normalizeActivityItem).filter(Boolean)
    return {
      activity: normalized,
      total: normalized.length,
      nextCursor: null,
      hasMore: false,
      paginationSupported: true,
    }
  }

  const params = new URLSearchParams()
  params.set('limit', String(limit))
  if (origin) params.set('origin', origin)
  if (cursor !== undefined && cursor !== null) {
    params.set('cursor', String(cursor))
  }

  const data = await apiRequest(`/activity?${params.toString()}`, {}, userId)
  if (!data || !Array.isArray(data.activity)) {
    throw new Error('Unexpected response format from /activity (expected { activity, total }).')
  }

  const paginationSupported = typeof data.hasMore === 'boolean'
  const nextCursor =
    Number.isInteger(data.nextCursor) && data.nextCursor > 0
      ? data.nextCursor
      : null
  if (data.hasMore === true && nextCursor === null) {
    throw new Error('Unexpected response format from /activity (missing nextCursor).')
  }

  const normalized = data.activity.map(normalizeActivityItem).filter(Boolean)
  return {
    activity: normalized,
    total: typeof data.total === 'number' ? data.total : normalized.length,
    nextCursor,
    hasMore: paginationSupported && data.hasMore === true,
    paginationSupported,
  }
}

/**
 * GET /stats
 * Returns null in mock mode because sample activity cannot provide lifetime
 * unique-Reddit statistics.
 */
export async function getStats(userId) {
  if (isMockMode) {
    await delay(200)
    return null
  }

  const data = await apiRequest('/stats', {}, userId)
  const hasValidStats =
    data &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    ACTIVITY_STATS_FIELDS.every(
      (field) =>
        Number.isInteger(data[field]) &&
        data[field] >= 0,
    )

  if (!hasValidStats) {
    throw new Error('Unexpected response format from /stats.')
  }

  if (data.redditActivityByWeekday !== undefined) {
    const hasValidWeekdayActivity = isValidWeekdayActivity(
      data.redditActivityByWeekday,
    )
    const weekdayTotal = hasValidWeekdayActivity
      ? data.redditActivityByWeekday.reduce(
          (total, item) => total + item.count,
          0,
        )
      : null
    if (weekdayTotal !== data.contentAnalysed) {
      throw new Error('Unexpected response format from /stats weekday activity.')
    }
  }

  return data
}

/**
 * POST /analyze
 * Sends `{ text, show, contentType, subreddit }` and returns normalized output.
 */
export async function analyzeText(payload, userId) {
  const requestBody = {
    text: String(payload?.text ?? ''),
    show: String(payload?.show ?? ''),
    contentType: payload?.contentType === 'comment' ? 'comment' : 'post',
    subreddit: String(payload?.subreddit ?? '').trim(),
  }

  if (isMockMode) {
    await delay(260)
    return {
      show: requestBody.show,
      classification: normalizeClassification('POTENTIAL_SPOILER'),
      reason:
        'Sample mode placeholder only. Set VITE_USE_MOCK_API=false with FastAPI running for real Gemini analysis.',
      confidence: null,
      source: 'mock',
      isMockResponse: true,
    }
  }

  const data = await apiRequest('/analyze', {
    method: 'POST',
    body: JSON.stringify(requestBody),
  }, userId)

  if (!data || typeof data.classification !== 'string') {
    throw new Error('Unexpected response format from /analyze.')
  }

  return {
    show: data.show ?? requestBody.show,
    classification: normalizeClassification(data.classification),
    reason: typeof data.reason === 'string' && data.reason.trim() ? data.reason.trim() : null,
    confidence:
      typeof data.confidence === 'number' && Number.isFinite(data.confidence)
        ? data.confidence
        : null,
    source: typeof data.source === 'string' && data.source.trim() ? data.source.trim() : null,
    isMockResponse: data.source === 'mock',
  }
}

/**
 * Sample overview totals retained strictly for mock mode.
 */
export function getDashboardMeta() {
  return {
    stats: { ...MOCK_DASHBOARD_STATS },
    status: { ...MOCK_PROTECTION_STATUS },
  }
}

export { API_BASE_URL }
