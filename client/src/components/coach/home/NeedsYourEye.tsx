import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CoachOverview, ReviewQueueItem } from '../../../api/coaches'
import {
  CoachFilterTabs,
  CoachPriorityRow,
  coachCardBorder,
  coachEyebrow,
  type CoachChipTone,
} from '../ui'
import { formatWaiting } from './homeLabels'

type NeedKind = 'quiet' | 'phase' | 'pain' | 'notmsg' | 'overdue' | 'review'

interface PriorityItem {
  key: string
  kind: NeedKind
  to: string
  name: string
  detail: string
  action: string
  actionTone: CoachChipTone
}

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'Review' },
  { id: 'quiet', label: 'Quiet' },
  { id: 'phase', label: 'Phase ending' },
  { id: 'pain', label: 'Pain flag' },
]

const memberLink = (m: { programSlug: string; participantId: string }) =>
  `/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`

const memberKey = (m: { programId: string; participantId: string }) => `${m.programId}-${m.participantId}`

function buildNeedRows(lists: CoachOverview['lists']): PriorityItem[] {
  const byKey = new Map<string, PriorityItem>()
  const rank: Record<NeedKind, number> = {
    review: 6,
    pain: 5,
    overdue: 4,
    quiet: 3,
    phase: 2,
    notmsg: 1,
  }

  const put = (row: PriorityItem) => {
    const existing = byKey.get(row.key)
    if (!existing || rank[row.kind] > rank[existing.kind]) byKey.set(row.key, row)
  }

  for (const m of lists.quiet) {
    put({
      key: memberKey(m),
      kind: 'quiet',
      to: memberLink(m),
      name: m.participantName,
      detail: `No workout logged in ${m.daysSinceActivity} days`,
      action: 'Reach out',
      actionTone: 'quiet',
    })
  }

  for (const m of lists.phaseEnding ?? []) {
    put({
      key: memberKey(m),
      kind: 'phase',
      to: memberLink(m),
      name: m.participantName,
      detail: `${m.programName} · week ${m.week} of ${m.totalWeeks}`,
      action: 'Reach out',
      actionTone: 'phase',
    })
  }

  for (const m of lists.pain ?? []) {
    put({
      key: memberKey(m),
      kind: 'pain',
      to: memberLink(m),
      name: m.participantName,
      detail: `${m.programName} · open pain or injury flag`,
      action: 'Reach out',
      actionTone: 'pain',
    })
  }

  for (const m of lists.overdueReplies ?? []) {
    put({
      key: memberKey(m),
      kind: 'overdue',
      to: memberLink(m),
      name: m.participantName,
      detail: `Waiting ${formatWaiting(m.hoursWaiting)} for your reply`,
      action: 'Reach out',
      actionTone: 'urgent',
    })
  }

  for (const m of lists.notMessaged) {
    put({
      key: memberKey(m),
      kind: 'notmsg',
      to: memberLink(m),
      name: m.participantName,
      detail: `${m.daysSinceCoachMessage} days since your last message`,
      action: 'Reach out',
      actionTone: 'neutral',
    })
  }

  return [...byKey.values()]
}

function buildReviewRows(queue: ReviewQueueItem[]): PriorityItem[] {
  return queue.map((item) => ({
    key: `review-${item.activityType}-${item.participantId}-${item.week}-${item.day ?? 'c'}`,
    kind: 'review' as const,
    to: memberLink(item),
    name: item.participantName,
    detail:
      item.activityType === 'session'
        ? `Week ${item.week}, day ${item.day} ready`
        : `Weekly check-in ready`,
    action: 'Review',
    actionTone: 'phase' as CoachChipTone,
  }))
}

const PRIORITY_CAP = 8

type Props = {
  lists: CoachOverview['lists']
  queue: ReviewQueueItem[]
}

/** Figma “Needs your eye”: review queue + reach-out priorities. */
export default function NeedsYourEye({ lists, queue }: Props) {
  const [filter, setFilter] = useState('all')
  const rows = useMemo(() => {
    const reviews = buildReviewRows(queue)
    const reviewTos = new Set(reviews.map((r) => r.to))
    const needOnly = buildNeedRows(lists).filter((n) => !reviewTos.has(n.to))
    return [...reviews, ...needOnly].slice(0, PRIORITY_CAP)
  }, [lists, queue])

  const visible = rows.filter((r) => {
    if (filter === 'all') return true
    if (filter === 'review') return r.kind === 'review'
    if (filter === 'quiet') return r.kind === 'quiet'
    if (filter === 'phase') return r.kind === 'phase'
    if (filter === 'pain') return r.kind === 'pain'
    return true
  })

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className={`${coachEyebrow} text-base tracking-widest`}>Needs your eye</h2>
        <Link
          to="/dashboard/coach/week"
          className="font-barlow text-sm text-accent light:text-accent-light no-underline hover:underline"
        >
          View tasks
        </Link>
      </div>

      <CoachFilterTabs tabs={TABS} value={filter} onChange={setFilter} aria-label="Needs filter" />

      <div className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 px-4 sm:px-5`}>
        {visible.length === 0 ? (
          <p className="m-0 py-4 font-barlow text-sm text-fog light:text-fog-light">
            Nobody here right now.
          </p>
        ) : (
          visible.map((row) => (
            <CoachPriorityRow
              key={row.key}
              to={row.to}
              name={row.name}
              detail={row.detail}
              action={row.action}
              actionTone={row.actionTone}
            />
          ))
        )}
      </div>
    </section>
  )
}
