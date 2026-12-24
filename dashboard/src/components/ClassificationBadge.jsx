import { CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react'

const BADGE_STYLES = {
  Safe: {
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200/90',
    dot: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  'Potential Spoiler': {
    classes: 'bg-amber-50 text-amber-800 ring-amber-200/90',
    dot: 'bg-amber-500',
    icon: AlertTriangle,
  },
  'Major Spoiler': {
    classes: 'bg-rose-50 text-rose-700 ring-rose-200/90',
    dot: 'bg-rose-500',
    icon: ShieldAlert,
  },
}

function ClassificationBadge({ classification, size = 'sm' }) {
  const config = BADGE_STYLES[classification] ?? {
    classes: 'bg-slate-100 text-slate-700 ring-slate-200',
    dot: 'bg-slate-400',
    icon: AlertTriangle,
  }
  const Icon = config.icon
  const sizeClasses =
    size === 'md'
      ? 'px-3 py-1.5 text-xs gap-1.5'
      : 'px-2.5 py-1 text-[11px] gap-1.5'

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full font-semibold whitespace-nowrap ring-1 ${sizeClasses} ${config.classes}`}
    >
      <Icon className={size === 'md' ? 'h-4 w-4 shrink-0' : 'h-3.5 w-3.5 shrink-0'} strokeWidth={2.2} />
      <span>{classification}</span>
    </span>
  )
}

export default ClassificationBadge
