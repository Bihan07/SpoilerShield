import { Tv, Plus, Search } from 'lucide-react'
import SectionPlaceholderCard from '../components/SectionPlaceholderCard'

function ProtectedShows() {
  return (
    <div className="space-y-6">
      <SectionPlaceholderCard
        icon={Tv}
        badge="Layout Preview"
        title="Protected Shows & Movies"
        description="This section will let you search, add, and remove movies and TV shows—and track the latest season and episode you have watched using the shared SpoilerShield data format."
        highlights={[
          'Search protected list',
          'Add TV show or movie',
          'Remove entries',
          'Season & episode progress',
          'Shared extension format',
        ]}
      />

      {/* Toolbar Preview */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-400">
          <Search className="h-4 w-4 shrink-0" />
          <span>Search bar will go here</span>
        </div>
        <div className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-50 px-4 py-2.5 text-sm font-medium text-indigo-400 ring-1 ring-indigo-100">
          <Plus className="h-4 w-4" />
          <span>Add Show</span>
        </div>
      </div>

      {/* Show Card Grid Preview */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((slot) => (
          <div
            key={slot}
            className="rounded-2xl border border-dashed border-slate-200 bg-white p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="h-4 w-32 rounded bg-slate-200/80" />
                <div className="h-3 w-20 rounded bg-slate-200/60" />
              </div>
              <div className="h-6 w-16 rounded-full bg-slate-100" />
            </div>
            <div className="mt-6 space-y-2 border-t border-slate-100 pt-4">
              <div className="h-2.5 w-full rounded bg-slate-100" />
              <div className="h-2 w-2/3 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ProtectedShows
