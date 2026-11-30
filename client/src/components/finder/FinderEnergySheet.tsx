import type { ChoiceOption } from '../../content/finder/questions'
import { ChoiceList } from './ChoiceList'

export default function FinderEnergySheet({
  question,
  options,
  value,
  onPick,
}: {
  question: string
  options: ChoiceOption[]
  value?: string | null
  onPick: (value: string) => void
}) {
  return (
    <div className="absolute left-0 right-0 bottom-0 bg-white rounded-t-[18px] shadow-[0_-4px_20px_rgba(0,0,0,0.18)] px-6 pt-5 pb-7 flex flex-col items-center gap-3 text-center z-10">
      <div className="w-11 h-11 rounded-full bg-cta/25 flex items-center justify-center">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#8a6414"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
        </svg>
      </div>
      <div className="text-[16px] font-bold leading-snug text-night">{question}</div>
      <div className="w-full">
        <ChoiceList options={options} value={value} onPick={onPick} />
      </div>
    </div>
  )
}
