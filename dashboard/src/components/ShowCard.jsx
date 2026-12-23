import { Pencil, ShieldCheck, Trash2, Tv } from 'lucide-react'

function ShowCard({ showItem, onEdit, onRemove }) {
  const { show, season, episode } = showItem

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-150 hover:border-slate-300/90 hover:shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <Tv className="h-5 w-5" strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-900" title={show}>
                {show}
              </h3>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
                <ShieldCheck className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                <span>Protected</span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(showItem)}
              aria-label={`Edit progress for ${show}`}
              title={`Edit progress for ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <Pencil className="h-4 w-4" strokeWidth={1.9} />
            </button>

            <button
              type="button"
              onClick={() => onRemove(showItem)}
              aria-label={`Remove ${show}`}
              title={`Remove ${show}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.9} />
            </button>
          </div>
        </div>

        {/* Viewing Progress Summary */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Season</p>
            <p className="mt-0.5 text-lg font-semibold tracking-tight text-slate-900">
              {season}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Latest Watched</p>
            <p className="mt-0.5 text-lg font-semibold tracking-tight text-slate-900">
              Ep {episode}
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        Watched through <span className="font-medium text-slate-700">S{season} E{episode}</span> — later plot points are protected.
      </p>
    </article>
  )
}

export default ShowCard
