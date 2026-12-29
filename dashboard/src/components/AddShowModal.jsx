import { useEffect, useRef, useState } from 'react'
import { Check, Plus, Search, Tv, X } from 'lucide-react'
import {
  KNOWN_SHOW_SEASONS,
  getEpisodeCount,
  getShowMetadata,
  normalizeShowName,
} from '../data/showCatalog'
import ShowPoster from './ShowPoster'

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
  const [catalogQuery, setCatalogQuery] = useState('')
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const catalogSearchRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    setFormValues(INITIAL_FORM)
    setCatalogQuery('')
    setErrors({})
    setSubmitError('')

    const timer = setTimeout(() => {
      catalogSearchRef.current?.focus()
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
  const catalogEntries = Object.values(KNOWN_SHOW_SEASONS)
  const normalizedQuery = normalizeShowName(catalogQuery)
  const filteredCatalog = catalogEntries.filter(({ title }) =>
    normalizeShowName(title).includes(normalizedQuery),
  )
  const existingShowNames = new Set(
    existingShows.map((item) => normalizeShowName(item.show)),
  )
  const exactCatalogMatch = catalogEntries.some(
    ({ title }) => normalizeShowName(title) === normalizedQuery,
  )
  const customTitleExists = existingShowNames.has(normalizedQuery)
  const canUseCustomTitle = Boolean(normalizedQuery) && !exactCatalogMatch

  const selectShow = (show) => {
    setFormValues((prev) => ({ ...prev, show, season: '1', episode: '1' }))
    setErrors({})
    setSubmitError('')
  }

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
        className="absolute inset-0 bg-black/85 backdrop-blur-[4px]"
        onClick={() => {
          if (!isSaving) onClose()
        }}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="page-enter relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-5xl overflow-y-auto rounded-lg border border-[#333333] bg-[#111111] p-5 shadow-2xl shadow-black/60 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#292929] pb-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEFE2F]/10 text-[#FEFE2F]">
              <Tv className="h-5 w-5" strokeWidth={2} />
            </span>
            <div>
              <h2
                id="add-show-title"
                className="text-base font-semibold text-white"
              >
                Add Protected Show
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#b8b8b8]">
                Choose a show, then enter the latest season and episode you have finished watching.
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

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-3.5 py-2.5 text-xs text-rose-200"
            >
              {submitError}
            </div>
          )}

          <section aria-label="Choose a TV show">
            <label
              htmlFor="show-catalog-search"
              className="mb-2 block text-xs font-medium text-[#d0d0d0]"
            >
              Search the catalogue
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]"
                aria-hidden="true"
              />
              <input
                ref={catalogSearchRef}
                id="show-catalog-search"
                type="search"
                value={catalogQuery}
                onChange={(event) => setCatalogQuery(event.target.value)}
                placeholder="Search 24 shows or enter a custom title"
                disabled={isSaving}
                aria-label="Search TV show catalogue"
                className="w-full rounded-lg border border-[#292929] bg-[#080808] py-3 pr-4 pl-10 text-sm text-white placeholder:text-[#777777] transition-colors focus:border-[#FEFE2F]/70 focus:outline-none focus:ring-2 focus:ring-[#FEFE2F]/15 disabled:opacity-50"
              />
            </div>

            <div
              className="mt-3 max-h-72 overflow-y-auto pr-1"
              aria-label="TV show catalogue"
            >
              {filteredCatalog.length > 0 ? (
                <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-x-4 lg:grid-cols-6">
                  {filteredCatalog.map(({ title }) => {
                    const isSelected =
                      normalizeShowName(formValues.show) ===
                      normalizeShowName(title)
                    const isAlreadyProtected = existingShowNames.has(
                      normalizeShowName(title),
                    )

                    return (
                      <button
                        key={title}
                        type="button"
                        disabled={isSaving || isAlreadyProtected}
                        aria-pressed={isSelected}
                        aria-label={
                          isAlreadyProtected
                            ? `${title}, already protected`
                            : `Select ${title}`
                        }
                        onClick={() => selectShow(title)}
                        className="group min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed"
                      >
                        <div
                          className={`relative rounded-md transition-shadow ${
                            isSelected
                              ? 'ring-2 ring-[#FEFE2F]'
                              : 'group-hover:ring-1 group-hover:ring-white/25'
                          } ${isAlreadyProtected ? 'opacity-45' : ''}`}
                        >
                          <ShowPoster show={title} className="rounded-md" />
                          {isSelected && (
                            <span className="absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FEFE2F] text-black">
                              <Check className="h-4 w-4" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <span className="mt-2 block line-clamp-2 min-h-8 text-xs font-medium leading-4 text-[#d0d0d0] group-hover:text-white">
                          {title}
                        </span>
                        {isAlreadyProtected && (
                          <span className="mt-0.5 block text-[10px] text-[#8a8a8a]">
                            Already protected
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-[#8a8a8a]">
                  No catalogue titles match this search.
                </p>
              )}
            </div>

            {canUseCustomTitle && (
              <button
                type="button"
                disabled={isSaving || customTitleExists}
                onClick={() => selectShow(catalogQuery.trim())}
                className="mt-3 inline-flex items-center gap-2 rounded-md border border-[#333333] bg-[#181818] px-3 py-2 text-xs font-medium text-[#d0d0d0] transition-colors hover:bg-[#222222] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {customTitleExists
                    ? `"${catalogQuery.trim()}" is already protected`
                    : `Use "${catalogQuery.trim()}" as a custom title`}
                </span>
              </button>
            )}

            {formValues.show && (
              <p className="mt-3 text-xs text-[#b8b8b8]" aria-live="polite">
                Selected: <span className="font-medium text-white">{formValues.show}</span>
              </p>
            )}
            {errors.show && (
              <p className="mt-2 text-xs text-rose-300" role="alert">
                {errors.show}
              </p>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="season-input"
                className="mb-2 block text-xs font-medium text-[#d0d0d0]"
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
              ) : hasShowName ? (
                <p className="mt-1.5 text-[11px] text-[#8a8a8a]">
                  Season count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="episode-input"
                className="mb-2 block text-xs font-medium text-[#d0d0d0]"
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
              ) : hasShowName && !showMetadata ? (
                <p className="mt-1.5 text-[11px] text-[#8a8a8a]">
                  Episode count isn&apos;t in our catalog yet.
                </p>
              ) : null}
            </div>
          </div>

          <p className="rounded-lg border border-[#292929] bg-[#080808] px-3 py-2.5 text-[11px] leading-relaxed text-[#b8b8b8]">
            The episode you enter is treated as{' '}
            <strong className="font-medium text-white">
              already watched
            </strong>{' '}
            (inclusive). Content revealing events after it will be protected.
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
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEFE2F] px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[#f1f129] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F] disabled:cursor-not-allowed disabled:opacity-50"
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
