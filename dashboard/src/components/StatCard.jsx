function StatCard({ label, value, description, icon: Icon, iconTone = 'indigo' }) {
  const toneClasses = {
    indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    rose: 'bg-rose-50 text-rose-600 ring-rose-100',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200',
  }

  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-150 hover:border-slate-300/90 hover:shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
            toneClasses[iconTone] ?? toneClasses.indigo
          }`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
      </div>

      <p className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
    </article>
  )
}

export default StatCard
