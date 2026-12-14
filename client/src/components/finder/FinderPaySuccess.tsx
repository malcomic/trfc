import { useEffect, useState } from 'react'
import { formatKsh, type CatalogProgram } from '../../content/programs'
import { DEFAULT_COHORT_START } from '../../content/finder/goalWindow'
import { detailsForGrantedBonuses } from '../../content/finder/grantedBonuses'
import { getMyDashboard, type BonusesGranted } from '../../api/users'

function startLine(program: CatalogProgram): string {
  if (program.page.startsLabel?.trim()) return program.page.startsLabel.trim()
  const d = new Date(`${DEFAULT_COHORT_START}T12:00:00`)
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export default function FinderPaySuccess({
  program,
  amount,
  name,
  onInvite,
}: {
  program: CatalogProgram
  amount: number
  name?: string
  onInvite?: () => void
}) {
  const [granted, setGranted] = useState<BonusesGranted | null | undefined>(undefined)
  const displayName = name?.trim()

  useEffect(() => {
    let cancelled = false
    getMyDashboard()
      .then((dash) => {
        if (!cancelled) setGranted(dash.program?.bonusesGranted ?? null)
      })
      .catch(() => {
        if (!cancelled) setGranted(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const details =
    granted && granted.bonusNumbers.length > 0
      ? detailsForGrantedBonuses(granted.bonusNumbers)
      : []

  return (
    <div className="w-full flex flex-col items-center justify-center gap-3.5 text-center py-4">
      <div className="w-[72px] h-[72px] rounded-full bg-[#fff1c9] flex items-center justify-center">
        <svg
          width="36"
          height="36"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#8a6414"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <div className="space-y-1.5">
        <h2 className="m-0 text-[26px] font-bold leading-tight text-night font-barlow-condensed">
          {displayName ? `Thank you, ${displayName}.` : 'Thank you.'}
        </h2>
        <p className="m-0 text-[15px] leading-relaxed text-fog">
          You&apos;re locked into {program.name}. We&apos;re glad you&apos;re here.
        </p>
      </div>
      <p className="m-0 text-[15px] leading-relaxed text-fog">
        {program.name} starts {startLine(program)}.
        {details.length > 0
          ? ` Your ${details.length} December bonus${details.length === 1 ? '' : 'es'} are locked in.`
          : ''}
      </p>
      {details.length > 0 && (
        <div className="w-full bg-black/[0.06] rounded-xl p-3.5 text-left text-[14px] space-y-2">
          <div className="text-[12px] font-bold tracking-wide uppercase text-[#7a5a10]">
            Locked in when you joined
          </div>
          <ul className="m-0 pl-4 space-y-1.5 list-disc">
            {details.map((bonus) => (
              <li key={bonus.number} className="text-night leading-snug">
                <span className="font-semibold">{bonus.title}</span>
                <span className="block text-[12px] text-fog font-normal">{bonus.arrives}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="w-full bg-black/[0.06] rounded-xl p-3.5 text-left text-[14px] space-y-1.5">
        <div className="flex justify-between gap-2">
          <span className="text-fog">Paid</span>
          <b className="text-night">{formatKsh(amount)}</b>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-fog">Method</span>
          <b className="text-night">M-PESA</b>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-fog">Receipt</span>
          <b className="text-night">Sent to your email</b>
        </div>
      </div>
      {details.length > 0 && (
        <p className="m-0 text-[13px] text-fog">
          Next: your First-Week Guide arrives before week 1, with your program from 11 January.
        </p>
      )}
      {onInvite && (
        <button
          type="button"
          onClick={onInvite}
          className="mt-1 min-h-[44px] px-4 rounded-full border border-[#d4a64a] bg-[#fff8e3] text-[#6b4f13] font-barlow font-semibold text-[15px] hover:bg-[#ffefbf] transition-colors"
        >
          Invite a friend
        </button>
      )}
    </div>
  )
}
