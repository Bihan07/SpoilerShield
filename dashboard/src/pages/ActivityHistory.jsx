import { useEffect, useMemo, useState } from 'react'
import {
  Clock,
  Eye,
  EyeOff,
  History,
  Info,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { getActivity, isMockMode } from '../services/api'

const FILTER_OPTIONS = ['All', 'Safe', 'Potential Spoiler', 'Major Spoiler']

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

function ActivityHistory() {
  const [activity, setActivity] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  const loadActivityData = async (isCancelled = () => false) => {
    try {
      setIsLoading(true)
      setError('')
      const data = await getActivity()
      if (isCancelled()) return
      setActivity(Array.isArray(data) ? data : [])
    } catch (err) {
      if (isCancelled()) return
      setError(err.message || 'Could not load activity history.')
    } finally {
      if (!isCancelled()) {
        setIsLoading(false)
      }
    }
  }

  useEffect(() => {
    let cancelled = false
    loadActivityData(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [])

  const filterCounts = useMemo(() => {
    const counts = {
      All: activity.length,
      Safe: 0,
      'Potential Spoiler': 0,
      'Major Spoiler': 0,
    }

    for (const item of activity) {
      if (item.classification in counts) {
        counts[item.classification] += 1
      }
    }

    return counts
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

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <History className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Detection &amp; Activity Log
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Review safely truncated content previews, associated shows,
                classifications, and visibility status.{' '}
                {isMockMode && (
                  <span className="text-slate-600">
                    Currently displaying sample records—live Reddit scanning is not
                    connected yet.
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isMockMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
                <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span>Sample Data</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
              <span>{isLoading ? '—' : `${activity.length} records`}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Filters & Search Toolbar */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      isSelected
                        ? 'bg-indigo-500 text-white'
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
          <div className="relative w-full lg:w-72">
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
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
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Activity List Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Activity Records
          </h3>
          <span className="text-xs text-slate-500">
            {isLoading
              ? 'Loading…'
              : `Showing ${filteredActivity.length} of ${activity.length}`}
          </span>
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
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <History className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <h4 className="mt-4 text-sm font-semibold text-slate-900">
              No activity recorded yet
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Flagged posts and comments will appear here once detection runs.
            </p>
          </div>
        ) : filteredActivity.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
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
                className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredActivity.map((item) => {
              const isHidden = item.visibility === 'hidden'

              return (
                <li
                  key={item.id}
                  className="px-6 py-4 transition-colors duration-150 hover:bg-slate-50/70"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800 sm:whitespace-normal">
                        {item.preview}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {item.show}
                        </span>
                        {item.subreddit && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                            {item.subreddit}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>{formatTimestamp(item.timestamp)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <ClassificationBadge classification={item.classification} />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${
                          isHidden
                            ? 'bg-slate-100 text-slate-700 ring-slate-200'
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
