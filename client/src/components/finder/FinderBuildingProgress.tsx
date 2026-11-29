import type { FinderStepId } from '../../content/finder/types'

const ROW_LABELS = [
  'Checking your weight and goal',
  'Matching you to {program}',
  'Working out your pace',
  'Setting your dates',
  'Writing your plan',
] as const

const STAGE_PERCENTS: Record<'Building' | 'Building2' | 'Building3' | 'Building4', number[]> = {
  Building: [100, 100, 27, 0, 0],
  Building2: [100, 100, 100, 60, 0],
  Building3: [100, 100, 100, 100, 40],
  Building4: [100, 100, 100, 100, 100],
}

export default function FinderBuildingProgress({
  stepId,
  programName = 'your program',
}: {
  stepId: Extract<FinderStepId, 'Building' | 'Building2' | 'Building3' | 'Building4'>
  programName?: string
}) {
  const percents = STAGE_PERCENTS[stepId]
  return (
    <div className="w-full flex flex-col gap-3.5 mt-2">
      {ROW_LABELS.map((template, i) => {
        const pct = percents[i] ?? 0
        const label = template.replace('{program}', programName)
        const active = pct > 0
        const done = pct >= 100
        return (
          <div key={template} className="text-left">
            <div className="flex justify-between text-[13px] mb-1">
              <span className={done ? 'font-semibold text-night' : active ? 'font-medium text-night' : 'font-medium text-fog'}>
                {label}
              </span>
              <span className="text-fog tabular-nums">{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-black/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-cta transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
