import { useCallback, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { ToastProvider } from './components/ToastProvider'
import Overview from './pages/Overview'
import ProtectedShows from './pages/ProtectedShows'
import ActivityHistory from './pages/ActivityHistory'
import DetectionLab from './pages/DetectionLab'
import { getHealth, getSettings, isMockMode } from './services/api'
import { getLocalPreferences } from './services/preferences'
import { useAuth } from './contexts/AuthContext'

const SECTION_PAGES = {
  overview: Overview,
  shows: ProtectedShows,
  activity: ActivityHistory,
  lab: DetectionLab,
}

function App() {
  const {
    user,
    loading: isAuthLoading,
    error: authError,
    retry: retryAuthentication,
  } = useAuth()
  const userId = user?.id
  const [activeSection, setActiveSection] = useState('overview')
  const [preferencesState, setPreferencesState] = useState(() => ({
    userId: null,
    value: getLocalPreferences(),
  }))
  const preferences =
    preferencesState.userId === userId
      ? preferencesState.value
      : getLocalPreferences(userId)
  const [showCountState, setShowCountState] = useState({
    userId: null,
    value: null,
  })
  const showCount =
    showCountState.userId === userId ? showCountState.value : null
  const [backendStatus, setBackendStatus] = useState(
    isMockMode ? 'mock' : 'checking',
  )

  const syncShowsSummary = useCallback((showsOrSettings) => {
    if (Array.isArray(showsOrSettings)) {
      setShowCountState({ userId, value: showsOrSettings.length })
      return
    }
    if (Array.isArray(showsOrSettings?.protectedShows)) {
      setShowCountState({
        userId,
        value: showsOrSettings.protectedShows.length,
      })
    }
  }, [userId])

  useEffect(() => {
    setPreferencesState({
      userId,
      value: getLocalPreferences(userId),
    })
  }, [userId])

  const checkBackendHealth = useCallback(async () => {
    if (isMockMode) {
      setBackendStatus('mock')
      return true
    }

    setBackendStatus('checking')

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await getHealth()
        setBackendStatus('connected')
        return true
      } catch {
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 5000))
        }
      }
    }

    setBackendStatus('unavailable')
    return false
  }, [])

  useEffect(() => {
    if (isAuthLoading || authError || !userId) {
      return
    }

    let isMounted = true

    async function loadInitialShellState() {
      const connected = await checkBackendHealth()

      if (!isMounted || !connected) return

      try {
        const settings = await getSettings(userId)

        if (isMounted) {
          syncShowsSummary(settings)
        }
      } catch (error) {
        console.error('Could not load initial settings:', error)
      }
    }

    loadInitialShellState()

    return () => {
      isMounted = false
    }
  }, [
    authError,
    isAuthLoading,
    userId,
    checkBackendHealth,
    syncShowsSummary,
  ])

  const ActivePage = SECTION_PAGES[activeSection] ?? Overview
  const dashboardContent = isAuthLoading ? (
    <section
      role="status"
      className="rounded-lg border border-[#292929] bg-[#111111] px-5 py-8 text-sm text-[#b8b8b8]"
    >
      Creating your anonymous SpoilerShield session…
    </section>
  ) : authError || !user ? (
    <section
      role="alert"
      className="rounded-lg border border-rose-300/20 bg-[#111111] px-5 py-6"
    >
      <h2 className="text-sm font-semibold text-white">
        Could not start your anonymous session
      </h2>
      <p className="mt-2 text-sm text-[#b8b8b8]">
        {authError || 'No authenticated session is available.'}
      </p>
      <button
        type="button"
        onClick={retryAuthentication}
        className="mt-4 rounded-lg bg-[#FEFE2F] px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-[#f1f12b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEFE2F]"
      >
        Try again
      </button>
    </section>
  ) : (
    <ActivePage
      key={userId}
      onNavigate={setActiveSection}
      onShowsSync={syncShowsSummary}
      userId={userId}
      preferences={preferences}
      backendStatus={backendStatus}
      onRetryHealth={checkBackendHealth}
    />
  )

  const protectionStatus = {
    protectionEnabled: preferences.protectionEnabled,
    redditEnabled: preferences.redditEnabled,
    sensitivity: preferences.sensitivity,
    showCount,
    backendStatus,
  }

  return (
    <ToastProvider key={userId ?? 'unauthenticated'}>
      <Layout
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        protectionStatus={protectionStatus}
        onRetryHealth={checkBackendHealth}
      >
        {dashboardContent}
      </Layout>
    </ToastProvider>
  )
}

export default App
