import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  EyeOff,
  Globe,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import ToggleSwitch from '../components/ToggleSwitch'
import { useToast } from '../components/ToastProvider'
import { getSettings, isMockMode, saveSettings } from '../services/api'

const SENSITIVITY_OPTIONS = [
  {
    value: 'low',
    label: 'Low',
    level: 1,
    activeBar: 'bg-emerald-500',
    description:
      'Flags only clear, major plot reveals to keep false alarms to a minimum.',
  },
  {
    value: 'medium',
    label: 'Medium',
    level: 2,
    recommended: true,
    activeBar: 'bg-indigo-600',
    description:
      'Balances catching likely spoilers without blurring harmless discussions.',
  },
  {
    value: 'high',
    label: 'High',
    level: 3,
    activeBar: 'bg-violet-600',
    description:
      'Flags subtle hints, theories, and vague references beyond your progress.',
  },
]

function normalizeSensitivity(value) {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value
  }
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

function ProtectionSettings({ onSettingsSync }) {
  const [savedSettings, setSavedSettings] = useState(null)
  const [draft, setDraft] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const { showToast } = useToast()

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
        onSettingsSync?.(data)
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
  }, [onSettingsSync])

  const savedPreferences = savedSettings ? extractPreferences(savedSettings) : null
  const hasUnsavedChanges = Boolean(
    draft &&
      savedPreferences &&
      (draft.protectionEnabled !== savedPreferences.protectionEnabled ||
        draft.sensitivity !== savedPreferences.sensitivity ||
        draft.redditEnabled !== savedPreferences.redditEnabled ||
        draft.blurPotentialSpoilers !== savedPreferences.blurPotentialSpoilers),
  )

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
    showToast({
      title: 'Changes discarded',
      message: 'Restored your last saved protection settings.',
      variant: 'info',
    })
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
      onSettingsSync?.(updated)
      setFeedback('Protection settings saved.')
      showToast({
        title: 'Settings saved',
        message: 'Your protection preferences have been updated.',
        variant: 'success',
      })
    } catch (err) {
      const message = err.message || 'Could not save settings. Please try again.'
      setError(message)
      showToast({
        title: 'Save failed',
        message,
        variant: 'error',
      })
    } finally {
      setIsSaving(false)
    }
  }

  const isProtectionActive = draft?.protectionEnabled ?? false

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-700 ring-1 ring-indigo-200/70">
              <ShieldCheck className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Protection Preferences
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
                Fine-tune how SpoilerShield monitors and blurs spoilers. Updating
                preferences never modifies your protected shows list.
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
            {!isLoading && draft && (
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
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

      {/* Inline Feedback & Error Alerts */}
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
              className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6"
            >
              <div className="space-y-2.5">
                <div className="h-4 w-44 animate-pulse rounded bg-slate-200/80" />
                <div className="h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Master Protection Card */}
          <section
            className={`shadow-card rounded-2xl border bg-white p-6 transition-colors ${
              draft.protectionEnabled
                ? 'border-emerald-200/80'
                : 'border-slate-200/80'
            }`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 transition-colors ${
                    draft.protectionEnabled
                      ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/70'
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
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                        draft.protectionEnabled
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {draft.protectionEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Master switch to enable or temporarily pause spoiler protection
                    across supported platforms.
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
          <section className="shadow-card rounded-2xl border border-slate-200/80 bg-white p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70">
                <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Detection Sensitivity
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Select how aggressively SpoilerShield evaluates content against
                  your watched episode progress.
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Detection sensitivity"
              className="mt-5 grid gap-3.5 sm:grid-cols-3"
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
                    className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/55 shadow-xs ring-1 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            isSelected ? 'text-indigo-800' : 'text-slate-900'
                          }`}
                        >
                          {option.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {option.recommended && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Default
                            </span>
                          )}
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-600'
                                : 'border-slate-300 bg-white'
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected && (
                              <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Visual Intensity Meter */}
                      <div
                        className="mt-3 flex items-center gap-1"
                        aria-hidden="true"
                      >
                        {[1, 2, 3].map((bar) => (
                          <span
                            key={bar}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              bar <= option.level
                                ? isSelected
                                  ? option.activeBar
                                  : 'bg-slate-400'
                                : 'bg-slate-100'
                            }`}
                          />
                        ))}
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-slate-500">
                        {option.description}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Platform & Display Preferences (Separate Attractive Cards) */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Reddit Protection Card */}
            <section className="shadow-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 ring-1 ring-violet-200/70">
                    <Globe className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="reddit-protection-toggle"
                        className="text-sm font-semibold text-slate-900"
                      >
                        Reddit Protection
                      </label>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                          draft.redditEnabled
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        {draft.redditEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                      Automatically scan Reddit posts and comments once the Chrome
                      extension is connected.
                    </p>
                  </div>
                </div>

                <ToggleSwitch
                  id="reddit-protection-toggle"
                  label="Enable or disable Reddit protection"
                  checked={draft.redditEnabled}
                  onChange={(nextValue) => updateField('redditEnabled', nextValue)}
                  disabled={isSaving}
                />
              </div>

              {!draft.protectionEnabled && draft.redditEnabled && (
                <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/70">
                  Reddit scanning will resume when master Spoiler Protection is enabled.
                </p>
              )}
            </section>

            {/* Blur Potential Spoilers Card */}
            <section className="shadow-card flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70">
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="blur-potential-toggle"
                        className="text-sm font-semibold text-slate-900"
                      >
                        Blur Potential Spoilers
                      </label>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                          draft.blurPotentialSpoilers
                            ? 'bg-indigo-50 text-indigo-700 ring-indigo-200/80'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        {draft.blurPotentialSpoilers ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                      Keep flagged potential spoilers blurred behind a
                      click-to-reveal overlay instead of showing them immediately.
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
            </section>
          </div>

          {/* Prominent Save Action Bar */}
          <section
            className={`shadow-card sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border px-5 py-4 backdrop-blur-md transition-colors sm:flex-row sm:items-center sm:justify-between ${
              hasUnsavedChanges
                ? 'border-amber-200/90 bg-white/95 ring-1 ring-amber-200/40'
                : 'border-slate-200/80 bg-white/95'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs">
              {hasUnsavedChanges ? (
                <>
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
                  </span>
                  <span className="font-semibold text-amber-800">
                    Unsaved changes ready to apply
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span className="text-slate-600">
                    All preferences saved ·{' '}
                    <span className="font-medium text-slate-800">
                      {savedSettings?.protectedShows?.length ?? 0} protected shows
                    </span>{' '}
                    preserved
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDiscard}
                disabled={!hasUnsavedChanges || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!hasUnsavedChanges || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition-all hover:from-indigo-800 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Save className="h-3.5 w-3.5" />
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
