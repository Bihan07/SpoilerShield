import { RefreshCw, ShieldOff, X } from 'lucide-react'
import { NAV_ITEMS } from '../config/navigation'

const LOGO_SRC =
  '/WhatsApp%20Image%202026-12-29%20at%2016.05.58%20%281%29.jpeg'

const BACKEND_STATUS_META = {
  mock: {
    label: 'Mock Mode',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
  },
  connected: {
    label: 'Backend Connected',
    dot: 'bg-[#b8b8b8]',
    text: 'text-[#b8b8b8]',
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
      className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r border-[#202020] bg-black transition-transform duration-200 ease-out md:static md:w-40 md:translate-x-0 ${
        isOpen
          ? 'translate-x-0 shadow-2xl shadow-black/40 md:shadow-none'
          : '-translate-x-full'
      }`}
    >
      <div className="relative flex items-center justify-center px-3 py-2">
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          aria-label="Go to Overview"
          className="flex w-full max-w-[124px] justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
        >
          <img
            src={LOGO_SRC}
            alt="SpoilerShield"
            className="block h-auto w-full object-contain"
          />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="absolute top-2 right-2 rounded-md p-1.5 text-[#b8b8b8] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="px-2 pt-4">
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
                  className={`group flex w-full items-center gap-2 rounded-md px-2.5 py-2.5 text-left text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] ${
                    isSelected
                      ? 'bg-[#FEFE2F] text-black'
                      : 'text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected
                        ? 'text-black'
                        : 'text-[#FEFE2F] group-hover:text-white'
                    }`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.id === 'shows' && typeof showCount === 'number' && (
                    <span
                      className={`tabular-nums shrink-0 text-[10px] ${
                        isSelected ? 'text-black/70' : 'text-[#b8b8b8]'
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

      <div className="mx-2 mt-7 rounded-lg border border-[#242424] bg-[#111111] px-2.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {isActive ? (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FEFE2F]"
                aria-hidden="true"
              />
            ) : (
              <ShieldOff
                className="h-3 w-3 shrink-0 text-[#888888]"
                aria-hidden="true"
              />
            )}
            <span className="truncate text-[10px] font-semibold text-[#FEFE2F]">
              {isActive ? 'Protection Active' : 'Protection Paused'}
            </span>
          </div>
          <span className="shrink-0 text-[9px] text-[#c8c8c8]">Reddit</span>
        </div>

        <p className="mt-1.5 text-[9px] leading-relaxed text-[#b0b0b0]">
          {isActive
            ? `Guarding ${typeof showCount === 'number' ? showCount : '—'} ${
                showCount === 1 ? 'show' : 'shows'
              } · Reddit ${redditEnabled ? 'on' : 'paused'}.`
            : 'Protection is paused locally.'}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#292929] pt-2">
          <span
            className={`inline-flex min-w-0 items-center gap-1.5 truncate text-[9px] font-medium ${statusMeta.text}`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta.dot}`}
              aria-hidden="true"
            />
            <span className="truncate">{statusMeta.label}</span>
          </span>

          {backendStatus === 'unavailable' && onRetryHealth && (
            <button
              type="button"
              onClick={onRetryHealth}
              title="Retry backend connection"
              aria-label="Retry backend connection"
              className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-400/10 px-1.5 py-0.5 text-[9px] font-medium text-rose-300 transition-colors hover:bg-rose-400/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
            >
              <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
