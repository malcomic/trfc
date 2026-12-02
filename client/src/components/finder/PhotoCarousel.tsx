import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FINDER_BODY_SLOTS, type SiteImage } from '../../api/siteImages'

interface Slide {
  slot: string
  /** Real 1-based slot number for this sex (never the position in the filtered list). */
  number: number
  image: SiteImage
}

export default function PhotoCarousel({
  sex,
  images,
  value,
  onChange,
  startIndex = 1,
}: {
  sex: 'women' | 'men'
  images: Partial<Record<string, SiteImage>>
  /** Real 1-based slot number of the chosen photo. */
  value?: number
  onChange: (index: number) => void
  /** Slot number to open on when nothing is chosen yet; all photos stay reachable. */
  startIndex?: number
}) {
  const slides = useMemo<Slide[]>(
    () =>
      FINDER_BODY_SLOTS.filter((slot) => slot.includes(`_${sex}_`)).flatMap((slot, i): Slide[] => {
        const image = images[slot]
        return image?.image_url ? [{ slot, number: i + 1, image }] : []
      }),
    [sex, images]
  )

  const defaultNumber = useMemo(() => {
    if (!slides.length) return undefined
    const atOrAfter = slides.find((s) => s.number >= startIndex)
    return (atOrAfter ?? slides[slides.length - 1]).number
  }, [slides, startIndex])

  const [selected, setSelected] = useState<number | undefined>(value)
  const selectedValid = slides.some((s) => s.number === selected)
  const activeNumber = selectedValid ? selected : defaultNumber
  const cursor = slides.findIndex((s) => s.number === activeNumber)
  const current = cursor >= 0 ? slides[cursor] : undefined

  // Seed the answer once photos are available (they load after the step mounts).
  useEffect(() => {
    if (!selectedValid && defaultNumber !== undefined) {
      setSelected(defaultNumber)
      onChange(defaultNumber)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to slide availability
  }, [selectedValid, defaultNumber])

  const pick = (nextCursor: number) => {
    const next = slides[nextCursor]
    if (!next) return
    setSelected(next.number)
    onChange(next.number)
  }

  const label = current?.image.label || current?.image.alt_text || (current ? `Type ${current.number}` : '')

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="relative w-full flex justify-center">
        <div className="w-[78%] max-w-[300px] box-border rounded-[14px] border-[1.5px] border-cta bg-[#fff8e3] p-2.5 flex flex-col gap-2">
          <div className="rounded-[10px] bg-black/[0.06] overflow-hidden flex items-center justify-center min-h-[220px]">
            {current ? (
              <img
                src={current.image.image_url}
                alt={current.image.alt_text || current.image.label || `Body type ${current.number}`}
                className="block w-full h-auto max-h-[60vh] object-contain"
              />
            ) : (
              <span className="text-[15px] text-fog px-4 text-center">
                Body photos — upload in Admin › Site Images
              </span>
            )}
          </div>
          {current && (
            <div className="text-center px-1 pb-1">
              <div className="text-[15px] font-semibold text-night">{label}</div>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label="Previous photo"
          disabled={cursor <= 0}
          onClick={() => pick(Math.max(0, cursor - 1))}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-night text-white border-2 border-cta shadow-[0_2px_10px_rgba(0,0,0,0.35)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
        >
          <ChevronLeft size={22} strokeWidth={3} />
        </button>
        <button
          type="button"
          aria-label="Next photo"
          disabled={cursor < 0 || cursor >= slides.length - 1}
          onClick={() => pick(Math.min(slides.length - 1, cursor + 1))}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-night text-white border-2 border-cta shadow-[0_2px_10px_rgba(0,0,0,0.35)] flex items-center justify-center disabled:opacity-45 cursor-pointer"
        >
          <ChevronRight size={22} strokeWidth={3} />
        </button>
      </div>

      <div className="flex gap-1.5 items-center">
        {slides.map((slide, i) => (
          <button
            key={slide.slot}
            type="button"
            aria-label={`Photo ${slide.number}`}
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
