import { Link } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { HOME_COPY } from '../../content/home'
import { getSafeImageUrl } from '../../utils/imageUrl'

const EVENT_IMAGE_FALLBACK =
  'https://images.unsplash.com/photo-1571008887538-b36bb32f4571?w=600&q=80'

interface HomeEventsProps {
  events: any[]
  loading: boolean
  error: string
}

export default function HomeEvents({ events, loading, error }: HomeEventsProps) {
  const copy = HOME_COPY.events

  return (
    <section className="bg-ink light:bg-ink-light py-16 md:py-20 px-[6%]">
      <div className="max-w-[1200px] mx-auto flex flex-col gap-6">
        {error && (
          <div className="flex items-start gap-2.5 bg-red-500/10 border border-red-500/20 border-l-4 border-l-red-500 px-4 py-3.5 text-sm text-red-600 dark:text-red-400">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold tracking-[1.5px] uppercase text-cta">{copy.eyebrow}</span>
            <h2 className="mt-1.5 mb-0 font-barlow-condensed font-extrabold text-[clamp(32px,4vw,44px)] leading-none uppercase text-chalk light:text-chalk-light">
              {copy.heading}
            </h2>
          </div>
          <Link
            to="/events"
            className="text-sm font-semibold border border-chalk/40 light:border-chalk-light/40 rounded-md px-3.5 py-2 text-chalk light:text-chalk-light no-underline hover:border-cta hover:text-cta"
          >
            {copy.allLink}
          </Link>
        </div>

        {loading ? (
          <div className="text-center py-10 text-fog light:text-fog-light font-barlow-condensed tracking-widest uppercase">
            Loading events...
          </div>
        ) : events.length > 0 ? (
          <div className="flex flex-wrap gap-4">
            {events.map((event: any) => (
              <Link
                key={event.id}
                to={`/events/${event.id}`}
                className="flex-1 basis-[320px] max-w-[520px] min-w-0 box-border border border-white/10 light:border-black/10 rounded-[14px] p-3.5 flex gap-3.5 items-center no-underline hover:border-cta transition-colors"
              >
                <img
                  src={getSafeImageUrl(event.image_url, EVENT_IMAGE_FALLBACK)}
                  alt={event.title}
                  onError={(e) => {
                    ;(e.target as HTMLImageElement).src = EVENT_IMAGE_FALLBACK
                  }}
                  className="w-[88px] h-[88px] rounded-[10px] object-cover flex-none bg-smoke light:bg-smoke-light"
                />
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-chalk light:text-chalk-light truncate">
                    {event.title}
                  </div>
                  <div className="text-[13px] text-fog light:text-fog-light mt-0.5 truncate">
                    {event.location || 'Date to be announced'}
                  </div>
                  <div className="text-[13px] font-bold text-chalk light:text-chalk-light mt-1">
                    {event.all_types_sold_out
                      ? 'Sold out'
                      : event.min_price == null
                        ? '—'
                        : Number(event.min_price) === 0
                          ? 'FREE'
                          : `From KES ${Number(event.min_price).toLocaleString()}`}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-10 text-fog light:text-fog-light font-barlow-condensed tracking-widest uppercase">
            No upcoming events yet — check back soon!
          </div>
        )}
      </div>
    </section>
  )
}
