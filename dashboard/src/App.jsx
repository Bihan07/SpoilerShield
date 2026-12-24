import { useCallback, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { ToastProvider } from './components/ToastProvider'
import Overview from './pages/Overview'
import ProtectedShows from './pages/ProtectedShows'
import ProtectionSettings from './pages/ProtectionSettings'
import ActivityHistory from './pages/ActivityHistory'
import DetectionLab from './pages/DetectionLab'
import { getSettings } from './services/api'

const SECTION_PAGES = {
  overview: Overview,
  shows: ProtectedShows,
  settings: ProtectionSettings,
  activity: ActivityHistory,
  lab: DetectionLab,
}

function App() {
  const [activeSection, setActiveSection] = useState('overview')
  const [protectionStatus, setProtectionStatus] = useState({
    protectionEnabled: true,
    redditEnabled: true,
    showCount: null,
  })

  const syncSettingsSummary = useCallback((settingsData) => {
    if (!settingsData) return
    setProtectionStatus({
      protectionEnabled: Boolean(settingsData.protectionEnabled),
      redditEnabled: Boolean(settingsData.redditEnabled),
      showCount: Array.isArray(settingsData.protectedShows)
        ? settingsData.protectedShows.length
        : 0,
    })
  }, [])

  useEffect(() => {
    let isMounted = true

    async function loadSummary() {
      try {
        const data = await getSettings()
        if (!isMounted) return
        syncSettingsSummary(data)
      } catch {
        // Individual pages handle and display detailed fetch errors
      }
    }

    loadSummary()
    return () => {
      isMounted = false
    }
  }, [syncSettingsSummary])

  const ActivePage = SECTION_PAGES[activeSection] ?? Overview

  return (
    <ToastProvider>
      <Layout
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        protectionStatus={protectionStatus}
      >
        <ActivePage
          onNavigate={setActiveSection}
          onSettingsSync={syncSettingsSummary}
        />
      </Layout>
    </ToastProvider>
  )
}

export default App
