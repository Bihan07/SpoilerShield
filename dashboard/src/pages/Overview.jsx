import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  FlaskConical,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldOff,
  Tv,
} from 'lucide-react'
import StatCard from '../components/StatCard'
import ClassificationBadge from '../components/ClassificationBadge'
import ActivityChart from '../components/ActivityChart'
import {
  getActivity,
  getDashboardMeta,
  getSettings,
  isMockMode,
} from '../services/api'
import { getLocalPreferences } from '../services/preferences'

function formatTimestamp(isoString) {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

const TIMELINE_DOT_COLORS = {
  Safe: 'bg-emerald-400 ring-emerald-400/20',
  'Potential Spoiler': 'bg-amber-400 ring-amber-400/20',
  'Major Spoiler': 'bg-rose-400 ring-rose-400/20',
}

function Overview({ onNavigate, onShowsSync }) {
  const [protectedShows, setProtectedShows] = useState([])
  const [activity, setActivity] = useState([])
  const [activityTotal, setActivityTotal] = useState(0)
  const [preferences] = useState(() => getLocalPreferences())
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const { stats } = getDashboardMeta()

  const loadOverviewData = useCallback(
    async (isCancelled = () => false) => {
      try {
        setIsLoading(true)
        setError('')
        const [settingsData, activityData] = await Promise.all([
          getSettings(),
          getActivity(),
        ])

        if (isCancelled()) return
        const shows = Array.isArray(settingsData?.protectedShows)
          ? settingsData.protectedShows
          : []
        const items = Array.isArray(activityData?.activity)
          ? activityData.activity
          : []
        const total =
          typeof activityData?.total === 'number'
            ? activityData.total
            : items.length

        setProtectedShows(shows)
        setActivity(items)
        setActivityTotal(total)
        onShowsSync?.(shows)
      } catch (err) {
        if (isCancelled()) return
        setError(err.message || 'Could not load overview data.')
      } finally {
        if (!isCancelled()) {
          setIsLoading(false)
        }
      }
    },
    [onShowsSync],
  )

  useEffect(() => {
    let cancelled = false
    loadOverviewData(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadOverviewData])

  const protectedShowCount = protectedShows.length
  const isProtectionActive = preferences.protectionEnabled
  const recentActivity = activity.slice(0, 5)

  const liveSpoilersDetected = activity.filter(
    (item) =>
      item.classification === 'Potential Spoiler' ||
      item.classification === 'Major Spoiler',
  ).length

  const spoilersDetectedValue = isMockMode
    ? stats.spoilersDetected
    : liveSpoilersDetected
  const contentAnalyzedValue = isMockMode ? stats.scansToday : activityTotal

  return (
    <div className="space-y-9">
      {/* Welcome */}
      <section className="relative border-b border-white/[0.08] pb-8 sm:pb-10">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/80">
              SpoilerShield
            </div>
            <h2 className="mt-3 font-serif text-3xl font-medium tracking-tight text-slate-100 sm:text-4xl">
              Enjoy the story. Not the spoilers.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">
              {isMockMode
                ? 'Viewing sample dashboard data. Connect the FastAPI backend to load live watchlist and activity records.'
                : 'Monitor your protected watchlist, review analyzed activity, and test posts against the FastAPI backend.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('shows')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.2] hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
                >
                  <Tv className="h-3.5 w-3.5 text-indigo-200" />
                  <span>Manage Shows</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('lab')}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-300/15 px-4 py-2.5 text-xs font-medium text-indigo-100 transition-colors hover:bg-indigo-300/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Detection Lab</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Error Banner with Retry */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadOverviewData()}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Key Metrics Grid */}
      <section
        aria-label="Overview statistics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Protected Shows"
          value={isLoading ? '—' : protectedShowCount}
          description="Active TV shows in your watchlist"
          icon={Tv}
          iconTone="indigo"
        />
        <StatCard
          label="Spoilers Detected"
          value={isLoading ? '—' : spoilersDetectedValue}
          description={
            isMockMode
              ? 'Sample historical total · not live'
              : 'Potential & major spoilers in activity'
          }
          icon={ShieldAlert}
          iconTone="rose"
        />
        <StatCard
          label="Content Analyzed"
          value={isLoading ? '—' : contentAnalyzedValue}
          description={
            isMockMode
              ? 'Sample analyzed count · not live'
              : 'Total records reported by /activity'
          }
          icon={ScanSearch}
          iconTone="violet"
        />
        <StatCard
          label="Protection Status"
          value={isLoading ? '—' : isProtectionActive ? 'Active' : 'Paused'}
          description="Stored in local browser preferences"
          icon={isProtectionActive ? Activity : ShieldOff}
          iconTone={isProtectionActive ? 'emerald' : 'slate'}
        />
      </section>

      {/* Activity Chart */}
      <ActivityChart activity={activity} isMockMode={isMockMode} />

      {/* Recent Activity Timeline */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#1d2028]">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Recent Protection Activity
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {isMockMode
                ? 'Safely truncated sample previews — backend not connected.'
                : 'Latest analyzed records returned by GET /activity.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex w-fit items-center rounded-md bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-400">
              {isLoading ? 'Loading…' : `${recentActivity.length} recent`}
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-200 transition-colors hover:text-indigo-100"
              >
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-5 sm:p-6">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex flex-col gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-white/[0.09]" />
                  <div className="h-2.5 w-40 animate-pulse rounded bg-white/[0.06]" />
                </div>
                <div className="h-6 w-28 animate-pulse rounded-md bg-white/[0.07]" />
              </div>
            ))}
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-200">No recent activity yet</p>
            <p className="mt-1.5 text-xs text-slate-500">
              Analyzed content will appear here once requests hit /analyze.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {recentActivity.map((item) => {
              const hasVisibility =
                item.visibility === 'hidden' || item.visibility === 'revealed'
              const isHidden = item.visibility === 'hidden'
              const dotClass =
                TIMELINE_DOT_COLORS[item.classification] ??
                'bg-slate-400 ring-slate-100'

              return (
                <li
                  key={item.id}
                  className="px-5 py-5 transition-colors duration-150 hover:bg-white/[0.025] sm:px-6"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ring-4 ${dotClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium leading-relaxed text-slate-200 sm:whitespace-normal">
                          {item.preview || item.reason || 'Analyzed content'}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                          <span className="font-medium text-slate-300">
                            {item.show}
                          </span>
                          {item.subreddit && (
                            <span className="text-[11px] font-medium text-slate-400">
                              {item.subreddit}
                            </span>
                          )}
                          {item.contentType && (
                            <span className="capitalize text-slate-500">
                              {item.contentType}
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
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-6 lg:pl-0">
                      <ClassificationBadge
                        classification={item.classification}
                        variant="dark"
                      />
                      {hasVisibility ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ring-1 ${
                            isHidden
                              ? 'bg-white/[0.07] text-slate-300 ring-white/[0.1]'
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
                      ) : item.source ? (
                        <span className="inline-flex items-center rounded-md bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium capitalize text-slate-400">
                          {item.source}
                        </span>
                      ) : null}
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

export default Overview
