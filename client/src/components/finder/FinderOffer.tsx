import { useEffect, useState } from 'react'
import { getFinderBatchFill, type FinderBatchFillAvailable } from '../../api/finder'
import { FIND_COPY } from '../../content/quiz'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { formatKsh, type CatalogProgram } from '../../content/programs'
import { DEFAULT_COHORT_START } from '../../content/finder/goalWindow'

const CHECKLIST = [
  'Built for your schedule and starting point',
  'Clear sessions and weekly structure so you know what to do',
  'Progressive load across the full program',
  'Community and captain support while you train',
]

function startLabel(program: CatalogProgram): string {
  if (program.page.startsLabel?.trim()) return program.page.startsLabel.trim()
  const d = new Date(`${DEFAULT_COHORT_START}T12:00:00`)
  return `${d.toLocaleString('en-GB', { month: 'long' })} ${d.getFullYear()}`
}

/** e.g. 11 January from YYYY-MM-DD */
function formatBatchStartDay(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day
  const d = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return day
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export default function FinderOffer({
  program,
  elite,
  name,
  onBatchFullChange,
}: {
  program: CatalogProgram
  elite: CatalogProgram | null
  name?: string
  onBatchFullChange?: (full: boolean) => void
}) {
  const copy = FIND_COPY.offer
  const schedule = resolveOfferSchedule(copy.schedule)
  const weeks = program.weekCount
  const price = Number(program.page.price ?? 0)
  const displayName = name?.trim()
  const nextLeavingNumber = schedule.bonuses
    .filter((b) => b.open && b.closesAt)
    .sort((a, b) => a.closesAt!.localeCompare(b.closesAt!))[0]?.number

  const [fill, setFill] = useState<FinderBatchFillAvailable | null>(null)

  useEffect(() => {
    let cancelled = false
    setFill(null)
    onBatchFullChange?.(false)
    void getFinderBatchFill(program.id)
      .then((result) => {
        if (cancelled) return
        if (result.available) {
          setFill(result)
          onBatchFullChange?.(result.full)
        } else {
          setFill(null)
          onBatchFullChange?.(false)
        }
      })
      .catch(() => {
        if (cancelled) return
        setFill(null)
        onBatchFullChange?.(false)
      })
    return () => {
      cancelled = true
    }
  }, [program.id, onBatchFullChange])

  return (
    <div className="w-full space-y-4">
      <header className="text-center space-y-2 pt-1">
        <span className="inline-block text-[11px] tracking-[1.5px] font-bold text-[#7a5a10] bg-[#f3ead0] px-2.5 py-1 rounded-[10px] uppercase">
          Your plan
        </span>
        <h1 className="m-0 text-[28px] font-bold leading-tight text-night font-barlow-condensed">
          {displayName ? `Here's your plan, ${displayName}.` : "Here's your plan."}
        </h1>
        <p className="m-0 text-[15px] leading-relaxed text-fog">
          Based on your answers, {program.name} is the best fit. Join now and keep every bonus that is
          still open.
        </p>
      </header>

      <div className="w-full rounded-[14px] border-[1.5px] border-cta bg-[#fffaf0] p-4 space-y-2.5">
        <div>
          <div className="text-[12px] font-bold tracking-wide uppercase text-[#7a5a10]">
            Program · Best fit
          </div>
          <div className="text-[20px] font-bold text-night mt-0.5">{program.name}</div>
          <div className="text-[13px] text-fog">
            {weeks} weeks, starts {startLabel(program)}
          </div>
        </div>
        <div>
          <div className="text-[12px] font-semibold text-fog">Program price</div>
          <div className="text-[28px] font-bold text-night leading-none">{formatKsh(price)}</div>
          <div className="text-[13px] text-fog mt-1">
            About the price of a litre of milk a day · for {weeks} weeks
          </div>
        </div>
        {CHECKLIST.map((line) => (
          <div key={line} className="flex gap-2.5 items-start text-[14px] leading-snug text-night">
            <span className="text-[#8a6414] font-bold shrink-0" aria-hidden="true">
              ✓
            </span>
            <span>{line}</span>
          </div>
        ))}
      </div>

      {fill && (
        <div className="w-full rounded-[14px] bg-night text-white px-3.5 py-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[15px] font-bold leading-snug">
              {fill.full
                ? `${fill.name} is full`
                : `${fill.name} is ${fill.percent}% filled up`}
            </div>
            <div className="text-[13px] text-white/80 shrink-0 tabular-nums">
              {fill.taken} of {fill.limit} taken
            </div>
          </div>
          {!fill.full && (
            <>
              <div
                className="h-2.5 rounded-full bg-white/20 overflow-hidden"
                role="progressbar"
                aria-valuenow={fill.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${fill.percent}% of places taken`}
              >
                <div className="h-full rounded-full bg-cta transition-[width] duration-300" style={{ width: `${fill.percent}%` }} />
              </div>
              <p className="m-0 text-[13px] leading-snug text-white/85">
                Only {fill.left} place{fill.left === 1 ? '' : 's'} are left for the{' '}
                {formatBatchStartDay(fill.startDate)} start.
              </p>
            </>
          )}
        </div>
      )}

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

        {schedule.bonuses.filter((b) => b.open).map((bonus) => {
          const isNextLeaving = bonus.number === nextLeavingNumber
          return (
            <div
              key={bonus.number}
              className="w-full box-border border border-black/10 rounded-[14px] p-3.5 text-left flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-6 h-6 rounded-full bg-cta text-cta-ink font-bold text-[13px] inline-flex items-center justify-center shrink-0 mt-0.5">
                  {bonus.number}
                </span>
                <div className="text-[16px] font-bold leading-snug text-night">{bonus.title}</div>
              </div>
              {isNextLeaving && (
                <span className="text-[11px] font-bold tracking-wide px-2.5 py-1 rounded-[10px] whitespace-nowrap bg-night text-cta shrink-0">
                  Leaves this Friday, 11:59 pm
                </span>
              )}
            </div>
          )
        })}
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
