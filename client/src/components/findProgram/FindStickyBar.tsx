import { Link } from 'react-router-dom'
import { FIND_COPY } from '../../content/quiz'
import { useOfferCountdown } from '../../hooks/useOfferCountdown'
import OfferCountdownCells from '../home/OfferCountdownCells'

export default function FindStickyBar() {
  const copy = FIND_COPY.stickyBar
  const countdown = useOfferCountdown(FIND_COPY.offer.schedule.endsAt)

  return (
    <div className="sticky bottom-0 z-30 bg-night text-white border-t border-white/10">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-sm font-semibold">
          {copy.line} <span className="text-cta">{copy.highlight}</span>
        </span>
        <span className="inline-flex items-center gap-2.5 text-[13px]">
          {!countdown.ended && (
            <>
              <span className="text-white/60">{copy.endsLabel}</span>
              <OfferCountdownCells countdown={countdown} />
            </>
          )}
        </span>
        <Link
          to="/find-my-program/start"
          className="inline-flex items-center h-11 px-6 rounded-full bg-cta text-cta-ink font-bold text-[15px] no-underline hover:bg-cta/90"
        >
          {copy.button}
        </Link>
      </div>
    </div>
  )
}
