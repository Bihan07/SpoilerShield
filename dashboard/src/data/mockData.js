/**
 * Centralized sample data for the SpoilerShield dashboard.
 *
 * IMPORTANT — Shared Data Format:
 * The `protectedShows` array MUST keep this exact shape so the dashboard,
 * FastAPI backend, and Chrome extension stay compatible:
 *
 * {
 *   "protectedShows": [
 *     { "show": "Stranger Things", "season": 3, "episode": 5 }
 *   ]
 * }
 *
 * `episode` represents the latest episode the user has watched (inclusive).
 * Movie entries are intentionally omitted until the team agrees on a shared
 * schema (see Milestone 4 notes).
 */

export const MOCK_PROTECTED_SHOWS = {
  protectedShows: [
    {
      show: 'Stranger Things',
      season: 3,
      episode: 5,
    },
    {
      show: 'The Last of Us',
      season: 1,
      episode: 6,
    },
    {
      show: 'Severance',
      season: 1,
      episode: 7,
    },
    {
      show: 'Breaking Bad',
      season: 4,
      episode: 10,
    },
    {
      show: 'Attack on Titan',
      season: 3,
      episode: 12,
    },
  ],
}

export const MOCK_SETTINGS = {
  // Exact shared structure used by the Chrome extension
  protectedShows: MOCK_PROTECTED_SHOWS.protectedShows,
  // Protection preference defaults (final field names to confirm with backend teammate)
  protectionEnabled: true,
  sensitivity: 'balanced', // 'relaxed' | 'balanced' | 'strict'
  redditEnabled: true,
  blurPotentialSpoilers: true,
}

export const MOCK_PROTECTION_STATUS = {
  active: true,
  label: 'Active',
  platform: 'Reddit',
  detail: 'Ready for extension sync',
}

export const MOCK_DASHBOARD_STATS = {
  // Sample historical totals displayed while the backend is disconnected.
  // `protectedShowCount` is calculated dynamically from `protectedShows.length`.
  spoilersDetected: 28,
  postsProtected: 24,
  scansToday: 142,
}

export const MOCK_ACTIVITY = [
  {
    id: 'act-101',
    preview:
      'Discussion about the final twist in Season 4 and what happens to the main group at the end...',
    show: 'Stranger Things',
    subreddit: 'r/StrangerThings',
    classification: 'Major Spoiler',
    timestamp: '2026-12-23T08:05:00Z',
    visibility: 'hidden',
  },
  {
    id: 'act-102',
    preview:
      'Theory thread comparing Episode 8 cinematography and hinting at a key character decision...',
    show: 'Severance',
    subreddit: 'r/SeveranceAppleTVPlus',
    classification: 'Potential Spoiler',
    timestamp: '2026-12-23T07:32:00Z',
    visibility: 'hidden',
  },
  {
    id: 'act-103',
    preview:
      'Behind-the-scenes interview on how the production team built the practical sets for Season 1.',
    show: 'The Last of Us',
    subreddit: 'r/ThelastofusHBOseries',
    classification: 'Safe',
    timestamp: '2026-12-23T06:48:00Z',
    visibility: 'revealed',
  },
  {
    id: 'act-104',
    preview:
      'Unmarked comment revealing the Season 5 climax and the fate of a major antagonist...',
    show: 'Breaking Bad',
    subreddit: 'r/television',
    classification: 'Major Spoiler',
    timestamp: '2026-12-22T21:15:00Z',
    visibility: 'hidden',
  },
  {
    id: 'act-105',
    preview:
      'Fan art tribute celebrating the soundtrack composer and favorite moments from early seasons.',
    show: 'Attack on Titan',
    subreddit: 'r/ShingekiNoKyojin',
    classification: 'Safe',
    timestamp: '2026-12-22T18:40:00Z',
    visibility: 'revealed',
  },
  {
    id: 'act-106',
    preview:
      'Comment referencing a surprise cameo later in Season 1 without using spoiler tags...',
    show: 'The Last of Us',
    subreddit: 'r/television',
    classification: 'Potential Spoiler',
    timestamp: '2026-12-22T15:10:00Z',
    visibility: 'revealed',
  },
]
