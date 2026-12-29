import { useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'

function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  isBusy = false,
}) {
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isBusy) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isBusy, onCancel])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/85 backdrop-blur-[4px]"
        onClick={() => {
          if (!isBusy) onCancel()
        }}
        aria-hidden="true"
      />

      {/* Dialog Card */}
      <div className="page-enter relative z-10 w-full max-w-sm rounded-lg border border-[#333333] bg-[#111111] p-6 shadow-2xl shadow-black/60">
        <div className="flex items-start justify-between gap-3">
          <div           className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-400/10 text-rose-300">
            <AlertTriangle className="h-5 w-5" strokeWidth={2} />
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1.5 text-[#8a8a8a] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2
          id="confirm-dialog-title"
          className="mt-4 text-base font-semibold text-white"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#b8b8b8]">
          {description}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-lg border border-[#333333] bg-[#181818] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#222222] focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className="rounded-lg bg-rose-400/15 px-4 py-2.5 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBusy ? 'Removing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog
