import type { ChoiceOption } from '../../content/finder/questions'

const base =
  'w-full px-4 py-3 text-left rounded-[10px] font-barlow text-[16px] border-[1.5px] transition-colors cursor-pointer'
const off = 'bg-black/[0.04] text-night border-transparent hover:border-black/20'
const on = 'bg-cta/20 border-cta font-medium text-night'
const simple = `${base} min-h-[56px] flex items-center justify-center text-center`
const described = `${base} min-h-[72px] flex flex-col gap-0.5 justify-center`

export function ChoiceList({
  options,
  value,
  onPick,
}: {
  options: ChoiceOption[]
  value?: string | null
  onPick: (value: string) => void
}) {
  const anyDescribed = options.some((o) => o.description)
  return (
    <div className="w-full flex flex-col gap-2.5">
      {options.map((option) => {
        const selected = value === option.value
        const hasDesc = !!option.description
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(option.value)}
            className={`${hasDesc || anyDescribed ? described : simple} ${selected ? on : off}`}
          >
            <span className={hasDesc ? 'font-semibold' : undefined}>{option.label}</span>
            {option.description && (
              <span className="text-[13px] leading-snug text-fog font-normal">{option.description}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function MultiChoiceList({
  options,
  values,
  max,
  onChange,
  variant = 'list',
}: {
  options: ChoiceOption[]
  values: string[]
  max: number
  onChange: (next: string[]) => void
  variant?: 'list' | 'grid' | 'checklist'
}) {
  const toggle = (value: string, selected: boolean, locked: boolean) => {
    if (selected) onChange(values.filter((v) => v !== value))
    else if (!locked) onChange([...values, value])
  }

  if (variant === 'grid') {
    return (
      <div className="w-full grid grid-cols-2 gap-2.5">
        {options.map((option) => {
          const selected = values.includes(option.value)
          const locked = !selected && values.length >= max
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              disabled={locked}
              onClick={() => toggle(option.value, selected, locked)}
              className={`${base} min-h-[56px] flex items-center justify-center text-center ${
                selected ? on : off
              } ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    )
  }

  if (variant === 'checklist') {
    return (
      <div className="w-full flex flex-col gap-2.5">
        {options.map((option) => {
          const selected = values.includes(option.value)
          const locked = !selected && values.length >= max
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              disabled={locked}
              onClick={() => toggle(option.value, selected, locked)}
              className={`${base} min-h-[56px] flex items-center gap-3 text-left ${
                selected ? on : off
              } ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <span
                aria-hidden="true"
                className={`w-[18px] h-[18px] rounded-[5px] border-[1.5px] shrink-0 flex items-center justify-center ${
                  selected ? 'bg-cta border-cta' : 'border-black/25 bg-white'
                }`}
              >
                {selected && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="3">
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </span>
              <span>{option.label}</span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="w-full flex flex-col gap-2.5">
      {options.map((option) => {
        const selected = values.includes(option.value)
        const locked = !selected && values.length >= max
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={locked}
            onClick={() => toggle(option.value, selected, locked)}
            className={`${simple} ${selected ? on : off} ${locked ? 'opacity-40 cursor-not-allowed' : ''}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
