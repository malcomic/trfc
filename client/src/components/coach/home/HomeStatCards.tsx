import type { CoachOverview } from '../../../api/coaches'
import { CoachStat, CoachStatGrid } from '../ui'
import { formatAverageReply } from './homeLabels'

/** Four Home stats matching mockup board 1 (TRFC tokens). */
export default function HomeStatCards({ overview }: { overview: CoachOverview }) {
  const { members, places, replyTime, checkins, posts } = overview
  const overdue = replyTime.overdueCount
  const postCount = posts?.count ?? 0
  const postTarget = posts?.target ?? 3

  return (
    <CoachStatGrid>
      <CoachStat
        label="Active members"
        value={members.active}
        suffix={<span className="text-fog light:text-fog-light text-xl">of {places.used}</span>}
        note="Active means a sheet or check-in in the last 2 weeks"
      />
      <CoachStat
        label="Average reply time"
        value={formatAverageReply(replyTime.averageHours)}
        note={
          <>
            Target: reply within {replyTime.targetHours} hrs
            {overdue > 0 && (
              <span className="text-red-300 light:text-red-700 font-semibold"> · {overdue} overdue</span>
            )}
          </>
        }
      />
      <CoachStat
        label="Check-ins done this week"
        value={checkins.done}
        suffix={<span className="text-fog light:text-fog-light text-xl">of {checkins.due}</span>}
        note={
          checkins.due > checkins.done
            ? `${checkins.due - checkins.done} members still waiting`
            : 'All due check-ins in'
        }
      />
      <CoachStat
        label="Group chat posts this week"
        value={postCount}
        suffix={<span className="text-fog light:text-fog-light text-xl">of {postTarget}</span>}
        note={`Required: ${postTarget} posts in the group chat each week`}
      />
    </CoachStatGrid>
  )
}
