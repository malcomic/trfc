import { Link } from 'react-router-dom'
import type { CoachSession, CoachWeekData } from '../../../api/coaches'
import { SESSION_KIND_LABELS } from '../../../api/coaches'
import { CoachCard, CoachKvList, type CoachKvItem } from '../ui'

function formatWhen(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Next sessions + Sunday check-in for the Home side column. */
export default function ComingUpCard({
  sessions,
  sunday,
}: {
  sessions: CoachSession[]
  sunday: CoachWeekData['sunday'] | null
}) {
  const now = Date.now()
  const upcoming = sessions
    .filter((s) => !s.cancelledAt && new Date(s.startsAt).getTime() >= now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, 3)

  const items: CoachKvItem[] = []

  if (sunday?.callDate) {
    items.push({
      label: (
        <Link to={sunday.href || '/dashboard/coach/schedule'} className="text-chalk light:text-chalk-light no-underline hover:underline">
          Sunday check-in
          {!sunday.zoomLinkSet ? ' · set Zoom link' : ''}
        </Link>
      ),
      value: sunday.callDate,
    })
  }

  for (const s of upcoming) {
    const kind = SESSION_KIND_LABELS[s.kind] || s.kind
    items.push({
      label: s.title || kind,
      value: formatWhen(s.startsAt),
    })
  }

  return (
    <CoachCard
      title="Coming up"
      titleRight={
        <Link
          to="/dashboard/coach/schedule"
          className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light no-underline"
        >
          Schedule
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">Nothing scheduled yet.</p>
      ) : (
        <CoachKvList items={items} />
      )}
    </CoachCard>
  )
}
