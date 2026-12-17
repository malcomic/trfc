import { useMemo, useState } from 'react'
import type { CoachOverview } from '../../../api/coaches'
import { CoachCard, CoachFilterTabs, CoachPersonRow, type CoachChipTone } from '../ui'
import { formatWaiting } from './homeLabels'

type NeedKind = 'quiet' | 'phase' | 'pain' | 'notmsg' | 'overdue'

interface NeedRow {
  key: string
  kind: NeedKind
  to: string
  name: string
  detail: string
  chip: string
  tone: CoachChipTone
}

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'quiet', label: 'Quiet' },
  { id: 'phase', label: 'Phase ending' },
  { id: 'pain', label: 'Pain flag' },
]

const link = (m: { programSlug: string; participantId: string }) =>
  `/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`

const memberKey = (m: { programId: string; participantId: string }) => `${m.programId}-${m.participantId}`

function buildRows(lists: CoachOverview['lists']): NeedRow[] {
  const byKey = new Map<string, NeedRow>()

  const put = (row: NeedRow) => {
    const existing = byKey.get(row.key)
    // Prefer pain > overdue > quiet > phase > notmsg when merging for All.
    const rank: Record<NeedKind, number> = { pain: 5, overdue: 4, quiet: 3, phase: 2, notmsg: 1 }
    if (!existing || rank[row.kind] > rank[existing.kind]) byKey.set(row.key, row)
  }

  for (const m of lists.quiet) {
    put({
      key: memberKey(m),
      kind: 'quiet',
      to: link(m),
      name: m.participantName,
      detail: `${m.programName} · ${m.daysSinceActivity} days since activity`,
      chip: 'Quiet 7 days',
      tone: 'quiet',
    })
  }

  for (const m of lists.phaseEnding ?? []) {
    put({
      key: memberKey(m),
      kind: 'phase',
      to: link(m),
      name: m.participantName,
      detail: `${m.programName} · week ${m.week} of ${m.totalWeeks}`,
      chip: 'Phase ending',
      tone: 'phase',
    })
  }

  for (const m of lists.pain ?? []) {
    put({
      key: memberKey(m),
      kind: 'pain',
      to: link(m),
      name: m.participantName,
      detail: `${m.programName} · open pain or injury flag`,
      chip: 'Pain flag',
      tone: 'pain',
    })
  }

  for (const m of lists.overdueReplies ?? []) {
    put({
      key: memberKey(m),
      kind: 'overdue',
      to: link(m),
      name: m.participantName,
      detail: `${m.programName} · waiting ${formatWaiting(m.hoursWaiting)}`,
      chip: 'Reply overdue',
      tone: 'urgent',
    })
  }

  for (const m of lists.notMessaged) {
    put({
      key: memberKey(m),
      kind: 'notmsg',
      to: link(m),
      name: m.participantName,
      detail: `${m.programName} · ${m.daysSinceCoachMessage} days since your last message`,
      chip: 'Not messaged lately',
      tone: 'neutral',
    })
  }

  return [...byKey.values()]
}

/** Tabbed “Needs you today” list for coach Home (mockup board 1). */
export default function NeedsYouToday({ lists }: { lists: CoachOverview['lists'] }) {
  const [filter, setFilter] = useState('all')
  const rows = useMemo(() => buildRows(lists), [lists])

  const visible = rows.filter((r) => {
    if (filter === 'all') return true
    if (filter === 'quiet') return r.kind === 'quiet'
    if (filter === 'phase') return r.kind === 'phase'
    if (filter === 'pain') return r.kind === 'pain'
    return true
  })

  return (
    <CoachCard
      title="Needs you today"
      titleRight={<CoachFilterTabs tabs={TABS} value={filter} onChange={setFilter} aria-label="Needs filter" />}
      className="min-w-0 flex-1"
    >
      {visible.length === 0 ? (
        <p className="m-0 py-4 font-barlow text-sm text-fog light:text-fog-light border-t border-white/8 light:border-black/8">
          Nobody here right now.
        </p>
      ) : (
        <div>
          {visible.map((row) => (
            <CoachPersonRow
              key={row.key}
              to={row.to}
              name={row.name}
              detail={row.detail}
              chip={row.chip}
              chipTone={row.tone}
            />
          ))}
        </div>
      )}
    </CoachCard>
  )
}
