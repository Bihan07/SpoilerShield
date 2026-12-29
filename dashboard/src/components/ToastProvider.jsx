import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-300/20 bg-[#111111] text-white',
    iconWrap: 'bg-emerald-400/10 text-emerald-300 ring-emerald-300/15',
    bar: 'bg-emerald-400',
    icon: CheckCircle2,
  },
  error: {
    container: 'border-rose-300/20 bg-[#111111] text-white',
    iconWrap: 'bg-rose-400/10 text-rose-300 ring-rose-300/15',
    bar: 'bg-rose-400',
    icon: AlertCircle,
  },
  info: {
    container: 'border-[#FEFE2F]/20 bg-[#111111] text-white',
    iconWrap: 'bg-[#FEFE2F]/10 text-[#FEFE2F] ring-[#FEFE2F]/15',
    bar: 'bg-[#FEFE2F]',
    icon: Info,
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idCounterRef = useRef(0)

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ message, title, variant = 'success', duration = 3600 }) => {
      idCounterRef.current += 1
      const id = `toast-${idCounterRef.current}`

      setToasts((prev) => [...prev.slice(-2), { id, message, title, variant }])

      if (duration > 0) {
        setTimeout(() => {
          dismissToast(id)
        }, duration)
      }

      return id
    },
    [dismissToast],
  )

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {/* Accessible Toast Stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-6 sm:bottom-6"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.variant] ?? TOAST_STYLES.info
          const Icon = style.icon

          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`toast-enter pointer-events-auto relative overflow-hidden rounded-lg border p-4 shadow-lg shadow-black/30 ${style.container}`}
            >
              <span
                className={`absolute inset-y-0 left-0 w-1 ${style.bar}`}
                aria-hidden="true"
              />
              <div className="flex items-start gap-3 pl-1">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${style.iconWrap}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2.1} />
                </span>
                <div className="min-w-0 flex-1">
                  {toast.title && (
                    <p className="text-xs font-semibold text-white">
                      {toast.title}
                    </p>
                  )}
                  <p
                    className={`text-xs leading-relaxed text-[#b8b8b8] ${
                      toast.title ? 'mt-0.5' : ''
                    }`}
                  >
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-[#8a8a8a] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    }
  }
  return ctx
}
