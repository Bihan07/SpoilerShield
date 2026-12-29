import { useEffect, useState } from 'react'
import Sidebar from './Sidebar'
import TopHeader from './TopHeader'
import { NAV_ITEMS } from '../config/navigation'

function Layout({
  activeSection,
  onSelectSection,
  protectionStatus,
  onRetryHealth,
  children,
}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const currentNavItem =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0]

  const handleSelectSection = (sectionId) => {
    onSelectSection(sectionId)
    setIsMobileMenuOpen(false)
  }

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div className="flex min-h-screen bg-[var(--color-surface)] text-[var(--color-text-primary)]">
      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#101218]/75 backdrop-blur-[3px] transition-opacity lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        protectionStatus={protectionStatus}
        onRetryHealth={onRetryHealth}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          title={currentNavItem.title}
          subtitle={currentNavItem.subtitle}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
          protectionEnabled={protectionStatus?.protectionEnabled ?? true}
          backendStatus={protectionStatus?.backendStatus ?? 'mock'}
        />

        <main className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          <div key={activeSection} className="page-enter mx-auto w-full max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

export default Layout
