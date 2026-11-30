import { useMemo, useState } from 'react'

type LengthUnit = 'cm' | 'ft'
type MassUnit = 'kg' | 'lbs'

function cmToDisplay(cm: number | undefined, unit: LengthUnit): string {
  if (cm == null || !Number.isFinite(cm)) return ''
  if (unit === 'cm') return String(Math.round(cm))
  const totalInches = cm / 2.54
  const feet = Math.floor(totalInches / 12)
  const inches = Math.round(totalInches - feet * 12)
  return `${feet}'${inches}"`
}

function parseLength(raw: string, unit: LengthUnit): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (unit === 'cm') {
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : undefined
  }
  const m = trimmed.match(/^(\d+)\s*['’]?\s*(\d+)?/)
  if (!m) {
    const feetOnly = Number(trimmed)
    return Number.isFinite(feetOnly) ? feetOnly * 30.48 : undefined
  }
  const feet = Number(m[1])
  const inches = Number(m[2] || 0)
  return (feet * 12 + inches) * 2.54
}

function kgToDisplay(kg: number | undefined, unit: MassUnit): string {
  if (kg == null || !Number.isFinite(kg)) return ''
  if (unit === 'kg') return String(Math.round(kg * 10) / 10)
  return String(Math.round(kg * 2.20462 * 10) / 10)
}

function parseMass(raw: string, unit: MassUnit): number | undefined {
  const n = Number(raw.trim())
  if (!Number.isFinite(n)) return undefined
  return unit === 'kg' ? n : n / 2.20462
}

const fieldClass =
  'w-full min-h-[52px] px-3.5 rounded-[10px] border-[1.5px] border-cta bg-[#fff8e3] text-night font-barlow text-[16px] outline-none'
const toggleTrack = 'inline-flex gap-0 rounded-[14px] bg-black/[0.06] p-0.5 self-center'
const toggleBtn = 'px-3 py-1 rounded-[12px] text-[13px] border-0 cursor-pointer bg-transparent text-fog'
const toggleOn = 'bg-white font-semibold text-night shadow-sm'

export function FinderLengthField({
  label = 'Height',
  valueCm,
  onChangeCm,
}: {
  label?: string
  valueCm?: number
  onChangeCm: (cm: number | undefined) => void
}) {
  const [unit, setUnit] = useState<LengthUnit>('cm')
  const [draft, setDraft] = useState(() => cmToDisplay(valueCm, 'cm'))

  const switchUnit = (next: LengthUnit) => {
    setUnit(next)
    setDraft(cmToDisplay(valueCm, next))
  }

  return (
    <div className="w-full text-left flex flex-col gap-3">
      <label className="text-[13px] text-fog">{label}</label>
      <div className="flex items-center gap-2.5">
        <span className="text-[16px] text-fog w-8 shrink-0">{unit}</span>
        <input
          type="text"
          inputMode={unit === 'cm' ? 'numeric' : 'text'}
          placeholder={unit === 'cm' ? '170' : `5'7"`}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            onChangeCm(parseLength(e.target.value, unit))
          }}
          className={fieldClass}
        />
      </div>
      <div className={toggleTrack}>
        {(['ft', 'cm'] as const).map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => switchUnit(u)}
            className={`${toggleBtn} ${unit === u ? toggleOn : ''}`}
          >
            {u}
          </button>
        ))}
      </div>
    </div>
  )
}

export function FinderMassField({
  label = 'Current weight',
  valueKg,
  onChangeKg,
}: {
  label?: string
  valueKg?: number
  onChangeKg: (kg: number | undefined) => void
}) {
  const [unit, setUnit] = useState<MassUnit>('kg')
  const display = useMemo(() => kgToDisplay(valueKg, unit), [valueKg, unit])
  const [draft, setDraft] = useState(display)
  const [focused, setFocused] = useState(false)

  const shown = focused ? draft : display

  const switchUnit = (next: MassUnit) => {
    setUnit(next)
    setDraft(kgToDisplay(valueKg, next))
  }

  return (
    <div className="w-full text-left flex flex-col gap-3">
      <label className="text-[13px] text-fog">{label}</label>
      <div className="flex items-center gap-2.5">
        <span className="text-[16px] text-fog w-8 shrink-0">{unit}</span>
        <input
          type="number"
          inputMode="decimal"
          placeholder={unit === 'kg' ? '85' : '187'}
          value={shown}
          onFocus={() => {
            setFocused(true)
            setDraft(display)
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setDraft(e.target.value)
            onChangeKg(parseMass(e.target.value, unit))
          }}
          className={fieldClass}
        />
      </div>
      <div className={toggleTrack}>
        {(['lbs', 'kg'] as const).map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => switchUnit(u)}
            className={`${toggleBtn} ${unit === u ? toggleOn : ''}`}
          >
            {u}
          </button>
        ))}
      </div>
    </div>
  )
}
