import { formatKsh, type CatalogProgram } from '../../content/programs'
import { DEFAULT_COHORT_START } from '../../content/finder/goalWindow'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { FIND_COPY } from '../../content/quiz'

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
  onInvite,
}: {
  program: CatalogProgram
  amount: number
  onInvite?: () => void
}) {
  const openCount = resolveOfferSchedule(FIND_COPY.offer.schedule).openCount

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
      <p className="m-0 text-[15px] leading-relaxed text-fog">
        {program.name} starts {startLine(program)}. Your {openCount || 6} December bonuses are saved
        to your account.
      </p>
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
      <p className="m-0 text-[13px] text-fog">Next: your First-Week Guide arrives before week 1.</p>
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
