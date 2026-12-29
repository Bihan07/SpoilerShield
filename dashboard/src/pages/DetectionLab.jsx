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
  Tv,
} from 'lucide-react'
import ClassificationBadge from '../components/ClassificationBadge'
import { useToast } from '../components/ToastProvider'
import { analyzeText, getSettings, isMockMode } from '../services/api'

const RESULT_HEADER_STYLES = {
  Safe: {
    wrap: 'border-emerald-300/20 bg-emerald-400/[0.06]',
    icon: CheckCircle2,
    iconClass: 'text-emerald-300',
    bar: 'bg-emerald-400',
    title: 'No spoiler detected',
  },
  'Potential Spoiler': {
    wrap: 'border-amber-300/20 bg-amber-400/[0.06]',
    icon: AlertTriangle,
    iconClass: 'text-amber-300',
    bar: 'bg-amber-400',
    title: 'Potential spoiler flagged',
  },
  'Major Spoiler': {
    wrap: 'border-rose-300/20 bg-rose-400/[0.06]',
    icon: ShieldAlert,
    iconClass: 'text-rose-300',
    bar: 'bg-rose-400',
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
        wrap: 'border-white/[0.08] bg-white/[0.03]',
        icon: ScanSearch,
        iconClass: 'text-slate-300',
        bar: 'bg-indigo-300',
        title: 'Analysis complete',
      }
    : null
  const ResultHeaderIcon = resultHeader?.icon
  const confidencePct = result ? formatConfidencePercent(result.confidence) : null
  const sourceLabel = result ? formatSourceLabel(result.source) : null

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 border-b border-white/[0.08] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/80">
              Detection workspace
            </p>
            <code className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-medium text-slate-400">
              POST /analyze
            </code>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-slate-100 sm:text-3xl">
            Test a piece of text
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Analyze a post or comment against the progress saved for a protected
            show.
          </p>
        </div>

        {isMockMode && (
          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-md bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Mock analysis mode</span>
          </span>
        )}
      </section>

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200"
        >
          {loadError}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        <form
          onSubmit={handleAnalyze}
          noValidate
          className="rounded-xl border border-white/[0.08] bg-[#1d2028] p-5 sm:p-7 xl:col-span-7"
        >
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-5">
            <div>
              <h3 className="text-sm font-medium text-slate-100">
                Analysis Workspace
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Select a protected show, content type, and paste sample text.
              </p>
            </div>
            {selectedShow && (
              <span className="hidden shrink-0 rounded-md bg-indigo-300/10 px-2.5 py-1.5 text-[11px] font-medium text-indigo-200 sm:inline-flex">
                <span>S{selectedShow.season} E{selectedShow.episode}</span>
              </span>
            )}
          </div>

          <div className="mt-6 space-y-5">
            {/* Protected Show Selector */}
            <div>
              <label
                htmlFor="lab-show-select"
                className="mb-2 block text-xs font-medium text-slate-300"
              >
                Protected Show
              </label>
              {isLoadingShows ? (
                <div className="h-11 w-full animate-pulse rounded-lg bg-white/[0.06]" />
              ) : protectedShows.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.1] bg-white/[0.02] px-3.5 py-3 text-xs text-slate-400">
                  <Tv className="h-4 w-4 shrink-0 text-slate-500" />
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
                  className={`w-full rounded-lg border bg-white/[0.03] px-3.5 py-3 text-sm font-medium text-slate-100 [color-scheme:dark] transition-colors focus:border-indigo-300/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-indigo-300/10 disabled:opacity-50 ${
                    validationErrors.show
                      ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                      : 'border-white/[0.1]'
                  }`}
                >
                  {protectedShows.map((item) => (
                    <option
                      key={item.show}
                      value={item.show}
                      className="bg-[#1d2028] text-slate-100"
                    >
                      {item.show} (S{item.season} E{item.episode})
                    </option>
                  ))}
                </select>
              )}
              {validationErrors.show && (
                <p className="mt-1.5 text-xs text-rose-300">
                  {validationErrors.show}
                </p>
              )}
            </div>

            {/* Content Type + Optional Subreddit */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="lab-content-type"
                  className="mb-2 block text-xs font-medium text-slate-300"
                >
                  Content Type
                </label>
                <select
                  id="lab-content-type"
                  value={contentType}
                  onChange={(event) => setContentType(event.target.value)}
                  disabled={isAnalyzing}
                  className="w-full rounded-lg border border-white/[0.1] bg-white/[0.03] px-3.5 py-3 text-sm font-medium text-slate-100 [color-scheme:dark] transition-colors focus:border-indigo-300/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-indigo-300/10 disabled:opacity-50"
                >
                  <option value="post" className="bg-[#1d2028] text-slate-100">
                    Post
                  </option>
                  <option
                    value="comment"
                    className="bg-[#1d2028] text-slate-100"
                  >
                    Comment
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="lab-subreddit"
                  className="mb-2 block text-xs font-medium text-slate-300"
                >
                  Subreddit{' '}
                  <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="lab-subreddit"
                  type="text"
                  value={subreddit}
                  onChange={(event) => setSubreddit(event.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g. r/StrangerThings"
                  className="w-full rounded-lg border border-white/[0.1] bg-white/[0.03] px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-indigo-300/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-indigo-300/10 disabled:opacity-50"
                />
              </div>
            </div>

            {/* Sample Textarea */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="lab-sample-text"
                  className="text-xs font-medium text-slate-300"
                >
                  Sample Reddit Text
                </label>
                <div className="tabular-nums flex items-center gap-2.5 text-[11px] text-slate-500">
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
                className={`w-full resize-y rounded-lg border bg-white/[0.03] px-4 py-4 text-sm leading-6 text-slate-100 placeholder:text-slate-500 transition-colors focus:bg-white/[0.05] focus:outline-none focus:ring-2 disabled:opacity-50 ${
                  validationErrors.text
                    ? 'border-rose-300/40 focus:border-rose-300/60 focus:ring-rose-300/10'
                    : 'border-white/[0.1] focus:border-indigo-300/50 focus:ring-indigo-300/10'
                }`}
              />
              {validationErrors.text && (
                <p className="mt-1.5 text-xs text-rose-300">
                  {validationErrors.text}
                </p>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.07] pt-5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!canClear || isAnalyzing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
                <button
                  type="submit"
                  disabled={
                    isAnalyzing || isLoadingShows || protectedShows.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-300/15 px-5 py-2.5 text-xs font-medium text-indigo-100 transition-colors hover:bg-indigo-300/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Analyzing…</span>
                    </>
                  ) : (
                    <>
                      <ScanSearch className="h-4 w-4" />
                      <span>Analyze Text</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>

        <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#1d2028] p-5 sm:p-7 xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-5">
            <div>
              <h3 className="text-sm font-medium text-slate-100">
                Inspection Output
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Classification details returned by the API layer.
              </p>
            </div>
            <ScanSearch className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>

          <div className="mt-5 flex-1">
            {isAnalyzing ? (
              <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-lg border border-indigo-300/15 bg-indigo-300/[0.04] p-6 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-200" />
                <p className="mt-4 text-sm font-medium text-slate-100">
                  Scanning sample text…
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Waiting for a response from the analysis service.
                </p>
              </div>
            ) : analyzeError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-300/20 bg-rose-400/[0.07] p-5 text-sm text-rose-200"
              >
                <p className="font-semibold">Analysis Error</p>
                <p className="mt-1.5 text-xs leading-relaxed text-rose-200/80">
                  {analyzeError}
                </p>
              </div>
            ) : !result ? (
              <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.1] bg-white/[0.02] p-6 text-center">
                <FlaskConical className="h-5 w-5 text-slate-500" />
                <p className="mt-4 text-sm font-medium text-slate-200">
                  Ready to inspect
                </p>
                <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
                  Choose a show, paste sample text, and click{' '}
                  <strong className="font-medium text-slate-300">
                    Analyze Text
                  </strong>{' '}
                  to view the returned result card.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {result.isMockResponse && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300/20 bg-amber-400/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-200">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>
                      <strong>Sample/mock response only.</strong> Gemini AI is not
                      connected—this placeholder verifies the UI and API flow.
                    </span>
                  </div>
                )}

                <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">
                  {/* Distinct Classification Header */}
                  <div
                    className={`flex items-center justify-between gap-3 border-b px-4 py-3.5 ${resultHeader.wrap}`}
                  >
                    <div className="flex items-center gap-2">
                      <ResultHeaderIcon
                        className={`h-4 w-4 shrink-0 ${resultHeader.iconClass}`}
                        strokeWidth={2.2}
                      />
                      <span className="text-xs font-medium text-slate-100">
                        {resultHeader.title}
                      </span>
                    </div>
                    <ClassificationBadge
                      classification={result.classification}
                      size="sm"
                      variant="dark"
                    />
                  </div>

                  {/* Structured Details */}
                  <div className="divide-y divide-white/[0.07] p-4 text-xs">
                    {(result.show || result.analyzedShow) && (
                      <div className="pb-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Protected Show Context
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-100">
                            {result.show || result.analyzedShow}
                          </span>
                          {result.analyzedProgress && (
                            <span className="rounded-md bg-white/[0.06] px-2 py-1 text-[11px] font-medium text-slate-300">
                              {result.analyzedProgress}
                            </span>
                          )}
                          {result.analyzedContentType && (
                            <span className="rounded-md bg-indigo-300/10 px-2 py-1 text-[11px] font-medium capitalize text-indigo-200">
                              {result.analyzedContentType}
                            </span>
                          )}
                          {result.analyzedSubreddit && (
                            <span className="rounded-md bg-white/[0.06] px-2 py-1 text-[11px] font-medium text-slate-300">
                              {result.analyzedSubreddit}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {confidencePct !== null && (
                      <div className="py-3.5">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                            Confidence
                          </p>
                          <span className="tabular-nums text-sm font-medium text-slate-100">
                            {confidencePct}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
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
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                            Source
                          </p>
                          <span className="inline-flex items-center rounded-md bg-indigo-300/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200">
                            {sourceLabel}
                          </span>
                        </div>
                      </div>
                    )}

                    {result.reason && (
                      <div className="pt-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Reason
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-slate-300">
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
