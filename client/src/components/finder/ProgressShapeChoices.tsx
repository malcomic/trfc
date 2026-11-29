import type { FinderAnswers } from '../../content/finder/types'
import { PROGRESS_OPTIONS } from '../../content/finder/questions'

const SHAPES: Record<NonNullable<FinderAnswers['progressShape']>, string> = {
  steady: 'M4 30 L52 8',
  fast_then_slow: 'M4 30 C12 10 28 8 52 6',
  ups_and_downs: 'M4 30 L14 18 L22 24 L32 12 L40 18 L52 6',
}

const base =
  'w-full flex items-center gap-3.5 min-h-[72px] rounded-[10px] px-3.5 text-left text-[15px] border-[1.5px] transition-colors cursor-pointer'
const off = 'bg-black/[0.04] text-night border-transparent hover:border-black/20'
const on = 'bg-cta/20 border-cta font-medium text-night'

export default function ProgressShapeChoices({
  value,
  onPick,
}: {
  value?: FinderAnswers['progressShape']
  onPick: (value: NonNullable<FinderAnswers['progressShape']>) => void
}) {
  return (
    <div className="w-full flex flex-col gap-2.5">
      {PROGRESS_OPTIONS.map((option) => {
        const selected = value === option.value
        const shape = SHAPES[option.value as NonNullable<FinderAnswers['progressShape']>]
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(option.value as NonNullable<FinderAnswers['progressShape']>)}
            className={`${base} ${selected ? on : off}`}
          >
            <svg
              width="56"
              height="36"
              viewBox="0 0 56 36"
              aria-hidden="true"
              className="shrink-0 rounded-md bg-white"
            >
              <path
                d={shape}
                fill="none"
                stroke={selected ? '#FFC83D' : '#9a9a9a'}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
            <span>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
