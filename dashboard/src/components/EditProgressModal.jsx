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
        className="absolute inset-0 bg-black/85 backdrop-blur-[4px]"
        onClick={() => {
          if (!isSaving) onClose()
        }}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="page-enter relative z-10 w-full max-w-md rounded-lg border border-[#333333] bg-[#111111] p-6 shadow-2xl shadow-black/60">
        <div className="flex items-start justify-between gap-4 border-b border-[#292929] pb-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEFE2F]/10 text-[#FEFE2F]">
              <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <div>
              <h2
                id="edit-progress-title"
                className="text-base font-semibold text-white"
              >
                Edit Viewing Progress
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#b8b8b8]">
                Update the latest season and episode you have finished watching.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#8a8a8a] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:opacity-50"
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
                className="text-xs font-medium text-[#d0d0d0]"
              >
                Show Name
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8a8a8a]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Read-only</span>
              </span>
            </div>
            <input
              id="edit-show-name"
              type="text"
              value={showItem.show}
              readOnly
              className="w-full cursor-not-allowed rounded-lg border border-[#292929] bg-[#080808] px-3.5 py-3 text-sm font-medium text-[#8a8a8a] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-season-input"
                className="mb-2 block text-xs font-medium text-[#d0d0d0]"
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
                className={`w-full rounded-lg border bg-[#080808] px-3.5 py-3 text-sm text-white transition-colors focus:outline-none focus:ring-2 ${
                  errors.season
                    ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                    : 'border-[#292929] text-white placeholder:text-[#777777] focus:border-[#FEFE2F]/70 focus:ring-[#FEFE2F]/15'
                }`}
              />
              {errors.season ? (
                <p className="mt-1.5 text-xs text-rose-300">{errors.season}</p>
              ) : showMetadata ? (
                <p className="mt-1.5 text-[11px] text-[#b8b8b8]">
                  Valid range: Seasons 1–{showMetadata.seasons}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#8a8a8a]">
                  Season count isn&apos;t in our catalog yet.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-episode-input"
                className="mb-2 block text-xs font-medium text-[#d0d0d0]"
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
                className={`w-full rounded-lg border bg-[#080808] px-3.5 py-3 text-sm text-white transition-colors focus:outline-none focus:ring-2 ${
                  errors.episode
                    ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                    : 'border-[#292929] text-white placeholder:text-[#777777] focus:border-[#FEFE2F]/70 focus:ring-[#FEFE2F]/15'
                }`}
              />
              {errors.episode ? (
                <p className="mt-1.5 text-xs text-rose-300">{errors.episode}</p>
              ) : maxEpisodes !== null ? (
                <p className="mt-1.5 text-[11px] text-[#b8b8b8]">
                  Valid range: Episodes 1–{maxEpisodes}
                </p>
              ) : !showMetadata ? (
                <p className="mt-1.5 text-[11px] text-[#8a8a8a]">
                  Episode count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>
          </div>

          <p className="rounded-lg border border-[#292929] bg-[#080808] px-3 py-2.5 text-[11px] leading-relaxed text-[#b8b8b8]">
            Currently saved as{' '}
            <strong className="font-medium text-white">
              S{showItem.season} E{showItem.episode}
            </strong>
            . The episode you save is treated as already watched (inclusive).
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-[#333333] bg-[#181818] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#222222] focus-visible:outline-2 focus-visible:outline-[#FEFE2F] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUnchanged}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEFE2F] px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[#f1f129] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-50"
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
