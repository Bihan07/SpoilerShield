import { Pencil, ShieldCheck, Trash2, Tv } from 'lucide-react'
import { getEpisodeCount, getShowMetadata } from '../data/showCatalog'

const COVER_PALETTES = [
  'from-indigo-900 via-indigo-800 to-slate-900',
  'from-slate-900 via-violet-900 to-indigo-950',
  'from-slate-800 via-slate-900 to-indigo-950',
  'from-indigo-950 via-slate-900 to-violet-950',
  'from-zinc-900 via-slate-900 to-indigo-900',
]

function getPaletteForShow(title) {
  let hash = 0
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) % COVER_PALETTES.length
  }
  return COVER_PALETTES[Math.abs(hash) % COVER_PALETTES.length]
}

function getInitials(title) {
  const words = title
    .trim()
    .split(/\s+/)
    .filter((word) => !['the', 'a', 'an', 'of', 'on'].includes(word.toLowerCase()))
  const source = words.length > 0 ? words : title.trim().split(/\s+/)
  return source
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

function ShowCard({ showItem, onEdit, onRemove }) {
  const { show, season, episode } = showItem
  const metadata = getShowMetadata(show)
  const seasonEpisodeCount = getEpisodeCount(show, season)
  const palette = getPaletteForShow(show)
  const initials = getInitials(show)

  const seasonProgressPct =
    seasonEpisodeCount && seasonEpisodeCount > 0
      ? Math.min(100, Math.round((episode / seasonEpisodeCount) * 100))
      : null

  return (
    <article className="shadow-card group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-card-hover">
      {/* Graceful Editorial Cover Artwork (no external URLs that can break) */}
      <div
        className={`relative flex h-28 flex-col justify-between overflow-hidden bg-gradient-to-br p-4 text-white ${palette}`}
      >
        <div
          className="bg-subtle-grid pointer-events-none absolute inset-0 opacity-35"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-4 -bottom-6 text-7xl font-black tracking-tighter text-white/[0.08] select-none"
          aria-hidden="true"
        >
          {initials}
        </div>

        <div className="relative flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm ring-1 ring-white/20">
            <ShieldCheck className="h-3 w-3 text-emerald-300" strokeWidth={2.3} />
            <span>Protected</span>
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(showItem)}
              aria-label={`Edit progress for ${show}`}
              title={`Edit progress for ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/85 backdrop-blur-sm transition-colors hover:bg-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={() => onRemove(showItem)}
              aria-label={`Remove ${show}`}
              title={`Remove ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/85 backdrop-blur-sm transition-colors hover:bg-rose-500/85 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="relative flex items-end justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
              <Tv className="h-3.5 w-3.5 text-white" strokeWidth={2} />
            </span>
            <h3
              className="truncate text-[15px] font-semibold tracking-tight text-white"
              title={show}
            >
              {show}
            </h3>
          </div>
          {metadata && (
            <span className="shrink-0 rounded-md bg-black/25 px-1.5 py-0.5 text-[10px] font-medium text-white/80">
              {metadata.seasons}S
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Season
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-semibold tracking-tight text-slate-900">
                {season}
                {metadata && (
                  <span className="ml-1 text-xs font-medium text-slate-400">
                    / {metadata.seasons}
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Episode
              </p>
              <p className="tabular-nums mt-0.5 text-xl font-semibold tracking-tight text-slate-900">
                {episode}
                {seasonEpisodeCount !== null && (
                  <span className="ml-1 text-xs font-medium text-slate-400">
                    / {seasonEpisodeCount}
                  </span>
                )}
              </p>
            </div>
          </div>

          {seasonProgressPct !== null && (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-500">
                  Season {season} progress
                </span>
                <span className="tabular-nums font-semibold text-indigo-700">
                  {seasonProgressPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 transition-all duration-300"
                  style={{ width: `${seasonProgressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Watched through{' '}
          <span className="font-semibold text-slate-700">
            S{season} E{episode}
          </span>{' '}
          — later spoilers blocked.
        </p>
      </div>
    </article>
  )
}

export default ShowCard
