import { useEffect, useMemo, useState } from 'react'
import { Loader } from 'lucide-react'
import { getCoachWeek, type CoachWeekData } from '../../api/coaches'
import { formatShortDay } from '../../utils/joinError'
import {
  partitionWeekTasks,
  weekTaskCategory,
  weekTaskProgressPercent,
} from '../../components/coach/home/todayHelpers'
import {
  CoachActionCard,
  CoachCard,
  CoachFilterTabs,
  CoachIntroHeader,
  CoachProgressBar,
  coachEyebrow,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

type TaskFilter = 'open' | 'all' | 'done'

export default function CoachWeek() {
  const [data, setData] = useState<CoachWeekData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<TaskFilter>('open')

  useEffect(() => {
    let cancelled = false
    getCoachWeek()
      .then((row) => !cancelled && setData(row))
      .catch(() => !cancelled && setError('Could not load Tasks.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const partitioned = useMemo(() => {
    if (!data) return { open: [], done: [], all: [] as CoachWeekData['tasks'] }
    return partitionWeekTasks(data.tasks, data.posts)
  }, [data])

  const progress = useMemo(() => {
    if (!data) return { doneCount: 0, total: 0, percent: 0 }
    return weekTaskProgressPercent(data.tasks, data.posts)
  }, [data])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading tasks…
      </div>
    )
  }

  if (error || !data) {
    return <p className="m-0 text-red-500 font-barlow">{error || 'Could not load Tasks.'}</p>
  }

  const visible =
    filter === 'open' ? partitioned.open : filter === 'done' ? partitioned.done : partitioned.all

  const tabs = [
    { id: 'open', label: `Open · ${partitioned.open.length}` },
    { id: 'all', label: 'All' },
    { id: 'done', label: 'Done' },
  ]

  return (
    <div className={coachSectionGap}>
      <CoachIntroHeader
        eyebrow="Your daily game plan"
        title="One task. Real impact."
        subline={`Focus on the members who need you now. Week starting ${formatShortDay(data.weekStarting)}.`}
      />

      <CoachFilterTabs
        tabs={tabs}
        value={filter}
        onChange={(id) => setFilter(id as TaskFilter)}
        aria-label="Task filter"
      />

      <CoachProgressBar
        label={`${progress.doneCount} of ${progress.total} completed`}
        percent={progress.percent}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className={`${coachEyebrow} text-base tracking-widest`}>Up next</h2>
          <span className={`text-xs ${coachMuted}`}>Priority order</span>
        </div>

        {visible.length === 0 ? (
          <p className={`m-0 ${coachMuted}`}>
            {filter === 'done' ? 'No cleared duties yet.' : 'No open tasks right now.'}
          </p>
        ) : (
          <div className="space-y-3">
            {visible.map((task) => (
              <CoachActionCard
                key={task.id}
                category={weekTaskCategory(task.id)}
                meta={task.count > 0 ? String(task.count) : filter === 'done' ? 'Done' : undefined}
                title={task.label}
                detail={task.detail}
                ctaLabel="Open"
                to={task.href}
              />
            ))}
          </div>
        )}
      </section>

      <CoachCard title="Client success journey">
        {data.journey.programName && (
          <p className={`m-0 mb-3 ${coachMuted}`}>
            {data.journey.programName}
            {data.journey.totalWeeks
              ? ` · week ${data.journey.openWeek} of ${data.journey.totalWeeks}`
              : ''}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {data.journey.stages.map((s) => {
            const active = s.id === data.journey.stage
            return (
              <span
                key={s.id}
                className={`px-3 min-h-[36px] inline-flex items-center font-barlow-condensed font-bold text-xs tracking-widest uppercase border ${
                  active
                    ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
                    : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
                }`}
              >
                {s.label}
              </span>
            )
          })}
        </div>
      </CoachCard>

      <CoachCard
        title="Group posts log"
        titleRight={
          <span className="font-barlow text-xs text-fog light:text-fog-light">
            Base duty: {data.posts.count} of {data.posts.target}
            {data.posts.met ? ' · target met' : ''}
          </span>
        }
      >
        {data.posts.log.length === 0 ? (
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
            No posts from you yet this week.
          </p>
        ) : (
          <ul className="m-0 p-0 list-none">
            {data.posts.log.map((row, i) => (
              <li
                key={`${row.at}-${i}`}
                className="py-2.5 border-t border-white/8 light:border-black/8 first:border-t-0 font-barlow text-sm text-chalk light:text-chalk-light"
              >
                {row.programName} · {row.gender === 'woman' ? 'Women' : 'Men'} ·{' '}
                {new Date(row.at).toLocaleString()}
                {row.preview ? ` · ${row.preview}` : ''}
              </li>
            ))}
          </ul>
        )}
      </CoachCard>
    </div>
  )
}
