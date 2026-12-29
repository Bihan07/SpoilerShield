import { useEffect, useRef, useState } from 'react'
import { Check, Lock, Pencil, X } from 'lucide-react'
import { getEpisodeCount, getShowMetadata } from '../data/showCatalog'

function validateProgressForm(showName, values) {
  const errors = {}
  const showMetadata = getShowMetadata(showName)
  const seasonNumber = Number(values.season)

  if (
    values.season === '' ||
    !Number.isInteger(seasonNumber) ||
    seasonNumber < 1
  ) {
    errors.season = 'Enter a whole number of 1 or higher.'
  } else if (showMetadata && seasonNumber > showMetadata.seasons) {
    const seasonWord = showMetadata.seasons === 1 ? 'season' : 'seasons'
    errors.season = `${showMetadata.title} only has ${showMetadata.seasons} ${seasonWord}. Enter a season between 1 and ${showMetadata.seasons}.`
  }

  const episodeNumber = Number(values.episode)
  const maxEpisodes =
    showMetadata && !errors.season
      ? getEpisodeCount(showName, seasonNumber)
      : null

  if (
    values.episode === '' ||
    !Number.isInteger(episodeNumber) ||
    episodeNumber < 1
  ) {
    errors.episode = 'Enter a whole number of 1 or higher.'
  } else if (maxEpisodes !== null && episodeNumber > maxEpisodes) {
    const episodeWord = maxEpisodes === 1 ? 'episode' : 'episodes'
    errors.episode = `${showMetadata.title} Season ${seasonNumber} only has ${maxEpisodes} ${episodeWord}. Enter an episode between 1 and ${maxEpisodes}.`
  }

  return errors
}

function EditProgressModal({ isOpen, showItem, onClose, onSave, isSaving }) {
  const [formValues, setFormValues] = useState({ season: '', episode: '' })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const seasonInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen || !showItem) return

    setFormValues({
      season: String(showItem.season),
      episode: String(showItem.episode),
    })
    setErrors({})
    setSubmitError('')

    const timer = setTimeout(() => {
      seasonInputRef.current?.focus()
      seasonInputRef.current?.select()
    }, 30)

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, showItem, isSaving, onClose])

  if (!isOpen || !showItem) return null

  const showMetadata = getShowMetadata(showItem.show)
  const maxEpisodes = showMetadata
    ? getEpisodeCount(showItem.show, formValues.season)
    : null

  const seasonNumber = Number(formValues.season)
  const episodeNumber = Number(formValues.episode)
  const isUnchanged =
    formValues.season !== '' &&
    formValues.episode !== '' &&
    Number.isInteger(seasonNumber) &&
    Number.isInteger(episodeNumber) &&
    seasonNumber === showItem.season &&
    episodeNumber === showItem.episode

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value
    setFormValues((prev) => ({ ...prev, [field]: nextValue }))
    if (errors[field] || (field === 'season' && errors.episode)) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        if (field === 'season') {
          delete next.episode
        }
        return next
      })
    }
    if (submitError) {
      setSubmitError('')
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (isSaving || isUnchanged) return

    const validationErrors = validateProgressForm(showItem.show, formValues)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    // Preserve the exact shared SpoilerShield schema
    const updatedShow = {
      show: showItem.show,
      season: Number(formValues.season),
      episode: Number(formValues.episode),
    }

    try {
      await onSave(updatedShow)
    } catch (err) {
      setSubmitError(
        err.message || 'Could not update viewing progress. Please try again.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-progress-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[#101218]/80 backdrop-blur-[4px]"
        onClick={() => {
          if (!isSaving) onClose()
        }}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="page-enter relative z-10 w-full max-w-md rounded-xl border border-white/[0.1] bg-[#20232b] p-6 shadow-2xl shadow-black/40">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-300/10 text-indigo-200">
              <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <div>
              <h2
                id="edit-progress-title"
                className="text-base font-medium text-slate-100"
              >
                Edit Viewing Progress
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Update the latest season and episode you have finished watching.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/[0.07] hover:text-slate-100 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-3.5 py-2.5 text-xs text-rose-200"
            >
              {submitError}
            </div>
          )}

          {/* Read-only Show Name */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="edit-show-name"
                className="text-xs font-medium text-slate-300"
              >
                Show Name
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Read-only</span>
              </span>
            </div>
            <input
              id="edit-show-name"
              type="text"
              value={showItem.show}
              readOnly
              className="w-full cursor-not-allowed rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 text-sm font-medium text-slate-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-season-input"
                className="mb-2 block text-xs font-medium text-slate-300"
              >
                Season Number
              </label>
              <input
                ref={seasonInputRef}
                id="edit-season-input"
                type="number"
                min="1"
                max={showMetadata ? showMetadata.seasons : undefined}
                step="1"
                inputMode="numeric"
                value={formValues.season}
                onChange={handleChange('season')}
                disabled={isSaving}
                aria-invalid={Boolean(errors.season)}
                className={`w-full rounded-lg border bg-white/[0.03] px-3.5 py-3 text-sm text-slate-100 transition-colors focus:bg-white/[0.05] focus:outline-none focus:ring-2 ${
                  errors.season
                    ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                    : 'border-white/[0.1] focus:border-indigo-300/50 focus:ring-indigo-300/10'
                }`}
              />
              {errors.season ? (
                <p className="mt-1.5 text-xs text-rose-300">{errors.season}</p>
              ) : showMetadata ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Valid range: Seasons 1–{showMetadata.seasons}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Season count isn&apos;t in our catalog yet.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-episode-input"
                className="mb-2 block text-xs font-medium text-slate-300"
              >
                Latest Episode Watched
              </label>
              <input
                id="edit-episode-input"
                type="number"
                min="1"
                max={maxEpisodes ?? undefined}
                step="1"
                inputMode="numeric"
                value={formValues.episode}
                onChange={handleChange('episode')}
                disabled={isSaving}
                aria-invalid={Boolean(errors.episode)}
                className={`w-full rounded-lg border bg-white/[0.03] px-3.5 py-3 text-sm text-slate-100 transition-colors focus:bg-white/[0.05] focus:outline-none focus:ring-2 ${
                  errors.episode
                    ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                    : 'border-white/[0.1] focus:border-indigo-300/50 focus:ring-indigo-300/10'
                }`}
              />
              {errors.episode ? (
                <p className="mt-1.5 text-xs text-rose-300">{errors.episode}</p>
              ) : maxEpisodes !== null ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Valid range: Episodes 1–{maxEpisodes}
                </p>
              ) : !showMetadata ? (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Episode count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>
          </div>

          <p className="rounded-lg bg-white/[0.04] px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
            Currently saved as{' '}
            <strong className="font-medium text-slate-200">
              S{showItem.season} E{showItem.episode}
            </strong>
            . The episode you save is treated as already watched (inclusive).
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-white/[0.12] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUnchanged}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-300/15 px-4 py-2.5 text-sm font-medium text-indigo-100 transition-colors hover:bg-indigo-300/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default EditProgressModal
