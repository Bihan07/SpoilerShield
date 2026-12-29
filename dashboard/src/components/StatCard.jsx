function StatCard({ label, value, description, icon: Icon }) {
  return (
    <article className="relative flex h-full min-h-[136px] flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#141414] p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-[10px] font-semibold leading-4 text-[#c8c8c8] sm:text-[11px]">
          {label}
        </span>
        <Icon
          className="h-4 w-4 shrink-0 text-[#FEFE2F]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </div>

      <p className="tabular-nums mt-2 text-2xl font-bold leading-none tracking-tight text-[#FEFE2F] sm:text-[26px]">
        {value}
      </p>
      <p
        className="mt-auto truncate pt-2 text-[9px] leading-4 text-[#a2a2a2] sm:text-[10px]"
        title={description}
      >
        {description}
      </p>
    </article>
  )
}

export default StatCard
