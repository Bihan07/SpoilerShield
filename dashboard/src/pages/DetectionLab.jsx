import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Info,
  Loader2,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Tv,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { useToast } from '../components/ToastProvider'
import { analyzeText, getSettings, isMockMode } from '../services/api'

const RESULT_HEADER_STYLES = {
  Safe: {
    wrap: 'border-emerald-200/80 bg-emerald-50/70',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
    bar: 'bg-emerald-500',
    title: 'No spoiler detected',
  },
  'Potential Spoiler': {
    wrap: 'border-amber-200/80 bg-amber-50/70',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
    bar: 'bg-amber-400',
    title: 'Potential spoiler flagged',
  },
  'Major Spoiler': {
    wrap: 'border-rose-200/80 bg-rose-50/70',
    icon: ShieldAlert,
    iconClass: 'text-rose-600',
    bar: 'bg-rose-500',
    title: 'Major spoiler flagged',
  },
}

function formatConfidencePercent(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const normalized = value <= 1 ? value * 100 : value
  return Math.round(Math.max(0, Math.min(100, normalized)))
}

function formatSourceLabel(source) {
  if (!source) return null
  const lower = source.toLowerCase()
  if (lower === 'gemini') return 'Gemini'
  if (lower === 'mock') return 'Mock'
  if (lower === 'fallback') return 'Fallback'
  return source
}

function DetectionLab({ onShowsSync }) {
  const [protectedShows, setProtectedShows] = useState([])
  const [isLoadingShows, setIsLoadingShows] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [selectedShowName, setSelectedShowName] = useState('')
  const [contentType, setContentType] = useState('post')
  const [subreddit, setSubreddit] = useState('')
  const [sampleText, setSampleText] = useState('')
  const [validationErrors, setValidationErrors] = useState({})

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [result, setResult] = useState(null)
  const { showToast } = useToast()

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
        onShowsSync?.(shows)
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
  }, [onShowsSync])

  const selectedShow =
    protectedShows.find((item) => item.show === selectedShowName) ?? null

  const trimmedText = sampleText.trim()
  const wordCount = trimmedText ? trimmedText.split(/\s+/).length : 0

  const handleAnalyze = async (event) => {
    event.preventDefault()

    const errors = {}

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
        contentType,
        subreddit: subreddit.trim(),
      })
      setResult({
        ...response,
        analyzedShow: selectedShow.show,
        analyzedProgress: `S${selectedShow.season} E${selectedShow.episode}`,
        analyzedContentType: contentType,
        analyzedSubreddit: subreddit.trim(),
      })
    } catch (err) {
      const message = err.message || 'Analysis failed. Please try again.'
      setResult(null)
      setAnalyzeError(message)
      showToast({
        title: 'Analysis failed',
        message,
        variant: 'error',
      })
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleClear = () => {
    setSampleText('')
    setSubreddit('')
    setContentType('post')
    setValidationErrors({})
    setAnalyzeError('')
    setResult(null)
  }

  const canClear =
    sampleText.length > 0 ||
    subreddit.length > 0 ||
    contentType !== 'post' ||
    result !== null ||
    Boolean(analyzeError) ||
    Object.keys(validationErrors).length > 0

  const resultHeader = result
    ? RESULT_HEADER_STYLES[result.classification] ?? {
        wrap: 'border-slate-200 bg-slate-50',
        icon: ScanSearch,
        iconClass: 'text-slate-600',
        bar: 'bg-indigo-600',
        title: 'Analysis complete',
      }
    : null
  const ResultHeaderIcon = resultHeader?.icon
  const confidencePct = result ? formatConfidencePercent(result.confidence) : null
  const sourceLabel = result ? formatSourceLabel(result.source) : null

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="shadow-card relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
        <div
          className="pointer-events-none absolute -top-20 -right-12 h-48 w-48 rounded-full bg-violet-100/50 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 to-violet-600 text-white shadow-sm shadow-indigo-600/20">
              <FlaskConical className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Spoiler Detection Lab
                </h2>
                <code className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80">
                  POST /analyze
                </code>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Inspect sample Reddit posts or comments against your saved episode
                progress via the FastAPI analysis endpoint.
              </p>
            </div>
          </div>

          {isMockMode && (
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" strokeWidth={2} />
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
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Input Workspace */}
        <form
          onSubmit={handleAnalyze}
          noValidate
          className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Analysis Workspace
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select a protected show, content type, and paste sample text.
              </p>
            </div>
            {selectedShow && (
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70 sm:inline-flex">
                <span>S{selectedShow.season} E{selectedShow.episode}</span>
              </span>
            )}
          </div>

          <div className="mt-5 space-y-4">
            {/* Protected Show Selector */}
            <div>
              <label
                htmlFor="lab-show-select"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Protected Show
              </label>
              {isLoadingShows ? (
                <div className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
              ) : protectedShows.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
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
                  className={`w-full rounded-xl border bg-slate-50/60 px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    validationErrors.show
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                      : 'border-slate-200 focus:ring-indigo-100'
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

            {/* Content Type + Optional Subreddit */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="lab-content-type"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Content Type
                </label>
                <select
                  id="lab-content-type"
                  value={contentType}
                  onChange={(event) => setContentType(event.target.value)}
                  disabled={isAnalyzing}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-medium text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
                >
                  <option value="post">Post</option>
                  <option value="comment">Comment</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="lab-subreddit"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Subreddit{' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="lab-subreddit"
                  type="text"
                  value={subreddit}
                  onChange={(event) => setSubreddit(event.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g. r/StrangerThings"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
                />
              </div>
            </div>

            {/* Sample Textarea */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="lab-sample-text"
                  className="text-xs font-semibold text-slate-700"
                >
                  Sample Reddit Text
                </label>
                <div className="tabular-nums flex items-center gap-2.5 text-[11px] text-slate-400">
                  <span>{wordCount} words</span>
                  <span aria-hidden="true">·</span>
                  <span>{sampleText.length} chars</span>
                </div>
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
                placeholder="Paste a sample Reddit post or comment here to test classification..."
                aria-invalid={Boolean(validationErrors.text)}
                className={`w-full resize-y rounded-xl border bg-slate-50/50 px-4 py-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  validationErrors.text
                    ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
                    : 'border-slate-200 focus:ring-indigo-100'
                }`}
              />
              {validationErrors.text && (
                <p className="mt-1.5 text-xs text-rose-600">
                  {validationErrors.text}
                </p>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-[11px] text-slate-400">
                Uses <code className="text-slate-500">analyzeText()</code> from{' '}
                <code className="text-slate-500">services/api.js</code>
              </p>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!canClear || isAnalyzing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
                <button
                  type="submit"
                  disabled={
                    isAnalyzing || isLoadingShows || protectedShows.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Analyzing…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Analyze Text</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Inspection / Result Panel */}
        <section className="shadow-card flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Inspection Output
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Classification details returned by the API layer.
              </p>
            </div>
            <ScanSearch className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>

          <div className="mt-5 flex-1">
            {isAnalyzing ? (
              <div className="relative flex h-full min-h-64 flex-col items-center justify-center overflow-hidden rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-6 text-center">
                <div
                  className="scan-beam pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-indigo-400/25 to-transparent"
                  aria-hidden="true"
                />
                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-200/80">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <p className="relative mt-4 text-sm font-semibold text-slate-900">
                  Scanning sample text…
                </p>
                <p className="relative mt-1 max-w-xs text-xs text-slate-500">
                  Waiting for a response from the analysis service.
                </p>
              </div>
            ) : analyzeError ? (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
              >
                <p className="font-semibold">Analysis Error</p>
                <p className="mt-1.5 text-xs leading-relaxed">{analyzeError}</p>
              </div>
            ) : !result ? (
              <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-700">
                  Ready to inspect
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">
                  Choose a show, paste sample text, and click{' '}
                  <strong className="font-medium text-slate-500">
                    Analyze Text
                  </strong>{' '}
                  to view the returned result card.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {result.isMockResponse && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Sample/mock response only.</strong> Gemini AI is not
                      connected—this placeholder verifies the UI and API flow.
                    </span>
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                  {/* Distinct Classification Header */}
                  <div
                    className={`flex items-center justify-between gap-3 border-b px-4 py-3.5 ${resultHeader.wrap}`}
                  >
                    <div className="flex items-center gap-2">
                      <ResultHeaderIcon
                        className={`h-4 w-4 shrink-0 ${resultHeader.iconClass}`}
                        strokeWidth={2.2}
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        {resultHeader.title}
                      </span>
                    </div>
                    <ClassificationBadge
                      classification={result.classification}
                      size="sm"
                    />
                  </div>

                  {/* Structured Details */}
                  <div className="divide-y divide-slate-100 p-4 text-xs">
                    {(result.show || result.analyzedShow) && (
                      <div className="pb-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Protected Show Context
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {result.show || result.analyzedShow}
                          </span>
                          {result.analyzedProgress && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              {result.analyzedProgress}
                            </span>
                          )}
                          {result.analyzedContentType && (
                            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                              {result.analyzedContentType}
                            </span>
                          )}
                          {result.analyzedSubreddit && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              {result.analyzedSubreddit}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {confidencePct !== null && (
                      <div className="py-3.5">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Confidence
                          </p>
                          <span className="tabular-nums text-sm font-semibold text-slate-900">
                            {confidencePct}%
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${resultHeader.bar}`}
                            style={{ width: `${confidencePct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {sourceLabel && (
                      <div className="py-3.5">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Source
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200/70">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>{sourceLabel}</span>
                          </span>
                        </div>
                      </div>
                    )}

                    {result.reason && (
                      <div className="pt-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Reason
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {result.reason}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default DetectionLab
