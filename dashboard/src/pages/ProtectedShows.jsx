import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Plus, RefreshCw, Search, X } from 'lucide-react'
import ShowCard from '../components/ShowCard'
import AddShowModal from '../components/AddShowModal'
import EditProgressModal from '../components/EditProgressModal'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/ToastProvider'
import { getSettings, isMockMode, saveSettings } from '../services/api'

function ProtectedShows({ onShowsSync }) {
  const [protectedShows, setProtectedShows] = useState([])
  const [hasLoaded, setHasLoaded] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [showToEdit, setShowToEdit] = useState(null)
  const [showToRemove, setShowToRemove] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const { showToast } = useToast()

  const loadShows = useCallback(
    async (isCancelled = () => false) => {
      try {
        setIsLoading(true)
        setError('')
        const data = await getSettings()
        if (isCancelled()) return
        const shows = Array.isArray(data?.protectedShows)
          ? data.protectedShows
          : []
        setProtectedShows(shows)
        setHasLoaded(true)
        onShowsSync?.(shows)
      } catch (err) {
        if (isCancelled()) return
        setError(err.message || 'Could not load protected shows.')
      } finally {
        if (!isCancelled()) {
          setIsLoading(false)
        }
      }
    },
    [onShowsSync],
  )

  useEffect(() => {
    let cancelled = false
    loadShows(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadShows])

  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 3500)
    return () => clearTimeout(timer)
  }, [feedback])

  const filteredShows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return protectedShows
    return protectedShows.filter((item) =>
      item.show.toLowerCase().includes(query),
    )
  }, [protectedShows, searchQuery])

  const handleAddShow = async (newShow) => {
    setIsSaving(true)
    setError('')
    try {
      // Full-replacement POST /settings payload strictly matching backend contract
      const updated = await saveSettings({
        protectedShows: [...protectedShows, newShow],
      })
      setProtectedShows(updated.protectedShows)
      onShowsSync?.(updated.protectedShows)
      setIsAddModalOpen(false)
      const message = `Added "${newShow.show}" (S${newShow.season} E${newShow.episode}) to your protected list.`
      setFeedback(message)
      showToast({ title: 'Show added', message, variant: 'success' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveProgress = async (updatedShow) => {
    setIsSaving(true)
    setError('')
    try {
      const nextShows = protectedShows.map((item) =>
        item.show === updatedShow.show ? updatedShow : item,
      )
      const updated = await saveSettings({ protectedShows: nextShows })
      setProtectedShows(updated.protectedShows)
      onShowsSync?.(updated.protectedShows)
      setShowToEdit(null)
      const message = `Updated "${updatedShow.show}" progress to S${updatedShow.season} E${updatedShow.episode}.`
      setFeedback(message)
      showToast({ title: 'Progress updated', message, variant: 'success' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmRemove = async () => {
    if (!showToRemove) return

    setIsSaving(true)
    setError('')
    try {
      const nextShows = protectedShows.filter(
        (item) => item.show !== showToRemove.show,
      )
      const updated = await saveSettings({ protectedShows: nextShows })
      const removedName = showToRemove.show
      setProtectedShows(updated.protectedShows)
      onShowsSync?.(updated.protectedShows)
      setShowToRemove(null)
      const message = `Removed "${removedName}" from your protected list.`
      setFeedback(message)
      showToast({ title: 'Show removed', message, variant: 'info' })
    } catch (err) {
      const message = err.message || 'Could not remove show. Please try again.'
      setError(message)
      showToast({ title: 'Remove failed', message, variant: 'error' })
      setShowToRemove(null)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-7">
      {/* Watchlist introduction */}
      <section className="flex flex-col gap-5 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/80">
            Watchlist
          </p>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-slate-100 sm:text-3xl">
            Your protected shows
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Keep your watched-through episode current so protection stays aligned
            with your progress.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {isMockMode && (
            <span className="inline-flex items-center rounded-md bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300">
              Sample Data
            </span>
          )}
          <span className="tabular-nums text-sm font-medium text-slate-300">
            {isLoading || !hasLoaded
              ? '—'
              : `${protectedShows.length} ${protectedShows.length === 1 ? 'show' : 'shows'}`}
          </span>
        </div>
      </section>

      {/* Toolbar: Search + Add Show */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search protected shows..."
            aria-label="Search protected shows"
            disabled={isLoading || !hasLoaded}
            className="w-full rounded-lg border border-white/[0.1] bg-white/[0.03] py-3 pr-10 pl-10 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-indigo-300/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-indigo-300/10 disabled:opacity-50"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-500 transition-colors hover:bg-white/[0.08] hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          disabled={isLoading || !hasLoaded}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-300/15 px-4 py-3 text-sm font-medium text-indigo-100 transition-colors hover:bg-indigo-300/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          <span>Add Show</span>
        </button>
      </section>

      {/* Feedback & Error Messages */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300/20 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback('')}
            aria-label="Dismiss notification"
            className="rounded-md p-0.5 text-emerald-300 transition-colors hover:bg-emerald-300/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadShows()}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-rose-300/20 bg-rose-400/[0.08] px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-400/[0.14]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Shows Grid / Loading / Empty States */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#1d2028] p-3 sm:p-4"
            >
              <div className="aspect-[2/3] animate-pulse rounded-md bg-white/[0.05]" />
              <div className="space-y-2 pt-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      ) : !hasLoaded ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-rose-300/20 bg-rose-400/[0.04] px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-100">
            Could not load protected shows
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Verify the FastAPI server is running and click Retry.
          </p>
          <button
            type="button"
            onClick={() => loadShows()}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </section>
      ) : protectedShows.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#1d2028] px-6 py-16 text-center">
          <h3 className="text-base font-semibold text-slate-100">
            No protected shows yet
          </h3>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-400">
            Add a TV show and your latest watched episode so SpoilerShield knows
            which plot twists to keep hidden.
          </p>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-300/15 px-4 py-2.5 text-sm font-medium text-indigo-100 transition-colors hover:bg-indigo-300/20"
          >
            <Plus className="h-4 w-4" />
            <span>Add Your First Show</span>
          </button>
        </section>
      ) : filteredShows.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#1d2028] px-6 py-12 text-center">
          <h3 className="text-sm font-semibold text-slate-100">
            No shows match &ldquo;{searchQuery.trim()}&rdquo;
          </h3>
          <p className="mt-2 text-xs text-slate-400">
            Try a different title or clear your search to view all protected shows.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            Clear Search
          </button>
        </section>
      ) : (
        <section
          aria-label="Protected shows list"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5"
        >
          {filteredShows.map((showItem) => (
            <ShowCard
              key={showItem.show}
              showItem={showItem}
              onEdit={setShowToEdit}
              onRemove={setShowToRemove}
            />
          ))}
        </section>
      )}

      {/* Add Show Modal */}
      <AddShowModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddShow}
        existingShows={protectedShows}
        isSaving={isSaving}
      />

      {/* Edit Viewing Progress Modal */}
      <EditProgressModal
        isOpen={Boolean(showToEdit)}
        showItem={showToEdit}
        onClose={() => setShowToEdit(null)}
        onSave={handleSaveProgress}
        isSaving={isSaving}
      />

      {/* Confirm Remove Dialog */}
      <ConfirmDialog
        isOpen={Boolean(showToRemove)}
        title="Remove protected show?"
        description={
          showToRemove
            ? `Are you sure you want to remove "${showToRemove.show}" (S${showToRemove.season} E${showToRemove.episode}) from your protected list? SpoilerShield will stop watching for spoilers for this show.`
            : ''
        }
        confirmLabel="Remove Show"
        cancelLabel="Keep Show"
        onConfirm={handleConfirmRemove}
        onCancel={() => setShowToRemove(null)}
        isBusy={isSaving}
      />
    </div>
  )
}

export default ProtectedShows
