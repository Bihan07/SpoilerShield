const TONE_STYLES = {
  indigo: {
    iconWrap: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
    accent: 'bg-indigo-600',
  },
  violet: {
    iconWrap: 'bg-violet-50 text-violet-700 ring-violet-200/70',
    accent: 'bg-violet-600',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
    accent: 'bg-emerald-500',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-700 ring-amber-200/70',
    accent: 'bg-amber-500',
  },
  rose: {
    iconWrap: 'bg-rose-50 text-rose-700 ring-rose-200/70',
    accent: 'bg-rose-500',
  },
  slate: {
    iconWrap: 'bg-slate-100 text-slate-600 ring-slate-200/80',
    accent: 'bg-slate-400',
  },
}

function StatCard({
  label,
  value,
  description,
  icon: Icon,
  iconTone = 'indigo',
  badge,
}) {
  const tone = TONE_STYLES[iconTone] ?? TONE_STYLES.indigo

  return (
    <article className="shadow-card group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-card-hover">
      <span
        className={`absolute inset-x-0 top-0 h-[3px] opacity-80 transition-opacity duration-200 group-hover:opacity-100 ${tone.accent}`}
        aria-hidden="true"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-medium text-slate-500">{label}</span>
          {badge && (
            <span className="mt-1.5 block w-fit rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
              {badge}
            </span>
          )}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105 ${tone.iconWrap}`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
      </div>

      <p className="tabular-nums mt-4 text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
        {description}
      </p>
    </article>
  )
}

export default StatCard
