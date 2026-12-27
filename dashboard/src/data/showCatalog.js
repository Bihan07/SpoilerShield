/**
 * Verified TV show season and per-season episode counts used for client-side
 * validation in AddShowModal.
 *
 * Keys are normalized (trimmed, lowercase, single-spaced) show titles.
 * `episodesBySeason[i]` is the episode count for season `i + 1`.
 *
 * Notes on streaming vs. broadcast splits:
 * - Attack on Titan Season 4 uses the streaming episodic cut (35 episodes:
 *   16 Part 1 + 12 Part 2 + 7 episodic segments for The Final Chapters).
 * - Money Heist Parts 1 & 2 use the Netflix global release (13 & 9 episodes)
 *   so valid Netflix viewers are not falsely rejected.
 *
 * For shows or seasons not listed here, the dashboard avoids inventing limits
 * and keeps standard positive whole-number validation.
 */

const SHOW_CATALOG_ENTRIES = {
  'attack on titan': {
    title: 'Attack on Titan',
    episodesBySeason: [25, 12, 22, 35],
  },
  'better call saul': {
    title: 'Better Call Saul',
    episodesBySeason: [10, 10, 10, 10, 10, 13],
  },
  'breaking bad': {
    title: 'Breaking Bad',
    episodesBySeason: [7, 13, 13, 13, 16],
  },
  'brooklyn nine-nine': {
    title: 'Brooklyn Nine-Nine',
    episodesBySeason: [22, 23, 23, 22, 22, 18, 13, 10],
  },
  dark: {
    title: 'Dark',
    episodesBySeason: [10, 8, 8],
  },
  friends: {
    title: 'Friends',
    episodesBySeason: [24, 24, 25, 24, 24, 25, 24, 24, 24, 18],
  },
  'game of thrones': {
    title: 'Game of Thrones',
    episodesBySeason: [10, 10, 10, 10, 10, 10, 7, 6],
  },
  'how i met your mother': {
    title: 'How I Met Your Mother',
    episodesBySeason: [22, 22, 20, 24, 24, 24, 24, 24, 24],
  },
  legacies: {
    title: 'Legacies',
    episodesBySeason: [16, 16, 16, 20],
  },
  lost: {
    title: 'Lost',
    episodesBySeason: [25, 24, 23, 14, 17, 18],
  },
  'modern family': {
    title: 'Modern Family',
    episodesBySeason: [24, 24, 24, 24, 24, 24, 22, 22, 22, 22, 18],
  },
  'money heist': {
    title: 'Money Heist',
    episodesBySeason: [13, 9, 8, 8, 10],
  },
  narcos: {
    title: 'Narcos',
    episodesBySeason: [10, 10, 10],
  },
  'peaky blinders': {
    title: 'Peaky Blinders',
    episodesBySeason: [6, 6, 6, 6, 6, 6],
  },
  severance: {
    title: 'Severance',
    episodesBySeason: [9, 10],
  },
  sherlock: {
    title: 'Sherlock',
    episodesBySeason: [3, 3, 3, 3],
  },
  'stranger things': {
    title: 'Stranger Things',
    episodesBySeason: [8, 9, 8, 9, 8],
  },
  succession: {
    title: 'Succession',
    episodesBySeason: [10, 10, 9, 10],
  },
  'the last of us': {
    title: 'The Last of Us',
    episodesBySeason: [9, 7],
  },
  'the office': {
    title: 'The Office',
    episodesBySeason: [6, 22, 25, 19, 28, 26, 26, 24, 25],
  },
  'the originals': {
    title: 'The Originals',
    episodesBySeason: [22, 22, 22, 13, 13],
  },
  'the sopranos': {
    title: 'The Sopranos',
    episodesBySeason: [13, 13, 13, 13, 13, 21],
  },
  'the vampire diaries': {
    title: 'The Vampire Diaries',
    episodesBySeason: [22, 22, 22, 23, 22, 22, 22, 16],
  },
  'the wire': {
    title: 'The Wire',
    episodesBySeason: [13, 12, 12, 13, 10],
  },
}

// Derive `seasons` directly from `episodesBySeason.length` so both stay in sync.
export const KNOWN_SHOW_SEASONS = Object.fromEntries(
  Object.entries(SHOW_CATALOG_ENTRIES).map(([key, entry]) => [
    key,
    {
      title: entry.title,
      seasons: entry.episodesBySeason.length,
      episodesBySeason: entry.episodesBySeason,
    },
  ]),
)

export function normalizeShowName(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/**
 * Returns `{ title, seasons, episodesBySeason }` for supported shows,
 * or `null` if the show is not in the local catalog yet.
 */
export function getShowMetadata(showName) {
  const key = normalizeShowName(showName)
  if (!key) return null
  return KNOWN_SHOW_SEASONS[key] ?? null
}

/**
 * Returns the verified episode count for a given show and season number,
 * or `null` if the show or season is not in the local catalog.
 */
export function getEpisodeCount(showName, season) {
  const metadata = getShowMetadata(showName)
  if (!metadata) return null

  const seasonNumber = Number(season)
  if (
    season === '' ||
    !Number.isInteger(seasonNumber) ||
    seasonNumber < 1 ||
    seasonNumber > metadata.episodesBySeason.length
  ) {
    return null
  }

  return metadata.episodesBySeason[seasonNumber - 1] ?? null
}
