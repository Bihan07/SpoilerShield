import { ShieldCheck } from 'lucide-react'
import SectionPlaceholderCard from '../components/SectionPlaceholderCard'

const SETTING_SLOTS = [
  {
    title: 'Spoiler Protection',
    description: 'Master toggle to pause or resume scanning across your browsing.',
  },
  {
    title: 'Protection Sensitivity',
    description: 'Choose between Balanced, Strict, or Relaxed detection thresholds.',
  },
  {
    title: 'Reddit Protection',
    description: 'Enable or disable automatic scanning on Reddit posts and comments.',
  },
  {
    title: 'Keep Potential Spoilers Blurred',
    description: 'Control whether flagged items stay blurred until you click to reveal.',
  },
]

function ProtectionSettings() {
  return (
    <div className="space-y-6">
      <SectionPlaceholderCard
        icon={ShieldCheck}
        badge="Layout Preview"
        title="Protection Preferences"
        description="Configure how SpoilerShield behaves while you browse. Interactive controls and GET /settings + POST /settings integration will be added in a later milestone."
        highlights={[
          'Master enable toggle',
          'Sensitivity levels',
          'Reddit protection switch',
          'Blur preference',
        ]}
      />

      {/* Settings List Preview */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="divide-y divide-slate-100">
          {SETTING_SLOTS.map((setting) => (
            <div
              key={setting.title}
              className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{setting.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{setting.description}</p>
              </div>
              <div className="h-7 w-14 shrink-0 rounded-full border border-dashed border-slate-200 bg-slate-100" />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default ProtectionSettings
