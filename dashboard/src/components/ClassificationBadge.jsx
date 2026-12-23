import { CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react'

const BADGE_STYLES = {
  Safe: {
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
    icon: CheckCircle2,
  },
  'Potential Spoiler': {
    classes: 'bg-amber-50 text-amber-700 ring-amber-200/80',
    icon: AlertTriangle,
  },
  'Major Spoiler': {
    classes: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    icon: ShieldAlert,
  },
}

function ClassificationBadge({ classification }) {
  const config = BADGE_STYLES[classification] ?? {
    classes: 'bg-slate-100 text-slate-700 ring-slate-200',
    icon: AlertTriangle,
  }
  const Icon = config.icon

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ring-1 ${config.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
      <span>{classification}</span>
    </span>
  )
}

export default ClassificationBadge
