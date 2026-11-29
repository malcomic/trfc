import { ArrowRight } from 'lucide-react'
import { HOME_COPY } from '../../content/home'
import CtaButton from '../programs/CtaButton'

export default function HomeFinalCta() {
  const copy = HOME_COPY.finalCta

  return (
    <section className="bg-night text-white py-16 md:py-20 px-[6%]">
      <div className="max-w-[1200px] mx-auto flex flex-col items-center text-center gap-[18px]">
        <h2 className="m-0 font-barlow-condensed font-extrabold text-[clamp(36px,5vw,52px)] leading-none uppercase max-w-[800px]">
          {copy.heading}
        </h2>
        <p className="m-0 text-[17px] text-white/70 max-w-[520px]">{copy.body}</p>
        <CtaButton to="/find-my-program">
          {copy.button} <ArrowRight size={20} aria-hidden="true" />
        </CtaButton>
      </div>
    </section>
  )
}
