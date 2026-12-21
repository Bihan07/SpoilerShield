function SectionPlaceholderCard({ icon: Icon, badge, title, description, highlights = [] }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-shadow duration-200 hover:shadow-sm sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
            <Icon className="h-5 w-5" strokeWidth={2} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
              {badge && (
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-100">
                  {badge}
                </span>
              )}
            </div>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
              {description}
            </p>
          </div>
        </div>
      </div>

      {highlights.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-5">
          {highlights.map((item) => (
            <span
              key={item}
              className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600"
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default SectionPlaceholderCard
