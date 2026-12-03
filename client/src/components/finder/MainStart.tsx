import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import CtaButton from '../programs/CtaButton'

function highlightWhy(title: string): ReactNode {
  const re = /(why you're here\.)/i
  if (!re.test(title)) return title
  const parts = title.split(re)
  return parts.map((part, i) =>
    re.test(part) ? (
      <span key={i} className="text-cta">
        {part}
      </span>
    ) : (
      part
    )
  )
}

/**
 * First onboarding screen: a full-bleed photo with the wording and the button on top of it, the
 * same way the home page hero is built (dark gradient over the image, text and CtaButton above).
 */
export default function MainStart({
  title,
  subtitle,
  ctaLabel,
  onContinue,
}: {
  title: string
  subtitle: string
  ctaLabel: string
  onContinue: () => void
}) {
  return (
    <div className="relative w-full flex-1 min-h-[520px] flex flex-col overflow-hidden bg-night">
      <img
        src="/finder/start.jpg"
        alt="TRFC members training together with dumbbells"
        className="absolute inset-0 w-full h-full object-cover object-[45%_30%]"
      />
      {/* Bottom-up on phones so the faces stay clear; left-to-right on wide screens like the home hero. */}
      <div className="absolute inset-0 md:hidden bg-gradient-to-t from-night via-night/70 via-45% to-night/10 pointer-events-none" />
      <div className="absolute inset-0 hidden md:block bg-gradient-to-r from-night from-0% via-night/85 via-40% to-transparent to-75% pointer-events-none" />

      <div className="relative z-10 flex-1 flex flex-col w-full max-w-[1200px] mx-auto px-6 md:px-[6%]">
        <div className="pt-3 flex items-center justify-between">
          <span className="text-[15px] font-bold tracking-[2px] text-white">TRFC</span>
          <span className="text-[12px] text-white/70">Thika Road Fitness Community</span>
        </div>

        <div className="flex-1" />

        <div className="flex flex-col gap-4 max-w-xl pb-8 md:pb-14 text-left">
          <h1 className="m-0 font-barlow-condensed font-extrabold uppercase text-[clamp(40px,10vw,64px)] leading-[0.95] text-white">
            {highlightWhy(title)}
          </h1>
          <p className="m-0 text-[16px] md:text-lg leading-relaxed text-white/85">{subtitle}</p>
          <div className="pt-1">
            <CtaButton onClick={onContinue} className="w-full md:w-auto">
              {ctaLabel} <ArrowRight size={20} aria-hidden="true" />
            </CtaButton>
          </div>
        </div>
      </div>
    </div>
  )
}
