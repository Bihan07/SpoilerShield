import { normalizeShowName } from './showCatalog'

export const SHOW_ARTWORK = {
  'Attack on Titan': { posterSrc: '/posters/attack-on-titan.jpg' },
  'Better Call Saul': { posterSrc: '/posters/better-call-saul.jpg' },
  'Breaking Bad': { posterSrc: '/posters/breaking-bad.jpg' },
  'Brooklyn Nine-Nine': { posterSrc: '/posters/brooklyn-nine-nine.jpg' },
  Dark: { posterSrc: '/posters/dark.jpg' },
  Friends: { posterSrc: '/posters/friends.jpg' },
  'Game of Thrones': { posterSrc: '/posters/game-of-thrones.jpg' },
  'How I Met Your Mother': {
    posterSrc: '/posters/how-i-met-your-mother.jpg',
  },
  Legacies: { posterSrc: '/posters/legacies.jpg' },
  Lost: { posterSrc: '/posters/lost.jpg' },
  'Modern Family': { posterSrc: '/posters/modern-family.jpg' },
  'Money Heist': { posterSrc: '/posters/money-heist.jpg' },
  Narcos: { posterSrc: '/posters/narcos.jpg' },
  'Peaky Blinders': { posterSrc: '/posters/peaky-blinders.jpg' },
  Severance: { posterSrc: '/posters/severance.jpg' },
  Sherlock: { posterSrc: '/posters/sherlock.jpg' },
  'Stranger Things': { posterSrc: '/posters/stranger-things.jpg' },
  Succession: { posterSrc: '/posters/succession.jpg' },
  'The Last of Us': { posterSrc: '/posters/the-last-of-us.jpg' },
  'The Office': { posterSrc: '/posters/the-office.jpg' },
  'The Originals': { posterSrc: '/posters/the-originals.jpg' },
  'The Sopranos': { posterSrc: '/posters/the-sopranos.jpg' },
  'The Vampire Diaries': { posterSrc: '/posters/the-vampire-diaries.jpg' },
  'The Wire': { posterSrc: '/posters/the-wire.jpg' },
}

const artworkByNormalizedTitle = Object.fromEntries(
  Object.entries(SHOW_ARTWORK).map(([title, artwork]) => [
    normalizeShowName(title),
    artwork,
  ]),
)

export function getShowArtwork(showName) {
  return artworkByNormalizedTitle[normalizeShowName(showName)] ?? null
}
