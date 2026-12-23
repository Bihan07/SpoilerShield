/**
 * Backend-ready API service layer for SpoilerShield.
 *
 * Agreed FastAPI endpoints (do not rename or invent new ones):
 * - GET  /settings
 * - POST /settings
 * - POST /analyze
 * - GET  /activity
 *
 * Environment variables (configure in dashboard/.env):
 * - VITE_API_BASE_URL   Base URL of the FastAPI server (default: http://localhost:8000)
 * - VITE_USE_MOCK_API   "true" to use centralized sample data, "false" to call the real API
 */

import {
  MOCK_ACTIVITY,
  MOCK_DASHBOARD_STATS,
  MOCK_PROTECTION_STATUS,
  MOCK_SETTINGS,
} from '../data/mockData'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

// Defaults to mock mode unless VITE_USE_MOCK_API is explicitly set to "false".
export const isMockMode = import.meta.env.VITE_USE_MOCK_API !== 'false'

// In-memory mock copy so updates during a browser session do not mutate imported constants.
let mockSettingsStore = {
  ...MOCK_SETTINGS,
  protectedShows: MOCK_SETTINGS.protectedShows.map((item) => ({ ...item })),
}

function delay(ms = 220) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  if (!response.ok) {
    throw new Error(`Request to ${path} failed with status ${response.status}`)
  }

  return response.json()
}

/**
 * GET /settings
 * Retrieves user settings including the shared `protectedShows` list.
 */
export async function getSettings() {
  if (isMockMode) {
    await delay(180)
    return {
      ...mockSettingsStore,
      protectedShows: mockSettingsStore.protectedShows.map((item) => ({ ...item })),
    }
  }

  return apiRequest('/settings')
}

/**
 * POST /settings
 * Persists user settings including the shared `protectedShows` list.
 */
export async function saveSettings(nextSettings) {
  if (isMockMode) {
    await delay(180)
    mockSettingsStore = {
      ...mockSettingsStore,
      ...nextSettings,
      protectedShows: (nextSettings.protectedShows ?? mockSettingsStore.protectedShows).map(
        (item) => ({ ...item }),
      ),
    }
    return {
      ...mockSettingsStore,
      protectedShows: mockSettingsStore.protectedShows.map((item) => ({ ...item })),
    }
  }

  return apiRequest('/settings', {
    method: 'POST',
    body: JSON.stringify(nextSettings),
  })
}

/**
 * GET /activity
 * Retrieves recent spoiler detection activity entries.
 */
export async function getActivity() {
  if (isMockMode) {
    await delay(220)
    return MOCK_ACTIVITY.map((item) => ({ ...item }))
  }

  return apiRequest('/activity')
}

/**
 * POST /analyze
 * Sends sample text and show progress to the backend for spoiler classification.
 * Mock mode returns a clearly labeled placeholder result without simulating AI accuracy.
 */
export async function analyzeText(payload) {
  if (isMockMode) {
    await delay(260)
    return {
      classification: 'Potential Spoiler',
      confidence: null,
      show: payload?.show ?? '',
      reason:
        'Sample mode placeholder only. Connect the FastAPI backend (VITE_USE_MOCK_API=false) for real AI analysis.',
      isMockResponse: true,
    }
  }

  return apiRequest('/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Helper to fetch overview metadata alongside settings and activity.
 * Keeps sample stats centralized until the backend returns aggregated totals.
 */
export function getDashboardMeta() {
  return {
    stats: { ...MOCK_DASHBOARD_STATS },
    status: { ...MOCK_PROTECTION_STATUS },
  }
}
