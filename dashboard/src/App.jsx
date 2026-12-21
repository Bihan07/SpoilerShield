import { useState } from 'react'
import Layout from './components/Layout'
import Overview from './pages/Overview'
import ProtectedShows from './pages/ProtectedShows'
import ProtectionSettings from './pages/ProtectionSettings'
import ActivityHistory from './pages/ActivityHistory'
import DetectionLab from './pages/DetectionLab'

const SECTION_PAGES = {
  overview: Overview,
  shows: ProtectedShows,
  settings: ProtectionSettings,
  activity: ActivityHistory,
  lab: DetectionLab,
}

function App() {
  const [activeSection, setActiveSection] = useState('overview')
  const ActivePage = SECTION_PAGES[activeSection] ?? Overview

  return (
    <Layout activeSection={activeSection} onSelectSection={setActiveSection}>
      <ActivePage />
    </Layout>
  )
}

export default App
