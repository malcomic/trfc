import { useEffect, useState } from 'react'
import type { GoalWindow } from '../../content/finder/goalWindow'
import type { ResultSlide } from '../../content/finder/storySlides'
import FinderCelebration from './FinderCelebration'

/** How long each slide stays up (Today, Halfway, Goal). The long goal hold is the pause before looping. */
export const RESULT_HOLD_MS = [6000, 6000, 9000] as const

const STAGES = ['Today', 'Halfway', 'Goal'] as const

export default function FinderResultTimeline({
  slides,
  goalWindow,
}: {
  slides: ResultSlide[]
  goalWindow?: GoalWindow | null
}) {
  const [index, setIndex] = useState(0)
  const [cycle, setCycle] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduceMotion(mq.matches)
    const onChange = () => setReduceMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const lastIndex = Math.max(0, slides.length - 1)

  // Hold the current slide, then move on; the last slide wraps back to the first.
  useEffect(() => {
    if (reduceMotion || slides.length < 2) return
    const hold = RESULT_HOLD_MS[Math.min(index, RESULT_HOLD_MS.length - 1)]!
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % slides.length), hold)
    return () => window.clearTimeout(id)
  }, [index, reduceMotion, slides.length])

  // Replay the celebration every time the goal slide comes up.
  useEffect(() => {
    if (index === lastIndex && slides.length > 1) setCycle((c) => c + 1)
  }, [index, lastIndex, slides.length])

  const hasKg =
    typeof goalWindow?.startKg === 'number' && typeof goalWindow?.goalKg === 'number'
  const kgLines = hasKg
    ? [goalWindow!.startKg, goalWindow!.halfwayKg, goalWindow!.goalKg].map((kg) => `${kg} kg`)
    : []

  const progress = lastIndex > 0 ? index / lastIndex : 0
  const onGoal = slides.length > 1 && index === lastIndex

  return (
    <div className="w-full flex flex-col items-center gap-3.5 text-center">
      <div className="w-full">
        <div className="relative h-[18px]">
          <div className="absolute left-[7px] right-[7px] top-2 h-[3px] rounded bg-black/10" />
          <div
            data-testid="timeline-rail-fill"
            data-progress={progress}
            className="absolute left-[7px] top-2 h-[3px] rounded bg-cta transition-[width] duration-[1200ms] ease-out"
            style={{ width: `calc((100% - 14px) * ${progress})` }}
          />
          {STAGES.map((stage, i) => {
            const reached = i <= index
            const position =
              i === 0 ? 'left-[-6px]' : i === 1 ? 'left-[calc(50%-13px)]' : 'right-[-6px]'
            return (
              <button
                key={stage}
                type="button"
                aria-label={`Show ${stage}`}
                onClick={() => setIndex(i)}
                className={`absolute top-[-4px] ${position} w-[26px] h-[26px] flex items-center justify-center bg-transparent border-0 p-0 cursor-pointer`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full transition-colors duration-500 ${
                    reached ? 'bg-cta' : 'bg-black/15'
                  }`}
                />
              </button>
            )
          })}
        </div>
        <div className="flex justify-between text-[12px] text-fog mt-1.5">
          {STAGES.map((stage, i) => (
            <button
              key={stage}
              type="button"
              onClick={() => setIndex(i)}
              className={`bg-transparent border-0 p-0 cursor-pointer text-[12px] ${
                i === 0 ? 'text-left' : i === 1 ? 'text-center' : 'text-right'
              } ${i === index ? 'font-semibold text-night' : 'text-fog'}`}
            >
              {stage}
              {kgLines[i] && (
                <>
                  <br />
                  {kgLines[i]}
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full rounded-[14px] border-[1.5px] border-cta p-2.5 box-border flex flex-col gap-2.5">
        <div className="relative w-full h-[340px] max-h-[52vh] rounded-xl overflow-hidden bg-night">
          {slides.map((slide, i) => (
            <div
              key={slide.src}
              data-testid={`timeline-slide-${i}`}
              data-active={i === index}
              aria-hidden={i !== index}
              className={`absolute inset-0 transition-opacity duration-[900ms] ${
                i === index ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <img src={slide.src} alt={slide.alt} className="w-full h-full object-contain" />
              {slide.badge && (
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-night text-white font-bold text-[14px] px-3 py-1 rounded-[14px]">
                  {slide.badge}
                </span>
              )}
            </div>
          ))}
          {onGoal && <FinderCelebration key={cycle} reduceMotion={reduceMotion} />}
        </div>
        <div className="grid">
          {slides.map((slide, i) => (
            <p
              key={slide.src}
              className={`col-start-1 row-start-1 m-0 text-[14px] text-fog transition-opacity duration-[900ms] ${
                i === index ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden={i !== index}
            >
              {slide.caption || '\u00a0'}
            </p>
          ))}
        </div>
      </div>

      {goalWindow?.footnote && (
        <p className="m-0 text-[13px] leading-relaxed text-fog">{goalWindow.footnote}</p>
      )}
    </div>
  )
}
