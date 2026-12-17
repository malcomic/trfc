import { describe, expect, it } from 'vitest'
import { programListFilter } from '../../components/coach/programs/programListFilter'
import type { CoachProgramSummary } from '../../api/coaches'

const prog = (over: Partial<CoachProgramSummary> & { id: string; name: string }): CoachProgramSummary => ({
  slug: over.id,
  status: 'active',
  assignedAt: '2024-01-01',
  enrolledCount: 1,
  ...over,
})

describe('programListFilter', () => {
  const rows = [
    prog({
      id: 'a',
      name: 'Strength Foundations',
      counts: { quiet: 2, byGender: { woman: 1, man: 1, unknown: 0 } },
      currentBatch: {
        id: 'b1',
        name: 'Batch 1',
        startDate: '2024-01-01',
        graduationDate: null,
        enrolClosesOn: '2024-01-01',
      },
    }),
    prog({
      id: 'b',
      name: 'Build & Balance',
      counts: { quiet: 0, byGender: { woman: 0, man: 0, unknown: 0 } },
      currentBatch: null,
    }),
  ]

  it('filters by search, quiet, and running', () => {
    expect(programListFilter(rows, { q: 'strength' })).toHaveLength(1)
    expect(programListFilter(rows, { tab: 'quiet' }).map((p) => p.id)).toEqual(['a'])
    expect(programListFilter(rows, { tab: 'running' }).map((p) => p.id)).toEqual(['a'])
    expect(programListFilter(rows, { tab: 'all' })).toHaveLength(2)
  })
})
