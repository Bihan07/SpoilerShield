import { Info, Menu, Server, ServerOff, ShieldCheck, ShieldOff } from 'lucide-react'

const BACKEND_BADGES = {
  mock: {
    label: 'Mock Mode',
    classes: 'border border-amber-300/20 bg-amber-300/[0.07] text-amber-200',
    icon: Info,
    iconClass: 'text-amber-200',
  },
  connected: {
    label: 'Backend Connected',
    classes: 'border border-white/[0.12] bg-transparent text-white',
    icon: Server,
    iconClass: 'text-[#d0d0d0]',
  },
  unavailable: {
    label: 'Backend Unavailable',
    classes: 'border border-rose-300/20 bg-rose-400/[0.07] text-rose-200',
    icon: ServerOff,
    iconClass: 'text-rose-200',
  },
  checking: {
    label: 'Checking API…',
    classes: 'border border-white/[0.1] bg-white/[0.03] text-[#b8b8b8]',
    icon: Server,
    iconClass: 'text-[#b8b8b8]',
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
    <header className="sticky top-0 z-20 border-b border-[#1e1e1e] bg-black">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-[#b8b8b8] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight text-white sm:text-[22px]">
              {title}
            </h1>
            <p className="mt-0.5 line-clamp-1 text-[10px] text-[#b8b8b8]">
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
                ? 'bg-[#FEFE2F] text-black'
                : 'border border-white/[0.1] bg-[#111111] text-[#b8b8b8]'
            }`}
          >
            {protectionEnabled ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-black" strokeWidth={2.2} />
                <span className="hidden sm:inline">Protection Active</span>
                <span className="sm:hidden">Active</span>
              </>
            ) : (
              <>
                <ShieldOff className="h-3.5 w-3.5 text-[#b8b8b8]" strokeWidth={2.1} />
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
