import { LayoutDashboard, Tv, ShieldAlert, ShieldCheck, Activity } from 'lucide-react'
import SectionPlaceholderCard from '../components/SectionPlaceholderCard'

const STAT_SLOTS = [
  { label: 'Protected Shows', icon: Tv, hint: 'TV shows & movies tracked' },
  { label: 'Spoilers Detected', icon: ShieldAlert, hint: 'Flagged by AI scanning' },
  { label: 'Posts Protected', icon: ShieldCheck, hint: 'Safely blurred on Reddit' },
  { label: 'Protection Status', icon: Activity, hint: 'Extension sync placeholder' },
]

function Overview() {
  return (
    <div className="space-y-6">
      <SectionPlaceholderCard
        icon={LayoutDashboard}
        badge="Layout Preview"
        title="Welcome to SpoilerShield"
        description="Your control center for spoiler-free browsing. Once we wire up the dashboard data, this page will display your live stats, protection status, and recent activity feed."
        highlights={[
          'Welcome summary',
          'Protected show count',
          'Spoilers detected',
          'Posts protected',
          'Recent activity feed',
        ]}
      />

      {/* Responsive Metric Card Slots */}
      <section aria-label="Overview metrics preview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_SLOTS.map((slot) => {
          const Icon = slot.icon
          return (
            <div
              key={slot.label}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-150 hover:border-slate-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-500">{slot.label}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-200/60">
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-slate-300">
                —
              </p>
              <p className="mt-1 text-xs text-slate-400">{slot.hint}</p>
            </div>
          )
        })}
      </section>

      {/* Recent Activity Area Slot */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Protection Activity</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest Reddit scans and hidden spoiler alerts will appear here.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
            Coming Next
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-2">
                <div className="h-3 w-48 max-w-full rounded bg-slate-200/80" />
                <div className="h-2.5 w-32 rounded bg-slate-200/60" />
              </div>
              <div className="h-6 w-24 rounded-full bg-slate-200/70" />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default Overview
