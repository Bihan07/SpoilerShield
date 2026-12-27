import { Info, Menu, Server, ServerOff, ShieldCheck, ShieldOff } from 'lucide-react'

const BACKEND_BADGES = {
  mock: {
    label: 'Mock Mode',
    classes: 'border-amber-200/80 bg-amber-50 text-amber-800',
    icon: Info,
    iconClass: 'text-amber-600',
  },
  connected: {
    label: 'Backend Connected',
    classes: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
    icon: Server,
    iconClass: 'text-emerald-600',
  },
  unavailable: {
    label: 'Backend Unavailable',
    classes: 'border-rose-200/80 bg-rose-50 text-rose-700',
    icon: ServerOff,
    iconClass: 'text-rose-600',
  },
  checking: {
    label: 'Checking API…',
    classes: 'border-slate-200 bg-slate-50 text-slate-600',
    icon: Server,
    iconClass: 'text-slate-400',
  },
}

function TopHeader({
  title,
  subtitle,
  onOpenMenu,
  protectionEnabled = true,
  backendStatus = 'mock',
}) {
  const badge = BACKEND_BADGES[backendStatus] ?? BACKEND_BADGES.mock
  const BadgeIcon = badge.icon

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8 lg:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-[21px]">
              {title}
            </h1>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 sm:text-[13px]">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:inline-flex ${badge.classes}`}
          >
            <BadgeIcon className={`h-3.5 w-3.5 ${badge.iconClass}`} strokeWidth={2} />
            <span>{badge.label}</span>
          </span>

          <div
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              protectionEnabled
                ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-100 text-slate-600'
            }`}
          >
            {protectionEnabled ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2.2} />
                <span className="hidden sm:inline">Protection Active</span>
                <span className="sm:hidden">Active</span>
              </>
            ) : (
              <>
                <ShieldOff className="h-3.5 w-3.5 text-slate-500" strokeWidth={2.1} />
                <span className="hidden sm:inline">Protection Paused</span>
                <span className="sm:hidden">Paused</span>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

export default TopHeader
