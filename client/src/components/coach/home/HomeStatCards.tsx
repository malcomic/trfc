import type { CoachOverview } from '../../../api/coaches'
import { formatAverageReply } from './homeLabels'

const statCard = 'p-4 border border-white/10 light:border-black/10'
const statValue = 'font-bebas text-4xl text-chalk light:text-chalk-light leading-none'
const statLabel = 'mt-1 font-barlow text-sm text-fog light:text-fog-light'
const statSuffix = 'text-fog light:text-fog-light text-2xl'

/** Places, active members, reply time and check-ins at the top of the coach home. */
export default function HomeStatCards({ overview }: { overview: CoachOverview }) {
  const { places, members, replyTime, checkins } = overview
  const overdue = replyTime.overdueCount
  return (
    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
      <div className={statCard}>
        <div className={statValue}>
          {places.used} <span className={statSuffix}>/ {places.limit}</span>
        </div>
        <div className={statLabel}>Places used out of {places.limit}</div>
      </div>
      <div className={statCard}>
        <div className={statValue}>{members.active}</div>
        <div className={statLabel}>
          Active · {members.byGender.woman} women, {members.byGender.man} men
        </div>
      </div>
      <div className={statCard}>
        <div className={statValue}>{formatAverageReply(replyTime.averageHours)}</div>
        <div className={statLabel}>
          Average reply · aim for {replyTime.targetHours}h
          {overdue > 0 && (
            <span className="text-red-300 light:text-red-700 font-semibold"> · {overdue} overdue</span>
          )}
        </div>
      </div>
      <div className={statCard}>
        <div className={statValue}>
          {checkins.done} <span className={statSuffix}>/ {checkins.due}</span>
        </div>
        <div className={statLabel}>Check-ins in the last 7 days</div>
      </div>
    </div>
  )
}
