import { useEffect, useState } from 'react'
import {
  Tv,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Eye,
  EyeOff,
  Clock,
  Info,
} from 'lucide-react'
import StatCard from '../components/StatCard'
import ClassificationBadge from '../components/ClassificationBadge'
import {
  getActivity,
  getDashboardMeta,
  getSettings,
  isMockMode,
} from '../services/api'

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

function Overview() {
  const [settings, setSettings] = useState(null)
  const [activity, setActivity] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const { stats, status } = getDashboardMeta()

  useEffect(() => {
    let isMounted = true

    async function loadOverviewData() {
      try {
        setIsLoading(true)
        setError('')
        const [settingsData, activityData] = await Promise.all([
          getSettings(),
          getActivity(),
        ])

        if (!isMounted) return
        setSettings(settingsData)
        setActivity(activityData)
      } catch (err) {
        if (!isMounted) return
        setError(err.message || 'Could not load overview data.')
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadOverviewData()
    return () => {
      isMounted = false
    }
  }, [])

  const protectedShowCount = settings?.protectedShows?.length ?? 0
  const isProtectionActive =
    settings?.protectionEnabled ?? status.active
  const recentActivity = activity.slice(0, 5)

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Welcome back to SpoilerShield
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              Enjoy the story. Not the spoilers. Here is a quick snapshot of your
              protected watchlist and recent Reddit detection activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isMockMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
                <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span>Sample Data</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                isProtectionActive
                  ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-100 text-slate-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isProtectionActive ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>{isProtectionActive ? 'Protection Active' : 'Protection Paused'}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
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
          value={isLoading ? '—' : stats.spoilersDetected}
          description="Flagged across scanned posts & comments"
          icon={ShieldAlert}
          iconTone="rose"
        />
        <StatCard
          label="Posts Protected"
          value={isLoading ? '—' : stats.postsProtected}
          description="Safely blurred before you read them"
          icon={ShieldCheck}
          iconTone="emerald"
        />
        <StatCard
          label="Protection Status"
          value={isLoading ? '—' : isProtectionActive ? 'Active' : 'Paused'}
          description={
            isMockMode
              ? 'Demo preview · backend not connected'
              : `Monitoring ${status.platform}`
          }
          icon={Activity}
          iconTone={isProtectionActive ? 'emerald' : 'slate'}
        />
      </section>

      {/* Recent Activity Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Protection Activity
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Safely truncated previews from your latest Reddit scans.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {isLoading ? 'Loading…' : `${recentActivity.length} recent items`}
          </span>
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
              Scanned Reddit posts and flagged spoilers will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentActivity.map((item) => {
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
                        <span className="font-medium text-slate-700">{item.show}</span>
                        {item.subreddit && (
                          <span className="text-slate-400">{item.subreddit}</span>
                        )}
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatTimestamp(item.timestamp)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <ClassificationBadge classification={item.classification} />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${
                          isHidden
                            ? 'bg-slate-100 text-slate-700 ring-slate-200'
                            : 'bg-white text-slate-500 ring-slate-200/80'
                        }`}
                      >
                        {isHidden ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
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

export default Overview
