import { useCallback, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { ToastProvider } from './components/ToastProvider'
import Overview from './pages/Overview'
import ProtectedShows from './pages/ProtectedShows'
import ProtectionSettings from './pages/ProtectionSettings'
import ActivityHistory from './pages/ActivityHistory'
import DetectionLab from './pages/DetectionLab'
import { getHealth, getSettings, isMockMode } from './services/api'
import { getLocalPreferences } from './services/preferences'

const SECTION_PAGES = {
  overview: Overview,
  shows: ProtectedShows,
  settings: ProtectionSettings,
  activity: ActivityHistory,
  lab: DetectionLab,
}

function App() {
  const [activeSection, setActiveSection] = useState('overview')
  const [preferences, setPreferences] = useState(() => getLocalPreferences())
  const [showCount, setShowCount] = useState(null)
  const [backendStatus, setBackendStatus] = useState(
    isMockMode ? 'mock' : 'checking',
  )

  const syncShowsSummary = useCallback((showsOrSettings) => {
    if (Array.isArray(showsOrSettings)) {
      setShowCount(showsOrSettings.length)
      return
    }
    if (Array.isArray(showsOrSettings?.protectedShows)) {
      setShowCount(showsOrSettings.protectedShows.length)
    }
  }, [])

  const syncPreferencesSummary = useCallback((nextPreferences) => {
    if (!nextPreferences) return
    setPreferences(nextPreferences)
  }, [])

  const checkBackendHealth = useCallback(async () => {
    if (isMockMode) {
      setBackendStatus('mock')
      return
    }
    setBackendStatus('checking')
    try {
      await getHealth()
      setBackendStatus('connected')
    } catch {
      setBackendStatus('unavailable')
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    async function loadInitialShellState() {
      try {
        const [healthResult, settingsResult] = await Promise.allSettled([
          getHealth(),
          getSettings(),
        ])

        if (!isMounted) return

        if (isMockMode) {
          setBackendStatus('mock')
        } else if (healthResult.status === 'fulfilled') {
          setBackendStatus('connected')
        } else {
          setBackendStatus('unavailable')
        }

        if (settingsResult.status === 'fulfilled') {
          syncShowsSummary(settingsResult.value)
        }
      } catch {
        if (isMounted && !isMockMode) {
          setBackendStatus('unavailable')
        }
      }
    }

    loadInitialShellState()
    return () => {
      isMounted = false
    }
  }, [syncShowsSummary])

  const ActivePage = SECTION_PAGES[activeSection] ?? Overview

  const protectionStatus = {
    protectionEnabled: preferences.protectionEnabled,
    redditEnabled: preferences.redditEnabled,
    sensitivity: preferences.sensitivity,
    showCount,
    backendStatus,
  }

  return (
    <ToastProvider>
      <Layout
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        protectionStatus={protectionStatus}
        onRetryHealth={checkBackendHealth}
      >
        <ActivePage
          onNavigate={setActiveSection}
          onShowsSync={syncShowsSummary}
          onPreferencesSync={syncPreferencesSummary}
          backendStatus={backendStatus}
          onRetryHealth={checkBackendHealth}
        />
      </Layout>
    </ToastProvider>
  )
}

export default App
