import { useEffect, useState } from 'react'
import type { GoalWindow } from '../../content/finder/goalWindow'

const WOMEN_SLIDES = [
  {
    src: '/home/results/b3.jpg',
    badge: '69 to 62 kg',
    caption: 'A real member, 69 kg to 62 kg in 8 weeks.',
  },
  {
    src: '/home/results/b5.jpg',
    badge: 'Size 40 to 34',
    caption: 'A real member, size 40 to size 34.',
  },
  {
    src: '/home/results/b1.jpg',
    badge: 'Same jacket, 10 months',
    caption: 'A real member, same jacket, January to November.',
  },
]

const MEN_SLIDES = [
  {
    src: '/home/results/b2.jpg',
    badge: '140 to 99 kg',
    caption: 'A real member, 140 kg to 99 kg.',
  },
  {
    src: '/home/results/b4.jpg',
    badge: '116 to 87.4 kg',
    caption: 'A real member, 116 kg to 87.4 kg.',
  },
  {
    src: '/home/results/b6.jpg',
    badge: 'Week 1 to week 5',
    caption: 'A real member, 87 kg to 80.1 kg in 5 weeks.',
  },
]

export default function FinderResultTimeline({
  sex = 'women',
  goalWindow,
}: {
  sex?: 'women' | 'men'
  goalWindow?: GoalWindow | null
}) {
  const slides = sex === 'men' ? MEN_SLIDES : WOMEN_SLIDES
  const [index, setIndex] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [railDrawn, setRailDrawn] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduceMotion(mq.matches)
    const onChange = () => setReduceMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    const t = window.setTimeout(() => setRailDrawn(true), 60)
    return () => {
      mq.removeEventListener?.('change', onChange)
      window.clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    if (reduceMotion || slides.length < 2) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 3200)
    return () => window.clearInterval(id)
  }, [reduceMotion, slides.length])

  const hasKg =
    typeof goalWindow?.startKg === 'number' && typeof goalWindow?.goalKg === 'number'
  const startKg = hasKg ? goalWindow!.startKg! : undefined
  const halfwayKg = hasKg ? goalWindow!.halfwayKg : undefined
  const goalKg = hasKg ? goalWindow!.goalKg! : undefined

  return (
    <div className="w-full flex flex-col items-center gap-3.5 text-center">
      {hasKg && (
        <div className="w-full">
          <div className="relative h-[18px]">
            <div className="absolute left-[7px] right-[7px] top-2 h-[3px] rounded bg-black/10" />
            <div
              className="absolute left-[7px] top-2 h-[3px] rounded bg-cta transition-[width] duration-1000"
              style={{ width: railDrawn ? 'calc(100% - 14px)' : '0' }}
            />
            <div className="absolute left-0 top-0.5 w-3.5 h-3.5 rounded-full bg-cta" />
            <div
              className={`absolute left-[calc(50%-7px)] top-0.5 w-3.5 h-3.5 rounded-full transition-colors duration-500 ${
                railDrawn ? 'bg-cta' : 'bg-black/15'
              }`}
            />
            <div
              className={`absolute right-0 top-0.5 w-3.5 h-3.5 rounded-full transition-colors duration-700 delay-200 ${
                railDrawn ? 'bg-cta' : 'bg-black/15'
              }`}
            />
          </div>
          <div className="flex justify-between text-[11px] text-fog mt-1.5">
            <span className="font-semibold text-night text-left">
              Today
              <br />
              {startKg} kg
            </span>
            <span className="text-center">
              Halfway
              <br />
              {halfwayKg} kg
            </span>
            <span className="font-semibold text-night text-right">
              Goal
              <br />
              {goalKg} kg
            </span>
          </div>
        </div>
      )}

      <div className="relative w-full min-h-[300px] max-h-[380px] flex-1 rounded-[14px] border-[1.5px] border-cta p-2.5 box-border">
        {slides.map((slide, i) => (
          <div
            key={slide.src}
            className={`absolute inset-2.5 flex flex-col items-center gap-2.5 transition-opacity duration-700 ${
              i === index ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="relative w-full flex-1 min-h-[220px] rounded-xl overflow-hidden bg-black/[0.06]">
              <img
                src={slide.src}
                alt={slide.badge}
                className="absolute inset-0 w-full h-full object-cover object-top"
              />
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-night text-white font-bold text-[13px] px-3 py-1 rounded-[14px]">
                {slide.badge}
              </span>
            </div>
            <p className="m-0 text-[13px] text-fog">{slide.caption}</p>
          </div>
        ))}
      </div>

      {goalWindow?.footnote && (
        <p className="m-0 text-[11px] leading-relaxed text-fog">{goalWindow.footnote}</p>
      )}
    </div>
  )
}
