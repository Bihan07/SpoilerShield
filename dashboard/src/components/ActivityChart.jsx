import { useMemo } from 'react'

function ActivityChart({ activity = [], isMockMode = false }) {
  const { dailyData, maxDailyTotal, totals } = useMemo(() => {
    const byDate = new Map()
    const counts = {
      Safe: 0,
      'Potential Spoiler': 0,
      'Major Spoiler': 0,
    }

    for (const item of activity) {
      if (item.classification in counts) {
        counts[item.classification] += 1
      }

      const date = new Date(item.timestamp)
      if (Number.isNaN(date.getTime())) continue

      const key = date.toISOString().slice(0, 10)
      if (!byDate.has(key)) {
        byDate.set(key, {
          key,
          label: new Intl.DateTimeFormat('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }).format(date),
          Safe: 0,
          'Potential Spoiler': 0,
          'Major Spoiler': 0,
          total: 0,
        })
      }

      const bucket = byDate.get(key)
      if (item.classification in bucket) {
        bucket[item.classification] += 1
      }
      bucket.total += 1
    }

    const sortedDays = Array.from(byDate.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    )
    const maxTotal = sortedDays.reduce(
      (max, day) => Math.max(max, day.total),
      1,
    )

    return {
      dailyData: sortedDays,
      maxDailyTotal: maxTotal,
      totals: counts,
    }
  }, [activity])

  const totalCount =
    totals.Safe + totals['Potential Spoiler'] + totals['Major Spoiler']

  const distribution = [
    {
      label: 'Safe',
      count: totals.Safe,
      barColor: 'bg-emerald-500',
      dotColor: 'bg-emerald-500',
    },
    {
      label: 'Potential Spoiler',
      count: totals['Potential Spoiler'],
      barColor: 'bg-amber-400',
      dotColor: 'bg-amber-400',
    },
    {
      label: 'Major Spoiler',
      count: totals['Major Spoiler'],
      barColor: 'bg-rose-500',
      dotColor: 'bg-rose-500',
    },
  ]

  return (
    <section className="rounded-xl border border-white/[0.08] bg-[#1d2028] p-6 sm:p-7">
      <div className="flex flex-col gap-3 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Activity by Day
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Daily classification from {totalCount} loaded records.
            </p>
          </div>
        </div>

        {isMockMode && (
          <span className="inline-flex w-fit items-center rounded-md bg-amber-400/10 px-2.5 py-1 text-[10px] font-medium text-amber-300">
            Sample Records
          </span>
        )}
      </div>

      {dailyData.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-xs text-slate-500">
          No dated activity records available yet.
        </div>
      ) : (
        <div className="mt-6 grid gap-8 md:grid-cols-12 md:items-end">
          {/* Stacked Daily Bar Chart */}
          <div className="md:col-span-7">
            <div className="flex h-48 items-end gap-5 border-b border-white/[0.08] px-3 pt-5 pb-3 sm:px-5">
              {dailyData.map((day) => {
                const heightPct = Math.max(
                  14,
                  Math.round((day.total / maxDailyTotal) * 100),
                )
                const safePct = (day.Safe / day.total) * 100
                const potentialPct = (day['Potential Spoiler'] / day.total) * 100
                const majorPct = (day['Major Spoiler'] / day.total) * 100

                return (
                  <div
                    key={day.key}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <span className="tabular-nums text-[11px] font-medium text-slate-400">
                      {day.total}
                    </span>
                    <div
                      title={`${day.label}: ${day.Safe} Safe, ${day['Potential Spoiler']} Potential, ${day['Major Spoiler']} Major`}
                      className="flex w-full max-w-16 flex-col-reverse overflow-hidden rounded-sm bg-white/[0.06]"
                      style={{ height: `${heightPct}%` }}
                    >
                      {day.Safe > 0 && (
                        <div
                          className="w-full bg-emerald-500 transition-all duration-300"
                          style={{ height: `${safePct}%` }}
                        />
                      )}
                      {day['Potential Spoiler'] > 0 && (
                        <div
                          className="w-full bg-amber-400 transition-all duration-300"
                          style={{ height: `${potentialPct}%` }}
                        />
                      )}
                      {day['Major Spoiler'] > 0 && (
                        <div
                          className="w-full bg-rose-500 transition-all duration-300"
                          style={{ height: `${majorPct}%` }}
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-medium whitespace-nowrap text-slate-500">
                      {day.label}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
              {distribution.map((segment) => (
                <span key={segment.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ${segment.dotColor}`}
                    aria-hidden="true"
                  />
                  <span>{segment.label}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Classification Breakdown */}
          <div className="space-y-3.5 md:col-span-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Classification Breakdown
            </p>
            {distribution.map((segment) => {
              const pct =
                totalCount > 0
                  ? Math.round((segment.count / totalCount) * 100)
                  : 0
              return (
                <div key={segment.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {segment.label}
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {segment.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${segment.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

export default ActivityChart
