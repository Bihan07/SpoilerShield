import { Pencil, Trash2 } from 'lucide-react'
import ShowPoster from './ShowPoster'
import { getEpisodeCount, getShowMetadata } from '../data/showCatalog'

function ShowCard({ showItem, onEdit, onRemove }) {
  const { show, season, episode } = showItem
  const metadata = getShowMetadata(show)
  const seasonEpisodeCount = getEpisodeCount(show, season)

  const seasonProgressPct =
    seasonEpisodeCount && seasonEpisodeCount > 0
      ? Math.min(100, Math.round((episode / seasonEpisodeCount) * 100))
      : null

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#111111] transition-colors duration-200 hover:border-[#484848]">
      <div className="p-3 sm:p-4">
        <ShowPoster show={show} className="rounded-md" />
      </div>

      <div className="flex flex-1 flex-col px-4 pb-4 sm:px-5 sm:pb-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              className="truncate text-sm font-semibold tracking-tight text-white sm:text-base"
              title={show}
            >
              {show}
            </h3>
            {metadata && (
              <p className="mt-1 text-[11px] text-[#8a8a8a]">
                {metadata.seasons} {metadata.seasons === 1 ? 'season' : 'seasons'}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onEdit(showItem)}
              aria-label={`Edit progress for ${show}`}
              title={`Edit progress for ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#b8b8b8] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
            >
              <Pencil className="h-4 w-4" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => onRemove(showItem)}
              aria-label={`Remove ${show}`}
              title={`Remove ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8a8a8a] transition-colors hover:bg-rose-400/10 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="mt-4 border-t border-[#292929] pt-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#8a8a8a]">
            Latest watched
          </p>
          <p className="tabular-nums mt-1 text-lg font-semibold tracking-tight text-white">
            Season {season}, Episode {episode}
          </p>
          {seasonProgressPct !== null && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="font-medium text-[#8a8a8a]">
                  Season {season}
                </span>
                <span className="tabular-nums font-medium text-[#FEFE2F]">
                  {seasonProgressPct}%
                </span>
              </div>
              <div
                className="h-1 w-full overflow-hidden rounded-full bg-white/[0.1]"
                role="progressbar"
                aria-label={`${show} season ${season} progress`}
                aria-valuenow={seasonProgressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-[#FEFE2F] transition-all duration-300"
                  style={{ width: `${seasonProgressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

export default ShowCard
