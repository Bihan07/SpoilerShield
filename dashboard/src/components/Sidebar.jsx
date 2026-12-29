import { RefreshCw, Shield, ShieldOff, X } from 'lucide-react'
import { NAV_ITEMS } from '../config/navigation'

const BACKEND_STATUS_META = {
  mock: {
    label: 'Mock Mode',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
  },
  connected: {
    label: 'Backend Connected',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
  },
  unavailable: {
    label: 'Backend Unavailable',
    dot: 'bg-rose-400',
    text: 'text-rose-300',
  },
  checking: {
    label: 'Checking Backend…',
    dot: 'bg-slate-500',
    text: 'text-slate-400',
  },
}

function Sidebar({
  activeSection,
  onSelectSection,
  isOpen,
  onClose,
  protectionStatus,
  onRetryHealth,
}) {
  const isActive = protectionStatus?.protectionEnabled ?? true
  const showCount = protectionStatus?.showCount
  const redditEnabled = protectionStatus?.redditEnabled ?? true
  const backendStatus = protectionStatus?.backendStatus ?? 'mock'
  const statusMeta =
    BACKEND_STATUS_META[backendStatus] ?? BACKEND_STATUS_META.mock

  return (
    <aside
      aria-label="Primary navigation"
      className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-white/[0.07] bg-[#14161c] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
        isOpen ? 'translate-x-0 shadow-2xl shadow-black/40 lg:shadow-none' : '-translate-x-full'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-start justify-between border-b border-white/[0.07] px-6 py-6">
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className="flex min-w-0 items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9b9cf2]"
        >
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#515b9e] to-[#66548f] text-white shadow-lg shadow-indigo-950/30 ring-1 ring-white/10">
            <Shield className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[15px] font-semibold tracking-[0.01em] text-slate-100">
                SpoilerShield
              </p>
              <span className="rounded bg-indigo-300/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-indigo-200">
                AI
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-tight text-slate-400">
              Enjoy the story. Not the spoilers.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-4 py-7">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          Workspace
        </p>
        <ul className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isSelected = activeSection === item.id

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`group relative flex w-full items-center gap-3.5 rounded-lg px-3.5 py-3 text-left text-[13px] font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b9cf2] ${
                    isSelected
                      ? 'bg-indigo-300/[0.09] text-indigo-100'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                  }`}
                >
                  {isSelected && (
                    <span
                      className="absolute inset-y-2.5 left-0 w-0.5 rounded-r-full bg-indigo-300"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-all duration-150 ${
                      isSelected
                        ? 'text-indigo-200'
                        : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                    strokeWidth={isSelected ? 2.2 : 1.9}
                  />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'shows' && typeof showCount === 'number' && (
                    <span
                      className={`tabular-nums ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-white/[0.08] text-indigo-100'
                          : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {showCount}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Bottom protection and backend status */}
      <div className="border-t border-white/[0.07] px-6 py-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isActive ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
              ) : (
                <ShieldOff className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="text-xs font-medium text-slate-200">
                {isActive ? 'Protection Active' : 'Protection Paused'}
              </span>
            </div>

            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                redditEnabled && isActive
                  ? 'bg-emerald-400/10 text-emerald-300'
                  : 'bg-white/[0.05] text-slate-500'
              }`}
            >
              Reddit
            </span>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {isActive
              ? `Guarding ${typeof showCount === 'number' ? showCount : '—'} ${
                  showCount === 1 ? 'show' : 'shows'
                }${redditEnabled ? ' · Reddit on' : ' · Reddit paused'}.`
              : 'Protection is paused locally.'}
          </p>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
            <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold ${statusMeta.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
              <span>{statusMeta.label}</span>
            </span>

            {backendStatus === 'unavailable' && onRetryHealth && (
              <button
                type="button"
                onClick={onRetryHealth}
                title="Retry backend connection"
                aria-label="Retry backend connection"
                className="inline-flex items-center gap-1 rounded bg-rose-400/10 px-1.5 py-0.5 text-[10px] font-medium text-rose-300 transition-colors hover:bg-rose-400/15"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
