import { Info, Menu, Server, ServerOff, ShieldCheck, ShieldOff } from 'lucide-react'

const BACKEND_BADGES = {
  mock: {
    label: 'Mock Mode',
    classes: 'bg-amber-400/10 text-amber-300',
    icon: Info,
    iconClass: 'text-amber-300',
  },
  connected: {
    label: 'Backend Connected',
    classes: 'bg-emerald-400/10 text-emerald-300',
    icon: Server,
    iconClass: 'text-emerald-300',
  },
  unavailable: {
    label: 'Backend Unavailable',
    classes: 'bg-rose-400/10 text-rose-300',
    icon: ServerOff,
    iconClass: 'text-rose-300',
  },
  checking: {
    label: 'Checking API…',
    classes: 'bg-white/[0.05] text-slate-400',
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
    <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#17191f]/90 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-4 px-5 py-5 sm:px-8 lg:px-12">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b9cf2] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-xl font-medium tracking-tight text-slate-100 sm:text-2xl">
              {title}
            </h1>
            <p className="mt-1 line-clamp-1 text-xs text-slate-400 sm:text-[13px]">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium md:inline-flex ${badge.classes}`}
          >
            <BadgeIcon className={`h-3.5 w-3.5 ${badge.iconClass}`} strokeWidth={2} />
            <span>{badge.label}</span>
          </span>

          <div
            className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              protectionEnabled
                ? 'bg-emerald-400/10 text-emerald-300'
                : 'bg-white/[0.05] text-slate-400'
            }`}
          >
            {protectionEnabled ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2.2} />
                <span className="hidden sm:inline">Protection Active</span>
                <span className="sm:hidden">Active</span>
              </>
            ) : (
              <>
                <ShieldOff className="h-3.5 w-3.5 text-slate-400" strokeWidth={2.1} />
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
