import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader } from 'lucide-react'
import {
  getCoachMe,
  getCoachOverview,
  getCoachWeek,
  getCoachWins,
  getReviewQueue,
  listCoachSessions,
  REVIEW_STATUS_LABELS,
  type CoachMe,
  type CoachOverview as CoachOverviewData,
  type CoachSession,
  type CoachWeekData,
  type CoachWin,
  type ReviewAttentionItem,
  type ReviewQueueItem,
} from '../../api/coaches'
import ActivityChart from '../../components/coach/home/ActivityChart'
import ComingUpCard from '../../components/coach/home/ComingUpCard'
import HomePayStrip from '../../components/coach/home/HomePayStrip'
import NeedsYourEye from '../../components/coach/home/NeedsYourEye'
import WinsFeed from '../../components/coach/home/WinsFeed'
import { winSentence } from '../../components/coach/home/homeLabels'
import {
  checkinRatePercent,
  encouragementLine,
  formatTodayEyebrow,
  tasksTodayCount,
} from '../../components/coach/home/todayHelpers'
import {
  CoachCard,
  CoachGlanceRow,
  CoachGlanceStat,
  CoachIntroHeader,
  coachCardBorder,
  coachEyebrow,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

export default function CoachOverview() {
  const [overview, setOverview] = useState<CoachOverviewData | null>(null)
  const [me, setMe] = useState<CoachMe | null>(null)
  const [week, setWeek] = useState<CoachWeekData | null>(null)
  const [sessions, setSessions] = useState<CoachSession[]>([])
  const [queue, setQueue] = useState<ReviewQueueItem[]>([])
  const [attention, setAttention] = useState<ReviewAttentionItem[]>([])
  const [unreviewedCount, setUnreviewedCount] = useState(0)
  const [wins, setWins] = useState<CoachWin[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([
      getCoachMe(),
      getCoachOverview().catch(() => null),
      getCoachWins().catch(() => [] as CoachWin[]),
      getCoachWeek().catch(() => null),
      listCoachSessions().catch(() => [] as CoachSession[]),
      getReviewQueue().catch(() => ({ items: [], attention: [], unreviewedCount: 0 })),
    ])
      .then(([profile, summary, winRows, weekRow, sessionRows, reviews]) => {
        if (cancelled) return
        setMe(profile)
        setOverview(summary)
        setWins(winRows)
        setWeek(weekRow)
        setSessions(sessionRows)
        setQueue(reviews.items.slice(0, 8))
        setAttention(reviews.attention.slice(0, 5))
        setUnreviewedCount(reviews.unreviewedCount)
      })
      .catch(() => !cancelled && setError('Could not load your workspace.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading workspace…
      </div>
    )
  }

  const firstName = me?.name?.trim().split(/\s+/)[0]
  const headline = overview?.headline
  const tasksToday = tasksTodayCount(
    week?.tasks,
    unreviewedCount,
    week?.posts ?? overview?.posts ?? null
  )
  const rate = overview
    ? checkinRatePercent(overview.checkins.done, overview.checkins.due)
    : 0
  const cheer = overview
    ? encouragementLine({
        checkinsDone: overview.checkins.done,
        postsCount: overview.posts?.count,
        postsTarget: overview.posts?.target,
        postsMet: overview.posts?.met,
      })
    : 'A good day to make a difference with your members.'

  const topWin = wins[0]
  const weeklyWinTitle = topWin ? winSentence(topWin) : 'Your members showed up.'
  const weeklyWinDetail = topWin
    ? `${topWin.programName} · worth a quick congrats.`
    : overview
      ? `${overview.members.active} of ${overview.places.used} members active. Every nudge counts.`
      : 'Every nudge counts.'

  return (
    <div className={coachSectionGap}>
      <CoachIntroHeader
        eyebrow={formatTodayEyebrow()}
        title="Let's build momentum."
        subline={
          firstName
            ? `A good day to make a difference, ${firstName}.`
            : 'A good day to make a difference with your members.'
        }
      />

      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      {overview && (
        <>
          {headline?.programName && (
            <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-4 sm:p-5 space-y-2`}>
              <p className={coachEyebrow}>Daily coaching focus</p>
              <h2 className="m-0 font-bebas text-3xl leading-none text-chalk light:text-chalk-light">
                {headline.programName}
              </h2>
              <p className={`m-0 ${coachMuted}`}>
                {headline.totalWeeks > 0 && headline.openWeek > 0
                  ? `Week ${headline.openWeek} of ${headline.totalWeeks}`
                  : 'Current program'}
                {` · ${overview.places.used} of ${overview.places.limit} member places used`}
              </p>
              {(overview.replyTime.overdueCount > 0 || (overview.posts && !overview.posts.met)) && (
                <p className={`m-0 ${coachMuted}`}>
                  {overview.replyTime.overdueCount > 0 && (
                    <span className="text-red-300 light:text-red-700 font-semibold">
                      {overview.replyTime.overdueCount} overdue replies
                    </span>
                  )}
                  {overview.replyTime.overdueCount > 0 && overview.posts && !overview.posts.met && ' · '}
                  {overview.posts && !overview.posts.met && (
                    <span>
                      {overview.posts.count} of {overview.posts.target} group posts
                    </span>
                  )}
                </p>
              )}
            </section>
          )}

          <section className="space-y-2">
            <p className={coachEyebrow}>Today at a glance</p>
            <CoachGlanceRow>
              <CoachGlanceStat value={overview.members.active} label="Members" />
              <CoachGlanceStat
                value={String(tasksToday).padStart(2, '0')}
                label="Tasks today"
              />
              <CoachGlanceStat value={`${rate}%`} label="Check-in rate" />
            </CoachGlanceRow>
            <p className={`m-0 ${coachMuted}`}>
              Reply avg {overview.replyTime.averageHours == null ? '—' : `${overview.replyTime.averageHours < 1 ? '<1' : overview.replyTime.averageHours.toFixed(1)}h`}
              {' · '}
              Check-ins {overview.checkins.done} of {overview.checkins.due}
            </p>
          </section>

          <div className="flex flex-col lg:flex-row gap-5 items-start">
            <div className="flex-1 min-w-0 w-full space-y-5">
              <NeedsYourEye lists={overview.lists} queue={queue} />

              <p
                className={`m-0 ${coachCardBorder} bg-ash/30 light:bg-ash-light/50 px-3.5 py-3.5 font-barlow text-sm text-chalk light:text-chalk-light`}
              >
                {cheer}
              </p>

              <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-4 sm:p-5 space-y-2`}>
                <p className={coachEyebrow}>Progress worth celebrating</p>
                <h2 className="m-0 font-bebas text-2xl leading-none text-chalk light:text-chalk-light">
                  {weeklyWinTitle}
                </h2>
                <p className={`m-0 ${coachMuted}`}>{weeklyWinDetail}</p>
              </section>
            </div>

            <div className="w-full lg:w-[22rem] xl:w-[24rem] shrink-0 flex flex-col gap-5">
              <WinsFeed
                wins={wins}
                compact
                onReplied={(key) => setWins((prev) => prev.filter((w) => w.key !== key))}
              />
              <HomePayStrip overview={overview} />
              <ComingUpCard sessions={sessions} sunday={week?.sunday ?? null} />
            </div>
          </div>
        </>
      )}

      <CoachCard title={`Needs review (${unreviewedCount})`}>
        {queue.length === 0 ? (
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No unreviewed activities right now.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 -mx-1">
            {queue.map((item) => (
              <li key={`${item.activityType}-${item.participantId}-${item.week}-${item.day ?? 'c'}`}>
                <Link
                  to={`/dashboard/coach/programs/${item.programSlug}/participants/${item.participantId}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 py-3 no-underline hover:bg-white/5 light:hover:bg-black/5"
                >
                  <div>
                    <div className="font-barlow font-semibold text-chalk light:text-chalk-light">
                      {item.participantName}
                    </div>
                    <div className="font-barlow text-sm text-fog light:text-fog-light">
                      {item.programName} ·{' '}
                      {item.activityType === 'session'
                        ? `Week ${item.week}, day ${item.day}`
                        : `Week ${item.week} check-in`}
                    </div>
                  </div>
                  <span className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light">
                    Review
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {attention.length > 0 && (
          <div className="mt-4 space-y-2">
            <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Flagged / needs clarification</h3>
            <ul className="m-0 p-0 list-none space-y-2">
              {attention.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/dashboard/coach/programs/${item.programSlug}/participants/${item.participantId}`}
                    className="block px-3 py-2 border border-white/10 light:border-black/10 no-underline hover:border-accent/40"
                  >
                    <div className="font-barlow font-semibold text-chalk light:text-chalk-light">
                      {item.participantName} · {REVIEW_STATUS_LABELS[item.status]}
                    </div>
                    <div className="font-barlow text-sm text-fog light:text-fog-light">
                      {item.programName} ·{' '}
                      {item.activityType === 'session'
                        ? `Week ${item.week}, day ${item.day}`
                        : `Week ${item.week} check-in`}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CoachCard>

      {overview?.activity && <ActivityChart activity={overview.activity} />}
    </div>
  )
}
