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
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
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
import {
  getLocalPreferences,
  normalizeSensitivity,
} from '../services/preferences'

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

function formatSensitivity(value) {
  const normalized = normalizeSensitivity(value)
  if (normalized === 'low') return 'Low'
  if (normalized === 'high') return 'High'
  return 'Medium'
}

const TIMELINE_DOT_COLORS = {
  Safe: 'bg-emerald-500 ring-emerald-100',
  'Potential Spoiler': 'bg-amber-400 ring-amber-100',
  'Major Spoiler': 'bg-rose-500 ring-rose-100',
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
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="shadow-card relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
        <div
          className="pointer-events-none absolute -top-20 -right-16 h-52 w-52 rounded-full bg-indigo-100/50 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
              <span>SpoilerShield Control Center</span>
            </div>
            <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Enjoy the story. Not the spoilers.
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              {isMockMode
                ? 'Viewing sample dashboard data. Connect the FastAPI backend to load live watchlist and activity records.'
                : 'Monitor your protected watchlist, review analyzed activity, and test posts against the FastAPI backend.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('shows')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:border-slate-300 hover:bg-slate-50"
                >
                  <Tv className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Manage Shows</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('lab')}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700"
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
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadOverviewData()}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Key Metrics Grid */}
      <section
        aria-label="Overview statistics"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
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

      {/* Analytics Row: Activity Chart + Protection Posture */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ActivityChart activity={activity} isMockMode={isMockMode} />
        </div>

        {/* Protection Posture Summary Card */}
        <section className="shadow-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6">
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                    isProtectionActive
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/70'
                      : 'bg-slate-100 text-slate-500 ring-slate-200'
                  }`}
                >
                  {isProtectionActive ? (
                    <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                  ) : (
                    <ShieldOff className="h-[18px] w-[18px]" strokeWidth={2} />
                  )}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Protection Posture
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Local browser preferences
                  </p>
                </div>
              </div>
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Master Protection</dt>
                <dd
                  className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${
                    isProtectionActive
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                      : 'bg-slate-100 text-slate-600 ring-slate-200'
                  }`}
                >
                  {isProtectionActive ? 'Enabled' : 'Paused'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Sensitivity</dt>
                <dd className="font-semibold text-slate-900">
                  {formatSensitivity(preferences.sensitivity)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Reddit Guard</dt>
                <dd className="font-semibold text-slate-900">
                  {preferences.redditEnabled ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Blur Potential Spoilers</dt>
                <dd className="font-semibold text-slate-900">
                  {preferences.blurPotentialSpoilers ? 'On' : 'Off'}
                </dd>
              </div>
            </dl>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Configure Settings</span>
            </button>
          )}
        </section>
      </div>

      {/* Recent Activity Timeline */}
      <section className="shadow-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Protection Activity
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {isMockMode
                ? 'Safely truncated sample previews — backend not connected.'
                : 'Latest analyzed records returned by GET /activity.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              {isLoading ? 'Loading…' : `${recentActivity.length} recent`}
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 transition-colors hover:text-indigo-900"
              >
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-slate-200/80" />
                  <div className="h-2.5 w-40 animate-pulse rounded bg-slate-200/60" />
                </div>
                <div className="h-6 w-28 animate-pulse rounded-full bg-slate-200/70" />
              </div>
            ))}
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No recent activity yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Analyzed content will appear here once requests hit /analyze.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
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
                  className="px-6 py-4 transition-colors duration-150 hover:bg-slate-50/80"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${dotClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800 sm:whitespace-normal">
                          {item.preview || item.reason || 'Analyzed content'}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">
                            {item.show}
                          </span>
                          {item.subreddit && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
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
                      <ClassificationBadge classification={item.classification} />
                      {hasVisibility ? (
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
                      ) : item.source ? (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium capitalize text-slate-600 ring-1 ring-slate-200/80">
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
