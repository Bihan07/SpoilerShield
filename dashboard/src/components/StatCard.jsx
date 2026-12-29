const TONE_STYLES = {
  indigo: {
    icon: 'text-indigo-200',
  },
  violet: {
    icon: 'text-violet-200',
  },
  emerald: {
    icon: 'text-emerald-300',
  },
  amber: {
    icon: 'text-amber-300',
  },
  rose: {
    icon: 'text-rose-300',
  },
  slate: {
    icon: 'text-slate-400',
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
    <article className="rounded-xl border border-white/[0.08] bg-[#1d2028] p-5 transition-colors duration-200 hover:border-white/[0.14]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-medium tracking-wide text-slate-400">{label}</span>
          {badge && (
            <span className="mt-1.5 block w-fit text-[10px] font-medium text-slate-500">
              {badge}
            </span>
          )}
        </div>
        <Icon className={`h-4 w-4 shrink-0 ${tone.icon}`} strokeWidth={1.8} />
      </div>

      <p className="tabular-nums mt-6 text-3xl font-medium tracking-tight text-slate-100">
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {description}
      </p>
    </article>
  )
}

export default StatCard
