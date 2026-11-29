import { ChoiceList } from './ChoiceList'

const OPTIONS = [
  { value: 'yes', label: 'Yes, I have a date' },
  { value: 'not_yet', label: 'Not yet' },
]

/**
 * Yes / Not yet for race or trip dates. When Yes, shows a date input.
 * `null` means Not yet; a string is the chosen YYYY-MM-DD; undefined is unanswered.
 */
export default function DateOrSkip({
  value,
  onChange,
}: {
  value: string | null | undefined
  onChange: (next: string | null) => void
}) {
  const pick =
    value === null ? 'not_yet' : value !== undefined && value !== '' ? 'yes' : undefined

  return (
    <div className="w-full space-y-3">
      <ChoiceList
        options={OPTIONS}
        value={pick}
        onPick={(v) => {
          if (v === 'not_yet') onChange(null)
          else onChange(value && value.length ? value : new Date().toISOString().slice(0, 10))
        }}
      />
      {pick === 'yes' && (
        <input
          type="date"
          value={value || ''}
          onChange={(e) => onChange(e.target.value || new Date().toISOString().slice(0, 10))}
          className="w-full min-h-[52px] px-3.5 rounded-[10px] border-[1.5px] border-cta bg-[#fff8e3] text-night font-barlow text-[15px] outline-none"
        />
      )}
    </div>
  )
}
