import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  EyeOff,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import ToggleSwitch from '../components/ToggleSwitch'
import { getSettings, isMockMode, saveSettings } from '../services/api'

const SENSITIVITY_OPTIONS = [
  {
    value: 'low',
    label: 'Low',
    description:
      'Flags only clear, major plot reveals to keep false alarms to a minimum.',
  },
  {
    value: 'medium',
    label: 'Medium',
    recommended: true,
    description:
      'Balances catching likely spoilers without blurring harmless discussions.',
  },
  {
    value: 'high',
    label: 'High',
    description:
      'Flags subtle hints, theories, and vague references beyond your progress.',
  },
]

function normalizeSensitivity(value) {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value
  }
  // Support legacy placeholder labels gracefully
  if (value === 'relaxed') return 'low'
  if (value === 'strict') return 'high'
  return 'medium'
}

function extractPreferences(data) {
  return {
    protectionEnabled: Boolean(data?.protectionEnabled),
    sensitivity: normalizeSensitivity(data?.sensitivity),
    redditEnabled: Boolean(data?.redditEnabled),
    blurPotentialSpoilers: Boolean(data?.blurPotentialSpoilers),
  }
}

function ProtectionSettings() {
  const [savedSettings, setSavedSettings] = useState(null)
  const [draft, setDraft] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadSettings() {
      try {
        setIsLoading(true)
        setError('')
        const data = await getSettings()
        if (!isMounted) return
        setSavedSettings(data)
        setDraft(extractPreferences(data))
      } catch (err) {
        if (!isMounted) return
        setError(err.message || 'Could not load protection settings.')
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadSettings()
    return () => {
      isMounted = false
    }
  }, [])

  const savedPreferences = savedSettings ? extractPreferences(savedSettings) : null
  const hasUnsavedChanges = Boolean(
    draft &&
      savedPreferences &&
      (draft.protectionEnabled !== savedPreferences.protectionEnabled ||
        draft.sensitivity !== savedPreferences.sensitivity ||
        draft.redditEnabled !== savedPreferences.redditEnabled ||
        draft.blurPotentialSpoilers !== savedPreferences.blurPotentialSpoilers),
  )

  // Warn before accidentally closing/refreshing the tab with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return

    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 3500)
    return () => clearTimeout(timer)
  }, [feedback])

  const updateField = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
    setError('')
    setFeedback('')
  }

  const handleDiscard = () => {
    if (!savedSettings) return
    setDraft(extractPreferences(savedSettings))
    setError('')
    setFeedback('')
  }

  const handleSave = async () => {
    if (!savedSettings || !draft || !hasUnsavedChanges || isSaving) return

    setIsSaving(true)
    setError('')
    setFeedback('')
    try {
      // Preserve `protectedShows` and any other existing fields on the settings object
      const nextSettings = {
        ...savedSettings,
        protectionEnabled: draft.protectionEnabled,
        sensitivity: draft.sensitivity,
        redditEnabled: draft.redditEnabled,
        blurPotentialSpoilers: draft.blurPotentialSpoilers,
      }
      const updated = await saveSettings(nextSettings)
      setSavedSettings(updated)
      setDraft(extractPreferences(updated))
      setFeedback('Protection settings saved.')
    } catch (err) {
      setError(err.message || 'Could not save settings. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const isProtectionActive = draft?.protectionEnabled ?? false

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <ShieldCheck className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Protection Preferences
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Control when SpoilerShield protects you and how strictly it flags
                potential spoilers. Changes apply across your dashboard session and
                keep your protected shows untouched.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isMockMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
                <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                <span>Sample Data</span>
              </span>
            )}
            {!isLoading && draft && (
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  isProtectionActive
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isProtectionActive ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isProtectionActive ? 'Protection Active' : 'Protection Paused'}
                </span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Feedback & Error Alerts */}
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

      {isLoading || !draft ? (
        <div className="space-y-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="h-4 w-40 animate-pulse rounded bg-slate-200/80" />
                <div className="h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Core Protection Status Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
                    draft.protectionEnabled
                      ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                      : 'bg-slate-100 text-slate-500 ring-slate-200'
                  }`}
                >
                  {draft.protectionEnabled ? (
                    <ShieldCheck className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <ShieldAlert className="h-5 w-5" strokeWidth={2} />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="protection-enabled-toggle"
                      className="text-sm font-semibold text-slate-900"
                    >
                      Spoiler Protection
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                        draft.protectionEnabled
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {draft.protectionEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Master switch to turn spoiler protection on or temporarily pause
                    scanning across supported sites.
                  </p>
                </div>
              </div>

              <ToggleSwitch
                id="protection-enabled-toggle"
                label="Enable or disable spoiler protection"
                checked={draft.protectionEnabled}
                onChange={(nextValue) => updateField('protectionEnabled', nextValue)}
                disabled={isSaving}
              />
            </div>
          </section>

          {/* Detection Sensitivity Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                <SlidersHorizontal className="h-5 w-5" strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Detection Sensitivity
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Choose how cautiously SpoilerShield evaluates text against your
                  watched episode progress.
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Detection sensitivity"
              className="mt-5 grid gap-3 sm:grid-cols-3"
            >
              {SENSITIVITY_OPTIONS.map((option) => {
                const isSelected = draft.sensitivity === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSaving}
                    onClick={() => updateField('sensitivity', option.value)}
                    className={`flex flex-col rounded-xl border p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          isSelected ? 'text-indigo-700' : 'text-slate-900'
                        }`}
                      >
                        {option.label}
                      </span>
                      {option.recommended && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      {option.description}
                    </p>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Platform & Display Preferences */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="divide-y divide-slate-100">
              {/* Reddit Protection */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="reddit-protection-toggle"
                      className="text-sm font-semibold text-slate-900"
                    >
                      Reddit Protection
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                        draft.redditEnabled
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {draft.redditEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Scan Reddit posts and comments automatically once the Chrome
                    extension is connected.
                  </p>
                  {!draft.protectionEnabled && draft.redditEnabled && (
                    <p className="text-[11px] text-amber-700">
                      Reddit scanning will resume when Spoiler Protection is enabled.
                    </p>
                  )}
                </div>

                <ToggleSwitch
                  id="reddit-protection-toggle"
                  label="Enable or disable Reddit protection"
                  checked={draft.redditEnabled}
                  onChange={(nextValue) => updateField('redditEnabled', nextValue)}
                  disabled={isSaving}
                />
              </div>

              {/* Blur Potential Spoilers */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 sm:flex">
                    <EyeOff className="h-4 w-4" />
                  </span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="blur-potential-toggle"
                        className="text-sm font-semibold text-slate-900"
                      >
                        Keep Potential Spoilers Blurred
                      </label>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                          draft.blurPotentialSpoilers
                            ? 'bg-indigo-50 text-indigo-700 ring-indigo-200/80'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        {draft.blurPotentialSpoilers ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-500">
                      Blur flagged potential spoilers behind a click-to-reveal
                      warning instead of showing them right away.
                    </p>
                  </div>
                </div>

                <ToggleSwitch
                  id="blur-potential-toggle"
                  label="Keep potential spoilers blurred"
                  checked={draft.blurPotentialSpoilers}
                  onChange={(nextValue) =>
                    updateField('blurPotentialSpoilers', nextValue)
                  }
                  disabled={isSaving}
                />
              </div>
            </div>
          </section>

          {/* Save Action Bar */}
          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs">
              {hasUnsavedChanges ? (
                <>
                  <span
                    className="h-2 w-2 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-amber-700">
                    You have unsaved changes
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span className="text-slate-500">
                    All preferences are saved ({savedSettings?.protectedShows?.length ?? 0}{' '}
                    protected shows preserved)
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDiscard}
                disabled={!hasUnsavedChanges || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!hasUnsavedChanges || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default ProtectionSettings
