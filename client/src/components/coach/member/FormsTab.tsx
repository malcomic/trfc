import type { FinderLine } from '../../../api/coaches'
import { CoachCard, coachMuted } from '../ui'

/** What the member told the program finder when they joined. Only goal, group, age band, level, days and where they train. */
export default function FormsTab({ finder, name }: { finder: FinderLine[]; name: string }) {
  const first = name.split(' ')[0] || 'The member'
  return (
    <CoachCard title="Program finder answers">
      <div className="space-y-3">
      {finder.length === 0 ? (
        <p className={`m-0 ${coachMuted}`}>
          {first} did not use the program finder, or the answers have been removed.
        </p>
      ) : (
        <dl className="m-0">
          {finder.map((line) => (
            <div
              key={line.label}
              className="flex justify-between gap-4 py-2 border-b border-white/5 light:border-black/8 font-barlow text-sm"
            >
              <dt className="text-fog light:text-fog-light">{line.label}</dt>
              <dd className="m-0 text-chalk light:text-chalk-light text-right">{line.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className={`m-0 text-xs ${coachMuted}`}>
        Body measurements and health answers are not shown here.
      </p>
      </div>
    </CoachCard>
  )
}
