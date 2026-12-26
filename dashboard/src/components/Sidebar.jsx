import { RefreshCw, Shield, ShieldOff, X } from 'lucide-react'
import { NAV_ITEMS } from '../config/navigation'

const BACKEND_STATUS_META = {
  mock: {
    label: 'Mock Mode',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
  },
  connected: {
    label: 'Backend Connected',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700',
  },
  unavailable: {
    label: 'Backend Unavailable',
    dot: 'bg-rose-500',
    text: 'text-rose-700',
  },
  checking: {
    label: 'Checking Backend…',
    dot: 'bg-slate-400',
    text: 'text-slate-500',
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
      className={`fixed inset-y-0 left-0 z-40 flex w-70 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
        isOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-start justify-between border-b border-slate-100 px-5 py-5">
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className="flex min-w-0 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
        >
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 to-violet-600 text-white shadow-md shadow-indigo-600/20 ring-1 ring-white/20">
            <Shield className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[15px] font-bold tracking-tight text-slate-900">
                SpoilerShield
              </p>
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-indigo-700 ring-1 ring-indigo-200/70">
                AI
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-tight text-slate-500">
              Enjoy the story. Not the spoilers.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-5">
        <p className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          Workspace
        </p>
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isSelected = activeSection === item.id

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                    isSelected
                      ? 'bg-indigo-50/90 text-indigo-800 shadow-[inset_0_0_0_1px_rgba(99,102,241,0.16)]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {isSelected && (
                    <span
                      className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-indigo-600"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-all duration-150 ${
                      isSelected
                        ? 'text-indigo-700'
                        : 'text-slate-400 group-hover:scale-105 group-hover:text-slate-600'
                    }`}
                    strokeWidth={isSelected ? 2.2 : 1.9}
                  />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'shows' && typeof showCount === 'number' && (
                    <span
                      className={`tabular-nums ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-white text-indigo-700 ring-1 ring-indigo-200/80'
                          : 'bg-slate-100 text-slate-500'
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

      {/* Bottom Protection & Backend Status Card */}
      <div className="border-t border-slate-100 p-4">
        <div
          className={`rounded-2xl border p-4 transition-colors ${
            isActive
              ? 'border-emerald-200/70 bg-emerald-50/40'
              : 'border-slate-200/90 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isActive ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </span>
              ) : (
                <ShieldOff className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="text-xs font-semibold text-slate-900">
                {isActive ? 'Protection Active' : 'Protection Paused'}
              </span>
            </div>

            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1 ${
                redditEnabled && isActive
                  ? 'bg-white text-emerald-700 ring-emerald-200/80'
                  : 'bg-white text-slate-500 ring-slate-200/80'
              }`}
            >
              Reddit
            </span>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
            {isActive
              ? `Guarding ${typeof showCount === 'number' ? showCount : '—'} ${
                  showCount === 1 ? 'show' : 'shows'
                }${redditEnabled ? ' · Reddit on' : ' · Reddit paused'}.`
              : 'Protection paused locally. Resume anytime in Settings.'}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5">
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
                className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200 transition-colors hover:bg-rose-50"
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
