import { Link } from 'react-router-dom'
import { HOME_COPY, HOME_OFFER } from '../content/home'
import { useOfferCountdown } from '../hooks/useOfferCountdown'
import OfferCountdownCells from './home/OfferCountdownCells'

export default function DecemberOfferBar() {
  const copy = HOME_COPY.offerBar
  const countdown = useOfferCountdown(HOME_OFFER.schedule.endsAt)

  return (
    <div className="sticky top-0 z-40 bg-night text-white border-b border-white/10">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm font-barlow">
        <span className="bg-cta text-cta-ink font-bold text-[11px] tracking-[1.2px] uppercase px-2.5 py-1 rounded">
          {copy.badge}
        </span>
        <span>
          {copy.line} <strong className="text-cta font-semibold">{copy.highlight}</strong>
        </span>
        {!countdown.ended && <OfferCountdownCells countdown={countdown} />}
        <Link to={copy.to} className="text-cta font-semibold no-underline hover:underline">
          {copy.link}
        </Link>
      </div>
    </div>
  )
}
