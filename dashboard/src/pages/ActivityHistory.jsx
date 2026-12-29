import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { getActivity, isMockMode } from '../services/api'

const FILTER_OPTIONS = ['All', 'Safe', 'Potential Spoiler', 'Major Spoiler']

const FILTER_ACTIVE_STYLES = {
  All: 'bg-indigo-300/15 text-indigo-100',
  Safe: 'bg-emerald-400/10 text-emerald-300',
  'Potential Spoiler': 'bg-amber-400/10 text-amber-300',
  'Major Spoiler': 'bg-rose-400/10 text-rose-300',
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

function ActivityHistory() {
  const [activity, setActivity] = useState([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  const loadActivityData = useCallback(async (isCancelled = () => false) => {
    try {
      setIsLoading(true)
      setError('')
      const data = await getActivity()
      if (isCancelled()) return
      const items = Array.isArray(data?.activity) ? data.activity : []
      setActivity(items)
      setTotalRecords(
        typeof data?.total === 'number' ? data.total : items.length,
      )
    } catch (err) {
      if (isCancelled()) return
      setError(err.message || 'Could not load activity history.')
    } finally {
      if (!isCancelled()) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadActivityData(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadActivityData])

  const { filterCounts, hiddenCount, hasAnyVisibility } = useMemo(() => {
    const counts = {
      All: activity.length,
      Safe: 0,
      'Potential Spoiler': 0,
      'Major Spoiler': 0,
    }
    let hidden = 0
    let visibilityPresent = false

    for (const item of activity) {
      if (item.classification in counts) {
        counts[item.classification] += 1
      }
      if (item.visibility === 'hidden' || item.visibility === 'revealed') {
        visibilityPresent = true
        if (item.visibility === 'hidden') {
          hidden += 1
        }
      }
    }

    return {
      filterCounts: counts,
      hiddenCount: hidden,
      hasAnyVisibility: visibilityPresent,
    }
  }, [activity])

  const filteredActivity = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return activity.filter((item) => {
      const matchesClassification =
        activeFilter === 'All' || item.classification === activeFilter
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
    { label: 'Total Records', value: totalRecords, tone: 'text-slate-100' },
    {
      label: 'Major Spoilers',
      value: filterCounts['Major Spoiler'],
      tone: 'text-rose-300',
    },
    {
      label: 'Potential Spoilers',
      value: filterCounts['Potential Spoiler'],
      tone: 'text-amber-300',
    },
    hasAnyVisibility
      ? { label: 'Kept Hidden', value: hiddenCount, tone: 'text-indigo-200' }
      : { label: 'Safe', value: filterCounts.Safe, tone: 'text-emerald-300' },
  ]

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/80">
            Detection log
          </p>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-slate-100 sm:text-3xl">
            Activity history
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Review analyzed content, its classification, and the reason it was
            flagged.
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
        className="grid grid-cols-2 gap-y-5 border-b border-white/[0.08] pb-7 sm:grid-cols-4"
      >
        {summaryItems.map((metric) => (
          <div
            key={metric.label}
            className="border-l border-white/[0.08] pl-4 first:border-l-0 first:pl-0"
          >
            <p className="text-[11px] font-medium text-slate-500">
              {metric.label}
            </p>
            <p
              className={`tabular-nums mt-1 text-2xl font-medium tracking-tight ${metric.tone}`}
            >
              {isLoading ? '—' : metric.value}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-white/[0.08] bg-[#1d2028] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div
            role="group"
            aria-label="Filter activity by classification"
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
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? FILTER_ACTIVE_STYLES[filter]
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`tabular-nums text-[10px] ${
                      isSelected
                        ? 'text-current opacity-75'
                        : 'text-slate-500'
                    }`}
                  >
                    {isLoading ? '–' : filterCounts[filter]}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="relative w-full xl:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search show or subreddit..."
              aria-label="Search activity by show name or subreddit"
              disabled={isLoading}
              className="w-full rounded-lg border border-white/[0.1] bg-white/[0.03] py-3 pr-9 pl-10 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-indigo-300/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-indigo-300/10 disabled:opacity-50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-500 transition-colors hover:bg-white/[0.08] hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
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
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#1d2028]">
        <div className="flex flex-col gap-2 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h3 className="text-sm font-medium text-slate-100">
            Activity Records
          </h3>
          <div className="flex items-center gap-3">
            <span className="tabular-nums text-xs text-slate-400">
              {isLoading
                ? 'Loading…'
                : `Showing ${filteredActivity.length} of ${totalRecords}`}
            </span>
            {hasActiveFilters && !isLoading && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-indigo-200 transition-colors hover:text-indigo-100"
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
                className="flex flex-col gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between"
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
            <h4 className="text-sm font-medium text-slate-100">
              No activity recorded yet
            </h4>
            <p className="mt-2 text-xs text-slate-500">
              Analyzed posts and comments will appear here once detection runs.
            </p>
          </div>
        ) : filteredActivity.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h4 className="text-sm font-medium text-slate-100">
              No matching activity found
            </h4>
            <p className="mt-2 text-xs text-slate-500">
              Try changing the classification filter or searching a different show or
              subreddit.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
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
                      <p className="text-sm font-medium leading-relaxed text-slate-200">
                        {item.preview || 'No text preview available.'}
                      </p>

                      {item.reason && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-400">
                          {item.reason}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-300">
                          {item.show}
                        </span>
                        {item.subreddit && (
                          <span className="text-[11px] font-medium text-slate-400">
                            {item.subreddit}
                          </span>
                        )}
                        {item.contentType && (
                          <span className="rounded-md bg-indigo-300/10 px-2 py-1 text-[11px] font-medium capitalize text-indigo-200">
                            {item.contentType}
                          </span>
                        )}
                        {item.source && (
                          <span className="rounded-md bg-white/[0.05] px-2 py-1 text-[11px] font-medium capitalize text-slate-400">
                            {item.source}
                          </span>
                        )}
                        {item.timestamp && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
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
                        <span className="tabular-nums inline-flex items-center rounded-md bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                          {confidencePct}
                        </span>
                      )}

                      {hasVisibility && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium ring-1 ${
                            isHidden
                              ? 'bg-indigo-300/10 text-indigo-200 ring-indigo-300/15'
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
    </div>
  )
}

export default ActivityHistory
