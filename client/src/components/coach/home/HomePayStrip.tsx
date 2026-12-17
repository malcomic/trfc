import { Link } from 'react-router-dom'
import type { CoachOverview } from '../../../api/coaches'
import { CoachCard, CoachKvList } from '../ui'

/** Layout-only retention pay strip until stage amounts are locked. */
export default function HomePayStrip({ overview }: { overview: CoachOverview }) {
  const { members, places, headline } = overview
  const totalWeeks = headline?.totalWeeks ?? 0
  const halfwayWeek = totalWeeks > 0 ? Math.ceil(totalWeeks / 2) : null
  const frozen = members.byStage?.frozen ?? 0

  const halfwayLabel =
    halfwayWeek != null
      ? headline && headline.openWeek >= halfwayWeek
        ? `Week ${halfwayWeek} open`
        : `Due after week ${halfwayWeek}`
      : 'Due mid-program'

  const finishLabel =
    totalWeeks > 0
      ? headline && headline.openWeek >= totalWeeks
        ? 'Finish window'
        : `Due after week ${totalWeeks}`
      : 'Due at finish'

  return (
    <CoachCard title="My pay, 3 parts">
      <CoachKvList
        items={[
          { label: 'When members join', value: `${places.used} counted` },
          { label: 'At the halfway point', value: halfwayLabel },
          { label: 'When they finish', value: finishLabel },
          { label: 'Frozen members left out of count', value: String(frozen), muted: true },
        ]}
      />
      <p className="m-0 mt-3 font-barlow text-xs text-fog light:text-fog-light bg-white/5 light:bg-black/5 px-3 py-2">
        Amounts follow pay rules once they are final.{' '}
        <Link to="/dashboard/coach/pay" className="text-accent light:text-accent-light underline">
          Open My pay
        </Link>
      </p>
    </CoachCard>
  )
}
