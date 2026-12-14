import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader } from 'lucide-react'
import { getCoachWeek, type CoachWeekData } from '../../api/coaches'
import { formatShortDay } from '../../utils/joinError'

export default function CoachWeek() {
  const [data, setData] = useState<CoachWeekData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getCoachWeek()
      .then((row) => !cancelled && setData(row))
      .catch(() => !cancelled && setError('Could not load My week.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading week…
      </div>
    )
  }

  if (error || !data) {
    return <p className="m-0 text-red-500 font-barlow">{error || 'Could not load My week.'}</p>
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">My week</h1>
        <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light">
          Your task list for the week starting {formatShortDay(data.weekStarting)}.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Client success journey</h2>
        {data.journey.programName && (
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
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
      </section>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">This week&apos;s tasks</h2>
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {data.tasks.map((task) => (
            <li key={task.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-4">
              <div>
                <div className="font-barlow text-sm text-chalk light:text-chalk-light">
                  {task.label}
                  <span className="ml-2 font-bebas text-xl text-accent light:text-accent-light">{task.count}</span>
                </div>
                <div className="font-barlow text-xs text-fog light:text-fog-light mt-1">{task.detail}</div>
              </div>
              <Link
                to={task.href}
                className="min-h-[44px] px-4 inline-flex items-center justify-center font-barlow-condensed font-bold text-xs tracking-widest uppercase border border-accent text-accent light:border-accent-light light:text-accent-light no-underline"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Group posts log</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          Base duty: {data.posts.count} of {data.posts.target} posts this week
          {data.posts.met ? ' · target met' : ''}.
        </p>
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {data.posts.log.map((row, i) => (
            <li key={`${row.at}-${i}`} className="px-4 py-3 font-barlow text-sm text-chalk light:text-chalk-light">
              {row.programName} · {row.gender === 'woman' ? 'Women' : 'Men'} ·{' '}
              {new Date(row.at).toLocaleString()}
              {row.preview ? ` · ${row.preview}` : ''}
            </li>
          ))}
          {data.posts.log.length === 0 && (
            <li className="px-4 py-3 font-barlow text-sm text-fog light:text-fog-light">
              No posts from you yet this week.
            </li>
          )}
        </ul>
      </section>
    </div>
  )
}
