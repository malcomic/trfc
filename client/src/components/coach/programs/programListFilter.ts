import type { CoachProgramSummary } from '../../../api/coaches'

export type ProgramListTab = 'all' | 'quiet' | 'running'

export function programListFilter(
  programs: CoachProgramSummary[],
  opts: { q?: string; tab?: ProgramListTab }
): CoachProgramSummary[] {
  const q = (opts.q ?? '').trim().toLowerCase()
  const tab = opts.tab ?? 'all'
  return programs.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q)) return false
    if (tab === 'quiet') return (p.counts?.quiet ?? 0) > 0
    if (tab === 'running') return Boolean(p.currentBatch)
    return true
  })
}
