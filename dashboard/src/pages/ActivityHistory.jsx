import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Clock,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { getActivity, getStats, isMockMode } from '../services/api'

const FILTER_OPTIONS = [
  'All',
  'Safe',
  'Potential Spoiler',
  'Major Spoiler',
  'Unconfirmed',
]

const FILTER_ACTIVE_STYLES = {
  All: 'bg-[#FEFE2F] text-black',
  Safe: 'bg-emerald-400/10 text-emerald-300',
  'Potential Spoiler': 'bg-amber-400/10 text-amber-300',
  'Major Spoiler': 'bg-rose-400/10 text-rose-300',
  Unconfirmed: 'bg-white/[0.08] text-[#e4e4e4]',
}

const SEVERITY_ACCENTS = {
  Safe: 'bg-emerald-400',
  'Potential Spoiler': 'bg-amber-400',
  'Major Spoiler': 'bg-rose-400',
}

function formatTimestamp(isoString) {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatConfidencePercent(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const normalized = value <= 1 ? value * 100 : value
  return `${Math.round(Math.max(0, Math.min(100, normalized)))}%`
}

function getOriginLabel(origin) {
  if (origin === 'reddit') return 'Reddit'
  if (origin === 'detection_lab') return 'Detection Lab'
  if (origin === 'legacy') return 'Legacy'
  return origin || 'Origin unavailable'
}

function ActivityHistory({ userId }) {
  const [activity, setActivity] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [stats, setStats] = useState(null)
  const [isLoadingStats, setIsLoadingStats] = useState(true)
  const [statsError, setStatsError] = useState('')
  const [nextCursor, setNextCursor] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [paginationSupported, setPaginationSupported] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const requestGenerationRef = useRef(0)
  const loadMoreInFlightRef = useRef(false)

  const loadActivityData = useCallback(async (isCancelled = () => false) => {
    const requestId = ++requestGenerationRef.current
    try {
      setIsLoading(true)
      setError('')
      setActivity([])
      setNextCursor(null)
      setHasMore(false)
      setPaginationSupported(false)
      setIsLoadingMore(false)
      loadMoreInFlightRef.current = false
      setLoadMoreError('')
      const data = await getActivity({ userId })
      if (isCancelled() || requestId !== requestGenerationRef.current) return
      const items = Array.isArray(data?.activity) ? data.activity : []
      setActivity(items)
      setNextCursor(data?.nextCursor ?? null)
      setHasMore(data?.hasMore === true && data?.nextCursor !== null)
      setPaginationSupported(data?.paginationSupported === true)
    } catch (err) {
      if (isCancelled() || requestId !== requestGenerationRef.current) return
      setError(err.message || 'Could not load activity history.')
    } finally {
      if (!isCancelled() && requestId === requestGenerationRef.current) {
        setIsLoading(false)
      }
    }
  }, [userId])

  const loadStats = useCallback(async (isCancelled = () => false) => {
    try {
      setIsLoadingStats(true)
      setStatsError('')
      const data = await getStats(userId)
      if (isCancelled()) return
      setStats(data)
    } catch (err) {
      if (isCancelled()) return
      setStats(null)
      setStatsError(err.message || 'Could not load lifetime Reddit statistics.')
    } finally {
      if (!isCancelled()) {
        setIsLoadingStats(false)
      }
    }
  }, [userId])

  useEffect(() => {
    let cancelled = false
    loadActivityData(() => cancelled)
    return () => {
      cancelled = true
      requestGenerationRef.current += 1
    }
  }, [loadActivityData])

  useEffect(() => {
    let cancelled = false
    loadStats(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadStats])

  const handleLoadMore = useCallback(async () => {
    if (
      !hasMore ||
      nextCursor === null ||
      loadMoreInFlightRef.current
    ) {
      return
    }

    const requestId = requestGenerationRef.current
    loadMoreInFlightRef.current = true
    try {
      setIsLoadingMore(true)
      setLoadMoreError('')
      const data = await getActivity({ cursor: nextCursor, userId })
      if (requestId !== requestGenerationRef.current) return

      const items = Array.isArray(data?.activity) ? data.activity : []
      setActivity((current) => {
        const seenIds = new Set(current.map((item) => item.id))
        const newItems = items.filter((item) => {
          if (seenIds.has(item.id)) return false
          seenIds.add(item.id)
          return true
        })
        return [...current, ...newItems]
      })
      setNextCursor(data?.nextCursor ?? null)
      setHasMore(data?.hasMore === true && data?.nextCursor !== null)
      setPaginationSupported(data?.paginationSupported === true)
    } catch (err) {
      if (requestId !== requestGenerationRef.current) return
      setLoadMoreError(err.message || 'Could not load more activity records.')
    } finally {
      if (requestId === requestGenerationRef.current) {
        loadMoreInFlightRef.current = false
        setIsLoadingMore(false)
      }
    }
  }, [hasMore, nextCursor, userId])

  const { filterCounts } = useMemo(() => {
    const counts = {
      All: activity.length,
      Safe: 0,
      'Potential Spoiler': 0,
      'Major Spoiler': 0,
      Unconfirmed: 0,
    }
    const confirmationAvailable =
      !isMockMode &&
      activity.every((item) => typeof item.isConfirmed === 'boolean')

    for (const item of activity) {
      if (
        confirmationAvailable &&
        item.isConfirmed === true &&
        ['Safe', 'Potential Spoiler', 'Major Spoiler'].includes(
          item.classification,
        )
      ) {
        counts[item.classification] += 1
      }
      if (confirmationAvailable && item.isConfirmed === false) {
        counts.Unconfirmed += 1
      }
    }

    if (!confirmationAvailable) {
      counts.Safe = null
      counts['Potential Spoiler'] = null
      counts['Major Spoiler'] = null
      counts.Unconfirmed = null
    }

    return { filterCounts: counts }
  }, [activity])

  const filteredActivity = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return activity.filter((item) => {
      const matchesClassification =
        activeFilter === 'All' ||
        (activeFilter === 'Unconfirmed'
          ? item.isConfirmed === false
          : item.classification === activeFilter)
      if (!matchesClassification) return false

      if (!query) return true
      const showMatch = item.show?.toLowerCase().includes(query)
      const subredditMatch = item.subreddit?.toLowerCase().includes(query)
      return Boolean(showMatch || subredditMatch)
    })
  }, [activity, activeFilter, searchQuery])

  const hasActiveFilters = activeFilter !== 'All' || searchQuery.trim().length > 0

  const handleResetFilters = () => {
    setActiveFilter('All')
    setSearchQuery('')
  }

  const summaryItems = [
    {
      label: 'Content Analysed',
      value: stats?.contentAnalysed ?? null,
      isLoading: isLoadingStats,
      tone: 'text-white',
    },
    {
      label: 'Spoilers Detected',
      value: stats?.spoilersDetected ?? null,
      isLoading: isLoadingStats,
      tone: 'text-rose-300',
    },
    {
      label: 'Confirmed Safe',
      value: stats?.safe ?? null,
      isLoading: isLoadingStats,
      tone: 'text-emerald-300',
    },
    {
      label: 'Confirmed Potential',
      value: stats?.potentialSpoilers ?? null,
      isLoading: isLoadingStats,
      tone: 'text-amber-300',
    },
    {
      label: 'Confirmed Major',
      value: stats?.majorSpoilers ?? null,
      isLoading: isLoadingStats,
      tone: 'text-rose-300',
    },
  ]

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-4 border-b border-[#292929] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-xl font-bold tracking-tight text-[#FEFE2F] sm:text-[22px]">
            DETECTION LOG
          </h2>
          <p className="mt-1 text-[10px] leading-relaxed text-[#b8b8b8]">
            Review analyzed content, its classification, and the reason it was
            flagged.
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-[#8a8a8a]">
            Lifetime Reddit statistics come from the backend; loaded activity
            records may also include Detection Lab and legacy entries.
          </p>
        </div>

        {isMockMode && (
          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-md bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sample data</span>
          </span>
        )}
      </section>

      <section
        aria-label="Activity summary"
        className="grid grid-cols-2 gap-4 rounded-lg border border-[#292929] bg-[#111111] p-4 sm:grid-cols-3 lg:grid-cols-5"
      >
        {summaryItems.map((metric) => (
          <div
            key={metric.label}
            className="min-w-0"
          >
            <p className="text-[11px] font-medium text-[#8a8a8a]">
              {metric.label}
            </p>
            <p
              className={`tabular-nums mt-1 text-2xl font-medium tracking-tight ${metric.tone}`}
            >
              {metric.isLoading
                ? '—'
                : metric.value === null
                  ? 'Unavailable'
                  : metric.value}
            </p>
          </div>
        ))}
      </section>

      {statsError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{statsError}</span>
          <button
            type="button"
            onClick={() => loadStats()}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14] focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry statistics</span>
          </button>
        </div>
      )}

      <section className="rounded-lg border border-[#292929] bg-[#111111] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div
            role="group"
            aria-label="Filter activity by classification and confirmation"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((filter) => {
              const isSelected = activeFilter === filter
              return (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={isLoading}
                  onClick={() => setActiveFilter(filter)}
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? FILTER_ACTIVE_STYLES[filter]
                      : 'text-[#b8b8b8] hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`tabular-nums text-[10px] ${
                      isSelected
                        ? 'text-current opacity-75'
                        : 'text-[#8a8a8a]'
                    }`}
                  >
                    {isLoading
                      ? '–'
                      : filterCounts[filter] === null
                        ? '—'
                        : filterCounts[filter]}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="relative w-full xl:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search show or subreddit..."
              aria-label="Search activity by show name or subreddit"
              disabled={isLoading}
              className="w-full rounded-lg border border-[#292929] bg-[#080808] py-3 pr-9 pl-10 text-sm text-white placeholder:text-[#777777] transition-colors focus:border-[#FEFE2F]/70 focus:outline-none focus:ring-2 focus:ring-[#FEFE2F]/15 disabled:opacity-50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#8a8a8a] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-[#8a8a8a]">
          Search and classification filters apply to loaded records. Load older
          pages to include more of the history.
        </p>
      </section>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadActivityData()}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14] focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-lg border border-[#292929] bg-[#111111]">
        <div className="flex flex-col gap-2 border-b border-[#292929] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h3 className="text-sm font-semibold text-white">
            Activity Records
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular-nums text-xs text-[#b8b8b8]">
              {isLoading
                ? 'Loading…'
                : `Showing ${filteredActivity.length} of ${activity.length} loaded`}
            </span>
            <button
              type="button"
              onClick={() => loadActivityData()}
              disabled={isLoading}
              aria-label="Refresh activity history"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#333333] bg-[#181818] px-2.5 py-1.5 text-xs font-medium text-[#d0d0d0] transition-colors hover:bg-[#222222] hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            {hasActiveFilters && !isLoading && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-[#FEFE2F] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-5 sm:p-6">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex flex-col gap-2 rounded-lg border border-[#292929] bg-[#080808] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-white/[0.09]" />
                  <div className="h-2.5 w-48 animate-pulse rounded bg-white/[0.06]" />
                </div>
                <div className="h-6 w-28 animate-pulse rounded-md bg-white/[0.07]" />
              </div>
            ))}
          </div>
        ) : activity.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h4 className="text-sm font-semibold text-white">
              No activity recorded yet
            </h4>
            <p className="mt-2 text-xs text-[#8a8a8a]">
              Analyzed posts and comments will appear here once detection runs.
            </p>
          </div>
        ) : filteredActivity.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h4 className="text-sm font-semibold text-white">
              No matching activity found
            </h4>
            <p className="mt-2 text-xs text-[#8a8a8a]">
              Try changing the classification filter or searching a different show or
              subreddit.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 rounded-lg border border-[#333333] bg-[#181818] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#222222] focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#292929]">
            {filteredActivity.map((item) => {
              const hasVisibility =
                item.visibility === 'hidden' || item.visibility === 'revealed'
              const isHidden = item.visibility === 'hidden'
              const confidencePct = formatConfidencePercent(item.confidence)
              const accentClass =
                SEVERITY_ACCENTS[item.classification] ?? 'bg-slate-300'

              return (
                <li
                  key={item.id}
                  className="group relative px-5 py-5 transition-colors duration-150 hover:bg-white/[0.025] sm:px-6"
                >
                  <span
                    className={`absolute inset-y-4 left-0 w-0.5 opacity-80 transition-opacity group-hover:opacity-100 ${accentClass}`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 pl-1">
                      <p className="text-sm font-medium leading-relaxed text-[#e4e4e4]">
                        {item.preview || 'No text preview available.'}
                      </p>

                      {item.reason && (
                        <p className="mt-2 text-xs leading-relaxed text-[#b8b8b8]">
                          {item.reason}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#8a8a8a]">
                        <span className="font-medium text-white">
                          {item.show}
                        </span>
                        {item.subreddit && (
                          <span className="text-[11px] font-medium text-[#b8b8b8]">
                            {item.subreddit}
                          </span>
                        )}
                        {item.contentType && (
                          <span className="rounded-md border border-[#333333] bg-[#181818] px-2 py-1 text-[11px] font-medium capitalize text-[#b8b8b8]">
                            {item.contentType}
                          </span>
                        )}
                        <span className="rounded-md border border-[#333333] bg-[#181818] px-2 py-1 text-[11px] font-medium text-[#b8b8b8]">
                          {getOriginLabel(item.origin)}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                            item.isConfirmed === true
                              ? 'border-emerald-300/20 bg-emerald-400/[0.06] text-emerald-300'
                              : item.isConfirmed === false
                                ? 'border-amber-300/20 bg-amber-400/[0.06] text-amber-300'
                                : 'border-[#333333] bg-[#181818] text-[#8a8a8a]'
                          }`}
                        >
                          {item.isConfirmed === true
                            ? 'Confirmed'
                            : item.isConfirmed === false
                              ? 'Unconfirmed'
                              : 'Confirmation unavailable'}
                        </span>
                        {item.source && (
                          <span
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                              item.source === 'fallback'
                                ? 'border-amber-300/20 bg-amber-400/[0.06] text-amber-300'
                                : 'border-[#333333] bg-[#181818] text-[#b8b8b8]'
                            }`}
                          >
                            {item.source === 'fallback'
                              ? 'Fallback record'
                              : item.source}
                          </span>
                        )}
                        {item.timestamp && (
                          <span className="inline-flex items-center gap-1 text-[#b8b8b8]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>{formatTimestamp(item.timestamp)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-1 lg:pl-0">
                      <ClassificationBadge
                        classification={item.classification}
                        variant="dark"
                      />

                      {confidencePct && (
                        <span className="tabular-nums inline-flex items-center rounded-md border border-[#333333] bg-[#181818] px-2.5 py-1 text-[11px] font-medium text-[#d0d0d0]">
                          {confidencePct}
                        </span>
                      )}

                      {hasVisibility && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium ring-1 ${
                            isHidden
                              ? 'bg-white/[0.05] text-[#d0d0d0] ring-white/[0.1]'
                              : 'bg-transparent text-slate-500 ring-white/[0.08]'
                          }`}
                        >
                          {isHidden ? (
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{isHidden ? 'Hidden' : 'Revealed'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {!isLoading && activity.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          {loadMoreError && (
            <div
              role="alert"
              className="flex w-full flex-col gap-3 rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{loadMoreError}</span>
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14] focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}
          {hasMore ? (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="inline-flex min-w-36 items-center justify-center gap-2 rounded-md border border-[#333333] bg-[#181818] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#222222] focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoadingMore && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{isLoadingMore ? 'Loading…' : 'Load More'}</span>
            </button>
          ) : paginationSupported ? (
            <p className="text-[11px] text-[#8a8a8a]">
              All activity records are loaded.
            </p>
          ) : (
            <p className="text-[11px] text-amber-300">
              This backend does not support loading additional activity pages.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default ActivityHistory
