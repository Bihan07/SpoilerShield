import { History } from 'lucide-react'
import SectionPlaceholderCard from '../components/SectionPlaceholderCard'

function ActivityHistory() {
  return (
    <div className="space-y-6">
      <SectionPlaceholderCard
        icon={History}
        badge="Layout Preview"
        title="Detection & Activity Log"
        description="Review safely truncated previews of flagged content, the associated show, classification label, timestamp, and whether each item was kept hidden or revealed."
        highlights={[
          'Truncated text previews',
          'Associated show',
          'Safe / Potential / Major labels',
          'Date & time stamps',
          'Hidden or revealed status',
        ]}
      />

      {/* Table Structure Preview */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <div className="min-w-[600px]">
            <div className="grid grid-cols-12 gap-4 border-b border-slate-100 bg-slate-50/70 px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <div className="col-span-4">Preview</div>
              <div className="col-span-2">Show</div>
              <div className="col-span-2">Classification</div>
              <div className="col-span-2">Time</div>
              <div className="col-span-2 text-right">Status</div>
            </div>

            <div className="divide-y divide-slate-100">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="grid grid-cols-12 items-center gap-4 px-6 py-4">
                  <div className="col-span-4">
                    <div className="h-3 w-4/5 rounded bg-slate-200/75" />
                  </div>
                  <div className="col-span-2">
                    <div className="h-3 w-20 rounded bg-slate-200/60" />
                  </div>
                  <div className="col-span-2">
                    <div className="h-5 w-24 rounded-full bg-slate-100" />
                  </div>
                  <div className="col-span-2">
                    <div className="h-3 w-16 rounded bg-slate-200/50" />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <div className="h-5 w-16 rounded-full bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default ActivityHistory
