import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-200/90 bg-white text-slate-900',
    iconWrap: 'bg-emerald-50 text-emerald-600 ring-emerald-200/80',
    bar: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  error: {
    container: 'border-rose-200/90 bg-white text-slate-900',
    iconWrap: 'bg-rose-50 text-rose-600 ring-rose-200/80',
    bar: 'bg-rose-500',
    icon: AlertCircle,
  },
  info: {
    container: 'border-indigo-200/90 bg-white text-slate-900',
    iconWrap: 'bg-indigo-50 text-indigo-600 ring-indigo-200/80',
    bar: 'bg-indigo-600',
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
              className={`toast-enter pointer-events-auto relative overflow-hidden rounded-2xl border p-4 shadow-lg shadow-slate-900/8 ${style.container}`}
            >
              <span
                className={`absolute inset-y-0 left-0 w-1 ${style.bar}`}
                aria-hidden="true"
              />
              <div className="flex items-start gap-3 pl-1">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${style.iconWrap}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2.1} />
                </span>
                <div className="min-w-0 flex-1">
                  {toast.title && (
                    <p className="text-xs font-semibold text-slate-900">
                      {toast.title}
                    </p>
                  )}
                  <p
                    className={`text-xs leading-relaxed text-slate-600 ${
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
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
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
