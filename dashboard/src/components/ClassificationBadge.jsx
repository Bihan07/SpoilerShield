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

function ClassificationBadge({ classification, size = 'sm', variant = 'light' }) {
  const config = BADGE_STYLES[classification] ?? {
    classes: variant === 'dark'
      ? 'bg-white/[0.06] text-slate-300 ring-white/[0.1]'
      : 'bg-slate-100 text-slate-700 ring-slate-200',
    dot: 'bg-slate-400',
    icon: AlertTriangle,
  }
  const classes =
    variant === 'dark'
      ? {
          Safe: 'bg-emerald-400/10 text-emerald-300 ring-emerald-300/15',
          'Potential Spoiler': 'bg-amber-400/10 text-amber-300 ring-amber-300/15',
          'Major Spoiler': 'bg-rose-400/10 text-rose-300 ring-rose-300/15',
        }[classification] ?? config.classes
      : config.classes
  const Icon = config.icon
  const sizeClasses =
    size === 'md'
      ? 'px-3 py-1.5 text-xs gap-1.5'
      : 'px-2.5 py-1 text-[11px] gap-1.5'

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md font-medium whitespace-nowrap ring-1 ${sizeClasses} ${classes}`}
    >
      <Icon className={size === 'md' ? 'h-4 w-4 shrink-0' : 'h-3.5 w-3.5 shrink-0'} strokeWidth={2.2} />
      <span>{classification}</span>
    </span>
  )
}

export default ClassificationBadge
