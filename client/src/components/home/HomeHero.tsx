import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { HOME_COPY, HOME_OFFER } from '../../content/home'
import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { useOfferCountdown } from '../../hooks/useOfferCountdown'
import CtaButton from '../programs/CtaButton'
import OfferCountdownCells from './OfferCountdownCells'

export default function HomeHero() {
  const copy = HOME_COPY.hero
  const countdown = useOfferCountdown(HOME_OFFER.schedule.endsAt)
  const schedule = resolveOfferSchedule(HOME_OFFER.schedule)
  const nextBonus = schedule.statusSubline ?? copy.nextBonusFallback

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <span className="self-start border border-cta text-cta text-xs font-bold tracking-[1.4px] uppercase px-3 py-1.5 rounded-full">
        {copy.chip}
      </span>

      <h1 className="m-0 font-barlow-condensed font-extrabold text-[clamp(44px,7vw,68px)] leading-[0.95] uppercase text-white light:text-black">
        {copy.headlineLead}{' '}
        <span className="text-cta">{copy.headlineAccent}</span>
      </h1>

      <p className="m-0 text-lg leading-relaxed text-white/85 light:text-black/80 max-w-[560px]">
        {copy.subline}
      </p>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <CtaButton to="/find-my-program" className="max-sm:w-full">
          {copy.button} <ArrowRight size={20} aria-hidden="true" />
        </CtaButton>
        <span className="text-sm text-white/70 light:text-black/60">{copy.trust}</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/80 light:text-black/70">
        <span>{copy.offerEndsLabel}</span>
        {!countdown.ended && <OfferCountdownCells countdown={countdown} size="md" />}
        <span className="text-cta font-semibold">{nextBonus}</span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {copy.stats.map((stat) => (
          <div
            key={stat.value}
            className="flex-1 basis-[190px] min-w-0 box-border bg-black/50 light:bg-white/80 border border-white/15 light:border-black/10 rounded-[10px] px-3.5 py-2.5"
          >
            <div className="font-barlow-condensed font-extrabold text-[28px] leading-tight text-white light:text-black">
              {stat.value}
              {'valueNote' in stat && stat.valueNote ? (
                <span className="text-base text-white/60 light:text-black/50 font-semibold ml-1">
                  {stat.valueNote}
                </span>
              ) : null}
            </div>
            <div className="text-xs text-white/60 light:text-black/55 mt-0.5">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <span className="text-[13px] font-bold tracking-wide uppercase text-white/50 light:text-black/45">
          {copy.goalsLabel}
        </span>
        {copy.goals.map((goal) => (
          <Link
            key={goal.label}
            to={goal.to}
            className="inline-flex items-center min-h-10 px-4 border border-white/25 light:border-black/20 rounded-full text-white light:text-black text-sm font-semibold no-underline hover:border-cta hover:text-cta transition-colors"
          >
            {goal.label}
          </Link>
        ))}
      </div>
    </div>
  )
}
