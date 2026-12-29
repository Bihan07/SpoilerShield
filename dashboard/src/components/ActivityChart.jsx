import { useMemo } from 'react'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function ActivityChart({ activity = [] }) {
  const { dailyData, maxDailyTotal, datedRecordCount } = useMemo(() => {
    const counts = WEEKDAYS.map((label) => ({ label, count: 0 }))
    let datedCount = 0

    for (const item of activity) {
      const date = new Date(item.timestamp)
      if (Number.isNaN(date.getTime())) continue

      const mondayFirstIndex = (date.getDay() + 6) % 7
      counts[mondayFirstIndex].count += 1
      datedCount += 1
    }

    return {
      dailyData: counts,
      maxDailyTotal: Math.max(1, ...counts.map((day) => day.count)),
      datedRecordCount: datedCount,
    }
  }, [activity])

  return (
    <section className="flex h-full min-h-[292px] flex-col rounded-lg border border-[#292929] bg-[#111111] p-4 sm:p-5">
      <header className="border-b border-[#292929] pb-3">
        <h3 className="text-sm font-bold text-white">Activity by Day</h3>
        <p className="mt-1 text-[10px] text-[#a7a7a7]">
          Grouped directly from loaded activity records ({activity.length} total).
        </p>
      </header>

      {datedRecordCount === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center text-[10px] text-[#999999]">
          No dated activity records available yet.
        </div>
      ) : (
        <div className="flex flex-1 items-end gap-2 border-b border-[#343434] px-1 pt-4 sm:gap-3">
          {dailyData.map((day) => {
            const barHeight =
              day.count > 0
                ? Math.max(
                    4,
                    Math.round((day.count / maxDailyTotal) * 100),
                  )
                : 0

            return (
              <div
                key={day.label}
                className="flex h-full min-w-0 flex-1 items-end justify-center"
                title={`${day.label}: ${day.count} ${day.count === 1 ? 'record' : 'records'}`}
                aria-label={`${day.label}: ${day.count} ${day.count === 1 ? 'record' : 'records'}`}
              >
                {day.count > 0 && (
                  <div
                    className="w-full max-w-10 rounded-t-sm bg-[#FEFE2F]"
                    style={{ height: `${barHeight}%` }}
                    aria-hidden="true"
                  />
                )}
              </div>
            )
          })}
        </div>
      )}

      <div
        className="grid grid-cols-7 gap-2 pt-2"
        aria-label="Activity chart weekdays"
      >
        {dailyData.map((day) => (
          <div
            key={day.label}
            className="border-t-2 border-[#FEFE2F] pt-1.5 text-center text-[9px] text-[#b8b8b8]"
          >
            {day.label}
          </div>
        ))}
      </div>
    </section>
  )
}

export default ActivityChart
