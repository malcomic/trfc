import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FINDER_BODY_SLOTS, type SiteImage } from '../../api/siteImages'

export default function PhotoCarousel({
  sex,
  images,
  value,
  onChange,
  minIndex = 1,
}: {
  sex: 'women' | 'men'
  images: Partial<Record<string, SiteImage>>
  value?: number
  onChange: (index: number) => void
  /** Only show photos at or leaner than this 1-based index (for G2). */
  minIndex?: number
}) {
  const slots = useMemo(
    () => FINDER_BODY_SLOTS.filter((slot) => slot.includes(`_${sex}_`)).slice(minIndex - 1),
    [sex, minIndex]
  )
  const initialCursor = value && value >= minIndex ? Math.min(slots.length - 1, value - minIndex) : 0
  const [cursor, setCursor] = useState(Math.max(0, initialCursor))
  const currentSlot = slots[cursor]
  const current = currentSlot ? images[currentSlot] : undefined
  const index = minIndex + cursor

  const pick = (nextCursor: number) => {
    setCursor(nextCursor)
    onChange(minIndex + nextCursor)
  }

  useEffect(() => {
    if (slots.length) onChange(minIndex + cursor)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed once when carousel mounts
  }, [])

  const label = current?.label || current?.alt_text || `Type ${index}`

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="relative w-full flex justify-center">
        <div className="w-[78%] max-w-[300px] box-border rounded-[14px] border-[1.5px] border-cta bg-[#fff8e3] p-2.5 flex flex-col gap-2">
          <div className="relative h-[290px] max-h-[50vh] rounded-[10px] bg-black/[0.06] overflow-hidden flex items-center justify-center">
            {current?.image_url ? (
              <img
                src={current.image_url}
                alt={current.alt_text || current.label || `Body type ${index}`}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <span className="text-[15px] text-fog px-4 text-center">
                Body photo {index} — upload in Admin › Site Images
              </span>
            )}
          </div>
          <div className="text-center px-1 pb-1">
            <div className="text-[15px] font-semibold text-night">{label}</div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Previous photo"
          disabled={cursor === 0}
          onClick={() => pick(Math.max(0, cursor - 1))}
          className="absolute left-0 top-[140px] z-10 w-11 h-11 rounded-full bg-night text-white border-2 border-cta shadow-[0_2px_10px_rgba(0,0,0,0.35)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
        >
          <ChevronLeft size={22} strokeWidth={3} />
        </button>
        <button
          type="button"
          aria-label="Next photo"
          disabled={cursor >= slots.length - 1}
          onClick={() => pick(Math.min(slots.length - 1, cursor + 1))}
          className="absolute right-0 top-[140px] z-10 w-11 h-11 rounded-full bg-night text-white border-2 border-cta shadow-[0_2px_10px_rgba(0,0,0,0.35)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
        >
          <ChevronRight size={22} strokeWidth={3} />
        </button>
      </div>

      <div className="flex gap-1.5 items-center">
        {slots.map((_, i) => (
          <button
            key={slots[i]}
            type="button"
            aria-label={`Photo ${minIndex + i}`}
            onClick={() => pick(i)}
            className={`h-1.5 rounded-full border-0 cursor-pointer transition-all ${
              i === cursor ? 'w-4 bg-cta' : 'w-1.5 bg-black/15'
            }`}
          />
        ))}
      </div>
    </div>
  )
}
