import type { TestimonialInterstitial } from '../../content/finder/interstitials'

export default function FinderTestimonial({ content }: { content: TestimonialInterstitial }) {
  return (
    <div className="w-full flex flex-col items-center gap-3.5 text-center py-2">
      <p className="m-0 text-[12px] text-fog">{content.subtitle}</p>

      <div className="w-full grid grid-cols-2 gap-2">
        {content.photos.map((photo) => (
          <div key={photo.src + photo.badge} className="relative overflow-hidden rounded-xl bg-black/[0.06]">
            <img
              src={photo.src}
              alt={photo.badge}
              className="w-full h-[200px] sm:h-[260px] object-cover block"
            />
            <span
              className={`absolute left-2 top-2 text-[11px] font-bold tracking-wide uppercase px-2 py-1 rounded-md ${
                photo.kind === 'after' ? 'bg-cta text-cta-ink' : 'bg-night text-white'
              }`}
            >
              {photo.badge}
            </span>
          </div>
        ))}
      </div>

      <p className="m-0 text-[12px] text-fog">{content.caption}</p>
      <p className="m-0 text-[15px] leading-relaxed text-night/90 italic max-w-sm">
        “{content.quote}”
      </p>
    </div>
  )
}
