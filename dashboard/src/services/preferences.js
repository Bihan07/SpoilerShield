/**
 * Centralized browser-local preferences helper.
 *
 * The FastAPI backend currently persists ONLY `protectedShows` via /settings.
 * These four dashboard preferences are stored in localStorage so they survive
 * browser reloads without sending unsupported fields to FastAPI.
 */

const STORAGE_KEY = 'spoilershield_preferences_v1'

function getUserStorageKey(userId) {
  return typeof userId === 'string' && userId.trim()
    ? `${STORAGE_KEY}:${userId}`
    : null
}

export const DEFAULT_PREFERENCES = {
  protectionEnabled: true,
  sensitivity: 'medium', // 'low' | 'medium' | 'high'
  redditEnabled: true,
  blurPotentialSpoilers: true,
}

export function normalizeSensitivity(value) {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value
  }
  if (value === 'relaxed') return 'low'
  if (value === 'strict') return 'high'
  return DEFAULT_PREFERENCES.sensitivity
}

export function normalizePreferences(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFERENCES }
  }

  return {
    protectionEnabled:
      typeof raw.protectionEnabled === 'boolean'
        ? raw.protectionEnabled
        : DEFAULT_PREFERENCES.protectionEnabled,
    sensitivity: normalizeSensitivity(raw.sensitivity),
    redditEnabled:
      typeof raw.redditEnabled === 'boolean'
        ? raw.redditEnabled
        : DEFAULT_PREFERENCES.redditEnabled,
    blurPotentialSpoilers:
      typeof raw.blurPotentialSpoilers === 'boolean'
        ? raw.blurPotentialSpoilers
        : DEFAULT_PREFERENCES.blurPotentialSpoilers,
  }
}

export function getLocalPreferences(userId) {
  const storageKey = getUserStorageKey(userId)
  if (!storageKey) {
    return { ...DEFAULT_PREFERENCES }
  }

  try {
    const stored = window.localStorage.getItem(storageKey)
    if (!stored) return { ...DEFAULT_PREFERENCES }
    const parsed = JSON.parse(stored)
    return normalizePreferences(parsed)
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

export function saveLocalPreferences(nextPreferences, userId) {
  const storageKey = getUserStorageKey(userId)
  if (!storageKey) {
    throw new Error('Cannot save dashboard preferences without an authenticated user.')
  }

  const normalized = normalizePreferences(nextPreferences)
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota or private-mode errors and still return normalized prefs
  }
  return normalized
}
