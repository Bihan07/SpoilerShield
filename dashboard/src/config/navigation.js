import {
  LayoutDashboard,
  Tv,
  ShieldCheck,
  History,
  FlaskConical,
} from 'lucide-react'

export const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    title: 'Overview',
    subtitle: 'Monitor your spoiler protection status and recent activity at a glance.',
  },
  {
    id: 'shows',
    label: 'Protected Shows',
    icon: Tv,
    title: 'Protected Shows',
    subtitle: 'Manage your watchlist and keep your episode progress up to date.',
  },
  {
    id: 'settings',
    label: 'Protection Settings',
    icon: ShieldCheck,
    title: 'Protection Settings',
    subtitle: 'Customize how SpoilerShield scans and hides potential spoilers on Reddit.',
  },
  {
    id: 'activity',
    label: 'Activity History',
    icon: History,
    title: 'Activity History',
    subtitle: 'Review flagged posts and comments along with their classification and status.',
  },
  {
    id: 'lab',
    label: 'Detection Lab',
    icon: FlaskConical,
    title: 'Detection Lab',
    subtitle: 'Test how sample text is classified against your protected shows.',
  },
]
