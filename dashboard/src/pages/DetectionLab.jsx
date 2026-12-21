import { FlaskConical } from 'lucide-react'
import SectionPlaceholderCard from '../components/SectionPlaceholderCard'

function DetectionLab() {
  return (
    <div className="space-y-6">
      <SectionPlaceholderCard
        icon={FlaskConical}
        badge="Layout Preview"
        title="Spoiler Detection Lab"
        description="Paste sample Reddit text, pick one of your protected shows, and test how SpoilerShield classifies it. This screen will connect to the backend POST /analyze endpoint once ready."
        highlights={[
          'Select protected show',
          'Sample text input',
          'Classification result card',
          'Ready for POST /analyze',
        ]}
      />

      {/* Two-Column Workbench Preview */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-3">
          <h3 className="text-sm font-semibold text-slate-900">Sample Input</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Show selector and text editor will be added here.
          </p>

          <div className="mt-5 space-y-4">
            <div className="h-10 w-full rounded-xl border border-dashed border-slate-200 bg-slate-50" />
            <div className="h-36 w-full rounded-xl border border-dashed border-slate-200 bg-slate-50" />
            <div className="flex justify-end">
              <div className="h-10 w-32 rounded-xl bg-indigo-50 ring-1 ring-indigo-100" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Analysis Output</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Classification badge and reasoning will render here.
          </p>

          <div className="mt-5 flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
              <FlaskConical className="h-5 w-5" />
            </div>
            <p className="mt-3 text-xs font-medium text-slate-500">
              Result panel placeholder
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Interactive analysis will be enabled in a future milestone.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DetectionLab
