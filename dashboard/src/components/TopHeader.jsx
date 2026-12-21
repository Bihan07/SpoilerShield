import { Menu, ShieldCheck } from 'lucide-react'

function TopHeader({ title, subtitle, onOpenMenu }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
              {title}
            </h1>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 sm:text-sm">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Protection Status Indicator */}
        <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2.2} />
          <span className="hidden sm:inline">Protection Active</span>
          <span className="sm:hidden">Active</span>
        </div>
      </div>
    </header>
  )
}

export default TopHeader
