export type CoachChipTone = 'quiet' | 'phase' | 'pain' | 'neutral' | 'urgent'

const toneClass: Record<CoachChipTone, string> = {
  quiet: 'bg-amber-500/20 text-amber-200 light:bg-amber-100 light:text-amber-900',
  phase: 'bg-accent/15 text-accent light:bg-accent-light/20 light:text-accent-light',
  pain: 'bg-red-500/25 text-red-300 light:bg-red-100 light:text-red-800',
  urgent: 'bg-red-500/25 text-red-300 light:bg-red-100 light:text-red-800',
  neutral: 'bg-white/10 text-fog light:bg-black/8 light:text-fog-light',
}

export default function CoachChip({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode
  tone?: CoachChipTone
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 font-barlow font-semibold text-xs shrink-0 ${toneClass[tone]}`}
    >
      {children}
    </span>
  )
}
