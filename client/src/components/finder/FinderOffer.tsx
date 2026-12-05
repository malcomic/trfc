import { FIND_COPY } from '../../content/quiz'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { formatKsh, type CatalogProgram } from '../../content/programs'
import { DEFAULT_COHORT_START } from '../../content/finder/goalWindow'

const CHECKLIST = [
  'Workouts built for your level, at home or in the gym',
  'Weekly check-ins on your weight and pace',
  'Your dates stay on your plan page',
]

function startLabel(program: CatalogProgram): string {
  if (program.page.startsLabel?.trim()) return program.page.startsLabel.trim()
  const d = new Date(`${DEFAULT_COHORT_START}T12:00:00`)
  return `${d.toLocaleString('en-GB', { month: 'long' })} ${d.getFullYear()}`
}

export default function FinderOffer({
  program,
  elite,
}: {
  program: CatalogProgram
  elite: CatalogProgram | null
}) {
  const copy = FIND_COPY.offer
  const schedule = resolveOfferSchedule(copy.schedule)
  const weeks = program.weekCount
  const price = Number(program.page.price ?? 0)

  return (
    <div className="w-full space-y-4">
      <div className="w-full rounded-[14px] border-[1.5px] border-cta bg-[#fffaf0] p-4 space-y-2.5">
        <div>
          <div className="text-[18px] font-bold text-night">{program.name}</div>
          <div className="text-[13px] text-fog">
            {weeks} weeks, starts {startLabel(program)}
          </div>
        </div>
        <div className="text-[28px] font-bold text-night">{formatKsh(price)}</div>
        {CHECKLIST.map((line) => (
          <div key={line} className="flex gap-2.5 items-start text-[14px] leading-snug text-night">
            <span className="text-[#8a6414] font-bold shrink-0" aria-hidden="true">
              ✓
            </span>
            <span>{line}</span>
          </div>
        ))}
      </div>

      <div className="w-full flex flex-col items-center gap-3 text-center">
        <span className="text-[11px] tracking-[1.5px] font-bold text-[#7a5a10] bg-[#f3ead0] px-2.5 py-1 rounded-[10px] uppercase">
          {schedule.openCount} bonuses, one leaves every Friday
        </span>
        <h2 className="m-0 text-[24px] font-bold leading-snug text-night font-barlow-condensed">
          Join early and keep all{' '}
          <span className="bg-cta/25 px-1 rounded-sm whitespace-nowrap">
            {schedule.openCount} bonus{schedule.openCount === 1 ? '' : 'es'}
          </span>
        </h2>
        <p className="m-0 text-[15px] leading-relaxed text-fog">
          Every Friday at 11:59pm one bonus is removed. You keep every bonus that is open on the day
          you join. The guides arrive inside your program, week by week, from 11 January.
        </p>

        <div className="w-full rounded-xl bg-night text-white px-3.5 py-3 text-left">
          <div className="text-[13px] text-cta font-bold">{schedule.statusTitle}</div>
          {schedule.statusSubline && (
            <div className="text-[13px] mt-1 leading-snug text-white/90">{schedule.statusSubline}</div>
          )}
        </div>

        <div className="w-full text-left">
          <div className="text-[12px] text-fog mb-1.5">{copy.weeksLabel}</div>
          <div className="flex gap-1.5">
            {copy.schedule.weekWindows.map((window, index) => {
              const active = index === schedule.activeWeekIndex && !schedule.ended
              return (
                <div
                  key={window.label}
                  className={`flex-1 min-w-0 rounded-lg px-0.5 py-2 text-center ${
                    active ? 'bg-cta text-cta-ink font-bold' : 'bg-black/[0.06] text-fog'
                  }`}
                >
                  <div className="text-lg font-bold leading-none">{window.count}</div>
                  <div className="text-[10px] leading-tight mt-0.5">{window.label}</div>
                </div>
              )
            })}
          </div>
        </div>

        {schedule.bonuses.filter((b) => b.open).map((bonus) => (
          <div
            key={bonus.number}
            className="w-full box-border border border-black/10 rounded-[14px] p-3.5 text-left flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-6 h-6 rounded-full bg-cta text-cta-ink font-bold text-[13px] inline-flex items-center justify-center">
                {bonus.number}
              </span>
              <span
                className={`text-[11px] font-bold tracking-wide px-2.5 py-1 rounded-[10px] whitespace-nowrap ${
                  bonus.pillKind === 'open'
                    ? 'bg-[#f3ead0] text-[#7a5a10]'
                    : 'bg-night text-cta'
                }`}
              >
                {bonus.pillLabel}
              </span>
            </div>
            <div className="text-[16px] font-bold leading-snug text-night">{bonus.title}</div>
            <div className="text-[14px] leading-relaxed text-fog">{bonus.body}</div>
            <div className="text-[12px] text-fog">{bonus.arrives}</div>
          </div>
        ))}
      </div>

      {elite && (
        <p className="m-0 text-[13px] leading-relaxed text-fog bg-black/[0.06] rounded-[10px] px-3 py-2.5 text-left">
          You told us you have children. {elite.name} is a {elite.weekCount} week one to one program
          with five places
          {elite.page.price ? `, ${formatKsh(elite.page.price)}` : ''}.
        </p>
      )}

      <p className="m-0 text-[12px] text-fog text-center">
        Offer ends Friday 1 January. Your program starts 11 January 2027.
      </p>
    </div>
  )
}
