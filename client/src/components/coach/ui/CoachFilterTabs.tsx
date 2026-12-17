export interface CoachFilterTab {
  id: string
  label: string
}

export default function CoachFilterTabs({
  tabs,
  value,
  onChange,
  'aria-label': ariaLabel = 'Filter',
}: {
  tabs: CoachFilterTab[]
  value: string
  onChange: (id: string) => void
  'aria-label'?: string
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const pressed = value === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(tab.id)}
            className={`min-h-[40px] px-3.5 font-barlow font-medium text-sm transition-colors ${
              pressed
                ? 'bg-cta text-cta-ink'
                : 'border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5'
            }`}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}
