import { useEffect, useRef, useState } from 'react'
import { Plus, Tv, X } from 'lucide-react'
import {
  getEpisodeCount,
  getShowMetadata,
  normalizeShowName,
} from '../data/showCatalog'

const INITIAL_FORM = {
  show: '',
  season: '1',
  episode: '1',
}

function validateShowForm(values, existingShows) {
  const errors = {}
  const trimmedName = values.show.trim()

  if (!trimmedName) {
    errors.show = 'Please enter a show name.'
  } else {
    const normalizedInput = normalizeShowName(trimmedName)
    const isDuplicate = existingShows.some(
      (item) => normalizeShowName(item.show) === normalizedInput,
    )
    if (isDuplicate) {
      errors.show = 'This show is already in your protected list.'
    }
  }

  const seasonNumber = Number(values.season)
  const showMetadata = getShowMetadata(trimmedName)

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
      ? getEpisodeCount(trimmedName, seasonNumber)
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

function AddShowModal({ isOpen, onClose, onAdd, existingShows, isSaving }) {
  const [formValues, setFormValues] = useState(INITIAL_FORM)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const nameInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    setFormValues(INITIAL_FORM)
    setErrors({})
    setSubmitError('')

    const timer = setTimeout(() => {
      nameInputRef.current?.focus()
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
  }, [isOpen, isSaving, onClose])

  if (!isOpen) return null

  const showMetadata = getShowMetadata(formValues.show)
  const maxEpisodes = showMetadata
    ? getEpisodeCount(formValues.show, formValues.season)
    : null
  const hasShowName = formValues.show.trim().length > 0

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value
    setFormValues((prev) => ({ ...prev, [field]: nextValue }))
    if (
      errors[field] ||
      (field === 'show' && (errors.season || errors.episode)) ||
      (field === 'season' && errors.episode)
    ) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        if (field === 'show') {
          delete next.season
          delete next.episode
        } else if (field === 'season') {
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

    const validationErrors = validateShowForm(formValues, existingShows)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    // Preserve the exact shared SpoilerShield schema
    const newShow = {
      show: formValues.show.trim(),
      season: Number(formValues.season),
      episode: Number(formValues.episode),
    }

    try {
      await onAdd(newShow)
    } catch (err) {
      setSubmitError(err.message || 'Could not add show. Please try again.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-show-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[3px]"
        onClick={() => {
          if (!isSaving) onClose()
        }}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="page-enter relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xl shadow-slate-900/15">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70">
              <Tv className="h-5 w-5" strokeWidth={2} />
            </span>
            <div>
              <h2
                id="add-show-title"
                className="text-base font-semibold text-slate-900"
              >
                Add Protected Show
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Enter the latest season and episode you have finished watching.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {submitError}
            </div>
          )}

          <div>
            <label
              htmlFor="show-name-input"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Show Name
            </label>
            <input
              ref={nameInputRef}
              id="show-name-input"
              type="text"
              value={formValues.show}
              onChange={handleChange('show')}
              placeholder="e.g. Stranger Things"
              disabled={isSaving}
              aria-invalid={Boolean(errors.show)}
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                errors.show
                  ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                  : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-100'
              }`}
            />
            {errors.show && (
              <p className="mt-1.5 text-xs text-rose-600">{errors.show}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="season-input"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Season Number
              </label>
              <input
                id="season-input"
                type="number"
                min="1"
                max={showMetadata ? showMetadata.seasons : undefined}
                step="1"
                inputMode="numeric"
                value={formValues.season}
                onChange={handleChange('season')}
                disabled={isSaving}
                aria-invalid={Boolean(errors.season)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 ${
                  errors.season
                    ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-100'
                }`}
              />
              {errors.season ? (
                <p className="mt-1.5 text-xs text-rose-600">{errors.season}</p>
              ) : showMetadata ? (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Valid range: Seasons 1–{showMetadata.seasons}
                </p>
              ) : hasShowName ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Season count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="episode-input"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Latest Episode Watched
              </label>
              <input
                id="episode-input"
                type="number"
                min="1"
                max={maxEpisodes ?? undefined}
                step="1"
                inputMode="numeric"
                value={formValues.episode}
                onChange={handleChange('episode')}
                disabled={isSaving}
                aria-invalid={Boolean(errors.episode)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 ${
                  errors.episode
                    ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-100'
                }`}
              />
              {errors.episode ? (
                <p className="mt-1.5 text-xs text-rose-600">{errors.episode}</p>
              ) : maxEpisodes !== null ? (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Valid range: Episodes 1–{maxEpisodes}
                </p>
              ) : hasShowName && !showMetadata ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Episode count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>
          </div>

          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 ring-1 ring-slate-200/70">
            The episode you enter is treated as <strong className="font-medium text-slate-700">already watched</strong> (inclusive). Content revealing events after it will be protected.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{isSaving ? 'Adding…' : 'Add Show'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AddShowModal
