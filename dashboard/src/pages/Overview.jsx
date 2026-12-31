import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Clapperboard,
  Clock,
  Eye,
  EyeOff,
  FlaskConical,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Ticket,
  Tv,
} from 'lucide-react'
import StatCard from '../components/StatCard'
import ClassificationBadge from '../components/ClassificationBadge'
import ActivityChart from '../components/ActivityChart'
import ExtensionConnection from '../components/ExtensionConnection'
import { getActivity, getSettings, getStats, isMockMode } from '../services/api'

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

function Overview({ onNavigate, onShowsSync, preferences, userId }) {
  const [protectedShows, setProtectedShows] = useState([])
  const [activity, setActivity] = useState([])
  const [stats, setStats] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isStatsLoading, setIsStatsLoading] = useState(true)
  const [error, setError] = useState('')
  const [statsError, setStatsError] = useState('')

  const loadStats = useCallback(async (isCancelled = () => false) => {
    try {
      setIsStatsLoading(true)
      setStatsError('')
      const statsData = await getStats(userId)
      if (isCancelled()) return
      setStats(statsData)
    } catch (err) {
      if (isCancelled()) return
      setStats(null)
      setStatsError(err.message || 'Could not load dashboard statistics.')
    } finally {
      if (!isCancelled()) {
        setIsStatsLoading(false)
      }
    }
  }, [userId])

  const loadOverviewData = useCallback(
    async (isCancelled = () => false) => {
      try {
        setIsLoading(true)
        setError('')
        const [settingsData, activityData] = await Promise.all([
          getSettings(userId),
          getActivity({ origin: 'reddit', userId }),
        ])

        if (isCancelled()) return
        const shows = Array.isArray(settingsData?.protectedShows)
          ? settingsData.protectedShows
          : []
        const items = Array.isArray(activityData?.activity)
          ? activityData.activity
          : []

        setProtectedShows(shows)
        setActivity(items)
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
    [onShowsSync, userId],
  )

  useEffect(() => {
    let cancelled = false
    loadOverviewData(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadOverviewData])

  useEffect(() => {
    let cancelled = false
    loadStats(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadStats])

  const protectedShowCount = protectedShows.length
  const isProtectionActive = preferences.protectionEnabled
  const recentActivity = activity.slice(0, 5)
  const overviewError = error || statsError
  const statsUnavailableDescription = isStatsLoading
    ? 'Loading lifetime statistics'
    : statsError
      ? 'Statistics unavailable'
      : !stats
        ? 'Unavailable in sample mode'
        : null

  return (
    <div className="overview-page space-y-3">
      <section className="overflow-hidden rounded-lg border border-[#393916] bg-[#111108]">
        <div
          className="h-2"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #FEFE2F 0 14px, #151515 14px 28px)',
          }}
          aria-hidden="true"
        />
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-[48px_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5 sm:py-4">
          <Clapperboard
            className="h-11 w-11 text-[#FEFE2F] sm:h-12 sm:w-12"
            strokeWidth={2}
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#FEFE2F]">
              NOW SHOWING • NO SPOILER LEAKS TONIGHT
            </p>
            <h2 className="mt-1 text-xl font-bold leading-tight tracking-tight text-white sm:text-[21px]">
              Enjoy the story.{' '}
              <span className="text-[#FEFE2F]">Not the spoilers.</span>
            </h2>
            <p className="mt-1 max-w-xl text-[10px] leading-relaxed text-[#b8b8b8] sm:text-[11px]">
              {isMockMode
                ? 'Monitor your protected watchlist, review sample activity, and test posts.'
                : 'Monitor your protected watchlist, review analyzed activity, and test posts.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 sm:justify-end">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('shows')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#4a4a3c] bg-[#111111] px-3 py-2 text-[10px] font-semibold text-white transition-colors hover:border-[#FEFE2F]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
                >
                  <Tv className="h-3.5 w-3.5 text-[#FEFE2F]" aria-hidden="true" />
                  <span>Manage Shows</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('lab')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#FEFE2F] px-3 py-2 text-[10px] font-bold text-black transition-colors hover:bg-[#f1f12b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Detection Lab</span>
                </button>
              </>
            )}
          </div>
        </div>
        <div
          className="h-2"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #FEFE2F 0 14px, #151515 14px 28px)',
          }}
          aria-hidden="true"
        />
      </section>

      {overviewError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-md border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{overviewError}</span>
          <button
            type="button"
            onClick={() => {
              loadOverviewData()
              loadStats()
            }}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <section
        aria-label="Statistics and activity"
        className="grid gap-3 md:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]"
      >
        <div
          aria-label="Overview statistics"
          className="grid grid-cols-2 grid-rows-2 gap-3"
        >
          <StatCard
            label="Protected Shows"
            value={isLoading ? '—' : protectedShowCount}
            description="Active TV shows in your watchlist"
            icon={Tv}
          />
          <StatCard
            label="Spoilers Detected"
            value={isStatsLoading ? '—' : stats?.spoilersDetected ?? '—'}
            description={
              statsUnavailableDescription ??
              'Unique confirmed potential and major Reddit spoilers'
            }
            icon={Ticket}
          />
          <StatCard
            label="Content Analyzed"
            value={isStatsLoading ? '—' : stats?.contentAnalysed ?? '—'}
            description={
              statsUnavailableDescription ??
              'Lifetime unique Reddit posts and comments'
            }
            icon={ScanSearch}
          />
          <StatCard
            label="Protection Status"
            value={
              isLoading ? '—' : isProtectionActive ? 'ACTIVE' : 'PAUSED'
            }
            description="Stored in local browser preferences"
            icon={isProtectionActive ? ShieldCheck : ShieldOff}
          />
        </div>

        <ActivityChart
          dailyCounts={stats?.redditActivityByWeekday ?? null}
          isLoading={isStatsLoading}
        />
      </section>

      <section className="flex min-h-[220px] flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#111111]">
        <div className="flex items-center justify-between gap-3 border-b border-[#292929] px-4 py-3 sm:px-5">
          <div>
            <h3 className="text-sm font-bold text-white">
              Recent Protection Activity
            </h3>
            <p className="mt-0.5 text-[10px] text-[#a7a7a7]">
              {isMockMode
                ? 'Sample records returned by GET /activity.'
                : 'Latest analyzed records.'}
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#FEFE2F] underline-offset-2 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="flex flex-1 flex-col justify-center gap-3 p-5">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-10 animate-pulse rounded-md bg-white/[0.04]"
              />
            ))}
          </div>
        ) : recentActivity.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
            <Ticket
              className="mb-3 h-7 w-7 text-[#FEFE2F]"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <p className="text-xs font-bold text-white">No recent activity yet</p>
            <p className="mt-1 text-[10px] text-[#a7a7a7]">
              Analyzed content will appear here once requests hit /analyze.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#242424]">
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
                  className="px-4 py-3 transition-colors duration-150 hover:bg-white/[0.025] sm:px-5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ring-4 ${dotClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium leading-relaxed text-[#ededed] sm:whitespace-normal">
                          {item.preview || item.reason || 'Analyzed content'}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#999999]">
                          <span className="font-medium text-[#d0d0d0]">
                            {item.show}
                          </span>
                          {item.subreddit && <span>{item.subreddit}</span>}
                          {item.contentType && (
                            <span className="capitalize">{item.contentType}</span>
                          )}
                          {item.timestamp && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span>{formatTimestamp(item.timestamp)}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-5 sm:pl-0">
                      <ClassificationBadge
                        classification={item.classification}
                        variant="dark"
                      />
                      {hasVisibility ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium ring-1 ${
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
                        <span className="inline-flex items-center rounded-md bg-white/[0.06] px-2 py-1 text-[10px] font-medium capitalize text-slate-400">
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
      <ExtensionConnection userId={userId} />
    </div>
  )
}

export default Overview
