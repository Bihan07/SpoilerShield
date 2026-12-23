import { useEffect, useState } from 'react'
import {
  FlaskConical,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
  Tv,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { analyzeText, getSettings, isMockMode } from '../services/api'

function DetectionLab() {
  const [protectedShows, setProtectedShows] = useState([])
  const [isLoadingShows, setIsLoadingShows] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [selectedShowName, setSelectedShowName] = useState('')
  const [sampleText, setSampleText] = useState('')
  const [validationErrors, setValidationErrors] = useState({})

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    let isMounted = true

    async function loadProtectedShows() {
      try {
        setIsLoadingShows(true)
        setLoadError('')
        const data = await getSettings()
        if (!isMounted) return
        const shows = Array.isArray(data?.protectedShows)
          ? data.protectedShows
          : []
        setProtectedShows(shows)
        if (shows.length > 0) {
          setSelectedShowName(shows[0].show)
        }
      } catch (err) {
        if (!isMounted) return
        setLoadError(err.message || 'Could not load protected shows.')
      } finally {
        if (isMounted) {
          setIsLoadingShows(false)
        }
      }
    }

    loadProtectedShows()
    return () => {
      isMounted = false
    }
  }, [])

  const selectedShow =
    protectedShows.find((item) => item.show === selectedShowName) ?? null

  const handleAnalyze = async (event) => {
    event.preventDefault()

    const errors = {}
    const trimmedText = sampleText.trim()

    if (!selectedShow) {
      errors.show = 'Select a protected show first.'
    }
    if (!trimmedText) {
      errors.text = 'Paste some sample Reddit post or comment text to analyze.'
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors)
      return
    }

    setValidationErrors({})
    setAnalyzeError('')
    setIsAnalyzing(true)

    try {
      const response = await analyzeText({
        text: trimmedText,
        show: selectedShow.show,
        season: selectedShow.season,
        episode: selectedShow.episode,
      })
      setResult({
        ...response,
        analyzedShow: selectedShow.show,
        analyzedProgress: `S${selectedShow.season} E${selectedShow.episode}`,
      })
    } catch (err) {
      setResult(null)
      setAnalyzeError(err.message || 'Analysis failed. Please try again.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleClear = () => {
    setSampleText('')
    setValidationErrors({})
    setAnalyzeError('')
    setResult(null)
  }

  const canClear =
    sampleText.length > 0 ||
    result !== null ||
    Boolean(analyzeError) ||
    Object.keys(validationErrors).length > 0

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <FlaskConical className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Spoiler Detection Lab
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Test sample Reddit text against one of your protected shows using
                the <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">POST /analyze</code>{' '}
                service layer. Ready to connect to the FastAPI Gemini backend when
                available.
              </p>
            </div>
          </div>

          {isMockMode && (
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
              <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Mock Analysis Mode</span>
            </span>
          )}
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {loadError}
        </div>
      )}

      {/* Two-Column Workbench */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Input Form */}
        <form
          onSubmit={handleAnalyze}
          noValidate
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-3"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Sample Input</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Choose a show from your watchlist and paste sample post or comment
              text below.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {/* Protected Show Selector */}
            <div>
              <label
                htmlFor="lab-show-select"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Protected Show
              </label>
              {isLoadingShows ? (
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              ) : protectedShows.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  <Tv className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    No protected shows available. Add a show in Protected Shows
                    first.
                  </span>
                </div>
              ) : (
                <select
                  id="lab-show-select"
                  value={selectedShowName}
                  onChange={(event) => {
                    setSelectedShowName(event.target.value)
                    if (validationErrors.show) {
                      setValidationErrors((prev) => {
                        const next = { ...prev }
                        delete next.show
                        return next
                      })
                    }
                  }}
                  disabled={isAnalyzing}
                  aria-invalid={Boolean(validationErrors.show)}
                  className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    validationErrors.show
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-100'
                  }`}
                >
                  {protectedShows.map((item) => (
                    <option key={item.show} value={item.show}>
                      {item.show} (S{item.season} E{item.episode})
                    </option>
                  ))}
                </select>
              )}
              {validationErrors.show && (
                <p className="mt-1.5 text-xs text-rose-600">
                  {validationErrors.show}
                </p>
              )}
            </div>

            {/* Sample Textarea */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="lab-sample-text"
                  className="text-xs font-medium text-slate-700"
                >
                  Sample Reddit Post or Comment
                </label>
                <span className="text-[11px] text-slate-400">
                  {sampleText.length} characters
                </span>
              </div>
              <textarea
                id="lab-sample-text"
                rows={7}
                value={sampleText}
                onChange={(event) => {
                  setSampleText(event.target.value)
                  if (validationErrors.text) {
                    setValidationErrors((prev) => {
                      const next = { ...prev }
                      delete next.text
                      return next
                    })
                  }
                }}
                disabled={isAnalyzing}
                placeholder="Paste a sample Reddit post or comment here to test the analysis flow..."
                aria-invalid={Boolean(validationErrors.text)}
                className={`w-full resize-y rounded-xl border bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  validationErrors.text
                    ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-100'
                }`}
              />
              {validationErrors.text && (
                <p className="mt-1.5 text-xs text-rose-600">
                  {validationErrors.text}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleClear}
                disabled={!canClear || isAnalyzing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Clear</span>
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || isLoadingShows || protectedShows.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Analyze</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Analysis Result Panel */}
        <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Analysis Result
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Classification output returned by <code className="text-[11px] text-slate-600">analyzeText()</code>.
            </p>
          </div>

          <div className="mt-5 flex-1">
            {isAnalyzing ? (
              <div className="flex h-full min-h-56 flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-6 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  Analyzing sample text…
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Waiting for response from the analysis service.
                </p>
              </div>
            ) : analyzeError ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
              >
                <p className="font-semibold">Analysis Error</p>
                <p className="mt-1 text-xs leading-relaxed">{analyzeError}</p>
              </div>
            ) : !result ? (
              <div className="flex h-full min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <p className="mt-3 text-xs font-medium text-slate-600">
                  No analysis run yet
                </p>
                <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400">
                  Select a protected show, enter sample text, and click Analyze to
                  preview the result card.
                </p>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-5">
                {result.isMockResponse && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Sample/mock response only.</strong> Gemini AI is not
                      connected—this result is a placeholder for testing the UI.
                    </span>
                  </div>
                )}

                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Classification
                  </p>
                  <div className="mt-2">
                    <ClassificationBadge classification={result.classification} />
                  </div>
                </div>

                {(result.show || result.analyzedShow) && (
                  <div className="border-t border-slate-200/70 pt-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Protected Show
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-800">
                      {result.show || result.analyzedShow}
                      {result.analyzedProgress && (
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          ({result.analyzedProgress})
                        </span>
                      )}
                    </p>
                  </div>
                )}

                {result.confidence !== null && result.confidence !== undefined && (
                  <div className="border-t border-slate-200/70 pt-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Confidence
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {result.confidence}
                    </p>
                  </div>
                )}

                {result.reason && (
                  <div className="border-t border-slate-200/70 pt-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Response Note
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {result.reason}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default DetectionLab
