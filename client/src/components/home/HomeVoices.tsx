import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { HOME_COPY } from '../../content/home'
import type { Testimonial } from '../../api/testimonials'

interface HomeVoicesProps {
  testimonials: Testimonial[]
}

export default function HomeVoices({ testimonials }: HomeVoicesProps) {
  const copy = HOME_COPY.voices
  if (testimonials.length === 0) return null

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
          <h2 className="mt-1.5 mb-0 font-barlow-condensed font-extrabold text-[clamp(32px,4vw,44px)] leading-none uppercase text-chalk light:text-chalk-light">
            {copy.heading}
          </h2>
        </div>
        <Link
          to="/testimonials"
          className="text-sm font-semibold border border-chalk/40 light:border-chalk-light/40 rounded-md px-3.5 py-2 text-chalk light:text-chalk-light no-underline hover:border-cta hover:text-cta"
        >
          {copy.allLink}
        </Link>
      </div>
      <div className="flex flex-wrap gap-4">
        {testimonials.map((t) => (
          <div
            key={t.id}
            className="flex-1 basis-[320px] max-w-[520px] min-w-0 box-border bg-ink light:bg-white border border-white/10 light:border-black/10 rounded-[14px] p-[22px] flex flex-col gap-3"
          >
            <div className="flex gap-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={14}
                  className={
                    i < t.rating
                      ? 'text-cta fill-cta'
                      : 'text-fog light:text-fog-light'
                  }
                />
              ))}
            </div>
            <p className="m-0 text-base leading-relaxed text-chalk/90 light:text-chalk-light/90 flex-1">
              &ldquo;{t.message}&rdquo;
            </p>
            <div className="text-sm font-bold text-chalk light:text-chalk-light">{t.member_name}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
