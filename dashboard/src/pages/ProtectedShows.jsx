import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Info, Plus, Search, Tv, X } from 'lucide-react'
import ShowCard from '../components/ShowCard'
import AddShowModal from '../components/AddShowModal'
import EditProgressModal from '../components/EditProgressModal'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/ToastProvider'
import { getSettings, isMockMode, saveSettings } from '../services/api'

function ProtectedShows({ onSettingsSync }) {
  const [settings, setSettings] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [showToEdit, setShowToEdit] = useState(null)
  const [showToRemove, setShowToRemove] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const { showToast } = useToast()

  useEffect(() => {
    let isMounted = true

    async function loadShows() {
      try {
        setIsLoading(true)
        setError('')
        const data = await getSettings()
        if (!isMounted) return
        setSettings(data)
        onSettingsSync?.(data)
      } catch (err) {
        if (!isMounted) return
        setError(err.message || 'Could not load protected shows.')
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadShows()
    return () => {
      isMounted = false
    }
  }, [onSettingsSync])

  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 3500)
    return () => clearTimeout(timer)
  }, [feedback])

  const protectedShows = settings?.protectedShows ?? []

  const filteredShows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return protectedShows
    return protectedShows.filter((item) =>
      item.show.toLowerCase().includes(query),
    )
  }, [protectedShows, searchQuery])

  const handleAddShow = async (newShow) => {
    if (!settings) return

    setIsSaving(true)
    setError('')
    try {
      const nextSettings = {
        ...settings,
        protectedShows: [...protectedShows, newShow],
      }
      const updated = await saveSettings(nextSettings)
      setSettings(updated)
      onSettingsSync?.(updated)
      setIsAddModalOpen(false)
      const message = `Added "${newShow.show}" (S${newShow.season} E${newShow.episode}) to your protected list.`
      setFeedback(message)
      showToast({ title: 'Show added', message, variant: 'success' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveProgress = async (updatedShow) => {
    if (!settings) return

    setIsSaving(true)
    setError('')
    try {
      const nextShows = protectedShows.map((item) =>
        item.show === updatedShow.show ? updatedShow : item,
      )
      const nextSettings = {
        ...settings,
        protectedShows: nextShows,
      }
      const updated = await saveSettings(nextSettings)
      setSettings(updated)
      onSettingsSync?.(updated)
      setShowToEdit(null)
      const message = `Updated "${updatedShow.show}" progress to S${updatedShow.season} E${updatedShow.episode}.`
      setFeedback(message)
      showToast({ title: 'Progress updated', message, variant: 'success' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmRemove = async () => {
    if (!settings || !showToRemove) return

    setIsSaving(true)
    setError('')
    try {
      const nextShows = protectedShows.filter(
        (item) => item.show !== showToRemove.show,
      )
      const nextSettings = {
        ...settings,
        protectedShows: nextShows,
      }
      const updated = await saveSettings(nextSettings)
      const removedName = showToRemove.show
      setSettings(updated)
      onSettingsSync?.(updated)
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
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-700 ring-1 ring-indigo-200/70">
              <Tv className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Your Protected Watchlist
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Track the latest season and episode you have watched. Spoilers past
                that episode (inclusive) will be flagged while you browse Reddit.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isMockMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" strokeWidth={2} />
                <span>Sample Data</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
              <span className="tabular-nums">
                {isLoading ? '—' : protectedShows.length}
              </span>
              <span className="font-medium">
                {protectedShows.length === 1 ? 'show protected' : 'shows protected'}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Toolbar: Search + Add Show */}
      <section className="shadow-card flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search protected shows..."
            aria-label="Search protected shows"
            disabled={isLoading}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          disabled={isLoading || !settings}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          <span>Add Show</span>
        </button>
      </section>

      {/* Feedback & Error Messages */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback('')}
            aria-label="Dismiss notification"
            className="rounded-md p-0.5 text-emerald-600 transition-colors hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {/* Shows Grid / Loading / Empty States */}
      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="shadow-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white"
            >
              <div className="h-28 animate-pulse bg-slate-200/75" />
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
                </div>
                <div className="h-2 w-full animate-pulse rounded-full bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : protectedShows.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70">
            <Tv className="h-7 w-7" strokeWidth={1.8} />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No protected shows yet
          </h3>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
            Add a TV show and your latest watched episode so SpoilerShield knows
            which plot twists to keep hidden.
          </p>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add Your First Show</span>
          </button>
        </section>
      ) : filteredShows.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Search className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-slate-900">
            No shows match &ldquo;{searchQuery.trim()}&rdquo;
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Try a different title or clear your search to view all protected shows.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Clear Search
          </button>
        </section>
      ) : (
        <section
          aria-label="Protected shows list"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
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
