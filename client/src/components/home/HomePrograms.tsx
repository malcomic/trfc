import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { HOME_COPY } from '../../content/home'
import type { Program } from '../../content/programs'
import CtaButton from '../programs/CtaButton'
import HomeScrollRow, { HOME_SCROLL_ITEM } from './HomeScrollRow'

interface HomeProgramsProps {
  programs: Program[]
}

export default function HomePrograms({ programs }: HomeProgramsProps) {
  const copy = HOME_COPY.programs

  return (
    <section className="bg-ash light:bg-ash-light py-16 md:py-20 px-[6%]">
      <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
        <div className="flex flex-col gap-3.5 max-w-[720px]">
          <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
          <h2 className="m-0 font-barlow-condensed font-extrabold text-[clamp(36px,5vw,52px)] leading-none uppercase text-chalk light:text-chalk-light">
            {copy.heading}
          </h2>
          <p className="m-0 text-[17px] leading-relaxed text-fog light:text-fog-light">{copy.body}</p>
        </div>

        <HomeScrollRow className="md:grid md:grid-cols-2 lg:grid-cols-4 md:gap-4">
          {programs.map((program, index) => (
            <Link
              key={program.id}
              to="/find-my-program"
              className={`${HOME_SCROLL_ITEM} md:w-auto ${index >= 4 ? 'md:hidden' : ''} bg-ink light:bg-white border border-white/10 light:border-black/10 rounded-[14px] overflow-hidden flex flex-col no-underline text-chalk light:text-chalk-light transition-transform duration-200 hover:-translate-y-1`}
            >
              <div className="aspect-[4/3] bg-smoke light:bg-smoke-light overflow-hidden">
                {program.card.image ? (
                  <img
                    src={program.card.image}
                    alt={program.card.photoLabel || program.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-sm text-fog light:text-fog-light px-4 text-center">
                    {program.name}
                  </div>
                )}
              </div>
              <div className="p-5 flex flex-col gap-2.5 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-[10px] bg-night light:bg-night text-cta">
                    {program.lengthWeeks} weeks
                  </span>
                  <span className="text-xs text-fog light:text-fog-light">Women&apos;s and men&apos;s</span>
                </div>
                <h3 className="m-0 font-barlow-condensed font-extrabold text-[28px] leading-tight uppercase">
                  {program.name}
                </h3>
                <p className="m-0 text-[15px] leading-relaxed text-fog light:text-fog-light flex-1">
                  {program.card.blurb || program.tagline}
                </p>
                <span className="text-sm font-bold text-cta">{copy.cardCta}</span>
              </div>
            </Link>
          ))}
        </HomeScrollRow>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-4">
          <CtaButton to="/find-my-program">
            {copy.unsureButton} <ArrowRight size={18} aria-hidden="true" />
          </CtaButton>
          <span className="text-[15px] text-fog light:text-fog-light">{copy.unsureNote}</span>
          <Link
            to="/programs"
            className="text-sm font-semibold text-chalk light:text-chalk-light no-underline hover:text-cta"
          >
            {copy.allPrograms}
          </Link>
        </div>
      </div>
    </section>
  )
}
