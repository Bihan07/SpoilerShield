import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock,
  Eye,
  EyeOff,
  History,
  Info,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { getActivity, isMockMode } from '../services/api'

const FILTER_OPTIONS = ['All', 'Safe', 'Potential Spoiler', 'Major Spoiler']

const SEVERITY_ACCENTS = {
  Safe: 'bg-emerald-500',
  'Potential Spoiler': 'bg-amber-400',
  'Major Spoiler': 'bg-rose-500',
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
    { label: 'Total Records', value: totalRecords, tone: 'text-slate-900' },
    {
      label: 'Major Spoilers',
      value: filterCounts['Major Spoiler'],
      tone: 'text-rose-600',
    },
    {
      label: 'Potential Spoilers',
      value: filterCounts['Potential Spoiler'],
      tone: 'text-amber-600',
    },
    hasAnyVisibility
      ? { label: 'Kept Hidden', value: hiddenCount, tone: 'text-indigo-700' }
      : { label: 'Safe', value: filterCounts.Safe, tone: 'text-emerald-600' },
  ]

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-700 ring-1 ring-indigo-200/70">
              <History className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Detection &amp; Activity Log
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Review analyzed content previews, classifications, reasons, and
                confidence scores.{' '}
                {isMockMode && (
                  <span className="text-slate-600">
                    Currently displaying sample records—backend is not connected.
                  </span>
                )}
              </p>
            </div>
          </div>

          {isMockMode && (
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" strokeWidth={2} />
              <span>Sample Data</span>
            </span>
          )}
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4">
          {summaryItems.map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5"
            >
              <p className="text-[11px] font-medium text-slate-500">
                {metric.label}
              </p>
              <p
                className={`tabular-nums mt-0.5 text-xl font-semibold tracking-tight ${metric.tone}`}
              >
                {isLoading ? '—' : metric.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Filters & Search Toolbar */}
      <section className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Classification Filter Pills */}
          <div
            role="group"
            aria-label="Filter activity by classification"
            className="flex flex-wrap items-center gap-2"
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-60 ${
                    isSelected
                      ? 'bg-gradient-to-r from-indigo-700 to-violet-600 text-white shadow-sm shadow-indigo-600/15'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-500'
                    }`}
                  >
                    {isLoading ? '–' : filterCounts[filter]}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-76">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search show or subreddit..."
              aria-label="Search activity by show name or subreddit"
              disabled={isLoading}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600"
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
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadActivityData()}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Activity Timeline / List Card */}
      <section className="shadow-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Activity Records
          </h3>
          <div className="flex items-center gap-3">
            <span className="tabular-nums text-xs text-slate-500">
              {isLoading
                ? 'Loading…'
                : `Showing ${filteredActivity.length} of ${totalRecords}`}
            </span>
            {hasActiveFilters && !isLoading && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-semibold text-indigo-700 transition-colors hover:text-indigo-900"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-slate-200/80" />
                  <div className="h-2.5 w-48 animate-pulse rounded bg-slate-200/60" />
                </div>
                <div className="h-6 w-28 animate-pulse rounded-full bg-slate-200/70" />
              </div>
            ))}
          </div>
        ) : activity.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <History className="h-7 w-7" strokeWidth={1.8} />
            </div>
            <h4 className="mt-4 text-sm font-semibold text-slate-900">
              No activity recorded yet
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Analyzed posts and comments will appear here once detection runs.
            </p>
          </div>
        ) : filteredActivity.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Search className="h-5 w-5" />
            </div>
            <h4 className="mt-4 text-sm font-semibold text-slate-900">
              No matching activity found
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Try changing the classification filter or searching a different show or
              subreddit.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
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
                  className="group relative px-6 py-4.5 transition-colors duration-150 hover:bg-slate-50/80"
                >
                  <span
                    className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full opacity-75 transition-opacity group-hover:opacity-100 ${accentClass}`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 pl-1">
                      <p className="truncate text-sm font-medium leading-relaxed text-slate-800 sm:whitespace-normal">
                        {item.preview || 'No text preview available.'}
                      </p>

                      {item.reason && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {item.reason}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {item.show}
                        </span>
                        {item.subreddit && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/60">
                            {item.subreddit}
                          </span>
                        )}
                        {item.contentType && (
                          <span className="rounded-md bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700 ring-1 ring-indigo-100">
                            {item.contentType}
                          </span>
                        )}
                        {item.source && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-violet-50/70 px-2 py-0.5 text-[11px] font-medium capitalize text-violet-700 ring-1 ring-violet-100">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>{item.source}</span>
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
                      <ClassificationBadge classification={item.classification} />

                      {confidencePct && (
                        <span className="tabular-nums inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/80">
                          {confidencePct}
                        </span>
                      )}

                      {hasVisibility && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                            isHidden
                              ? 'bg-indigo-50/70 text-indigo-800 ring-indigo-200/80'
                              : 'bg-white text-slate-500 ring-slate-200/80'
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
