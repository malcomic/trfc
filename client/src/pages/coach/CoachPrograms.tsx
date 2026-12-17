import { useEffect, useMemo, useState } from 'react'
import { Loader, Search } from 'lucide-react'
import { getCoachProgramsWithPlaces, type CoachPlaces, type CoachProgramSummary } from '../../api/coaches'
import { formatShortDay } from '../../utils/joinError'
import {
  programListFilter,
  type ProgramListTab,
} from '../../components/coach/programs/programListFilter'
import {
  CoachFilterTabs,
  CoachIntroHeader,
  CoachProgramCard,
  coachCardBorder,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

function programMeta(program: CoachProgramSummary): string {
  const women = program.counts?.byGender.woman ?? 0
  const men = program.counts?.byGender.man ?? 0
  const quiet = program.counts?.quiet ?? 0
  const places =
    program.placesUsed !== undefined ? `${program.placesUsed} places` : `${program.enrolledCount} enrolled`
  const parts = [`${women} women`, `${men} men`, places]
  if (quiet > 0) parts.push(`${quiet} quiet`)
  return parts.join(' · ')
}

function programFooter(program: CoachProgramSummary) {
  const batch = program.currentBatch
  const next = program.nextBatch
  if (!batch && !next) return null
  return (
    <div className={`space-y-1 text-sm ${coachMuted}`}>
      {batch && (
        <p className="m-0">
          <span className="text-chalk light:text-chalk-light font-semibold">Running:</span> {batch.name}
          {batch.openWeek ? ` · week ${batch.openWeek} open` : ''}
          {batch.nextWeekOpensOn ? ` · next week ${formatShortDay(batch.nextWeekOpensOn)}` : ''}
        </p>
      )}
      {next && (
        <p className="m-0">
          <span className="text-chalk light:text-chalk-light font-semibold">Next:</span> {next.name} starts{' '}
          {formatShortDay(next.startDate)}
        </p>
      )}
    </div>
  )
}

export default function CoachPrograms() {
  const [programs, setPrograms] = useState<CoachProgramSummary[]>([])
  const [places, setPlaces] = useState<CoachPlaces | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<ProgramListTab>('all')

  useEffect(() => {
    let cancelled = false
    getCoachProgramsWithPlaces()
      .then((data) => {
        if (cancelled) return
        setPrograms(data.programs)
        setPlaces(data.places)
      })
      .catch(() => !cancelled && setError('Could not load programs.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const view = useMemo(() => programListFilter(programs, { q, tab }), [programs, q, tab])
  const [featured, ...rest] = view

  const tabs = [
    { id: 'all', label: 'All programs' },
    { id: 'quiet', label: 'Quiet' },
    { id: 'running', label: 'Running' },
  ]

  return (
    <div className={coachSectionGap}>
      <CoachIntroHeader
        eyebrow="Built for progress"
        title="The right next challenge."
        subline={
          places
            ? `${places.used} of ${places.limit} places · Programs assigned to you`
            : 'Programs assigned to you by an admin'
        }
      />

      {loading && (
        <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
          <Loader className="animate-spin" size={18} /> Loading…
        </div>
      )}
      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      {!loading && !error && (
        <>
          <div className={`relative ${coachCardBorder} bg-ash/40 light:bg-ash-light/60`}>
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fog light:text-fog-light pointer-events-none"
              aria-hidden
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search programs"
              aria-label="Search programs"
              className="w-full pl-11 pr-3 min-h-[44px] bg-transparent border-0 text-chalk light:text-chalk-light font-barlow text-sm outline-none"
            />
          </div>

          <CoachFilterTabs
            tabs={tabs}
            value={tab}
            onChange={(id) => setTab(id as ProgramListTab)}
            aria-label="Program filter"
          />

          {programs.length === 0 ? (
            <p className={`m-0 ${coachMuted}`}>No programs assigned yet.</p>
          ) : view.length === 0 ? (
            <p className={`m-0 ${coachMuted}`}>No programs match these filters.</p>
          ) : (
            <div className="space-y-4">
              {featured && (
                <CoachProgramCard
                  variant="featured"
                  to={`/dashboard/coach/programs/${featured.slug}`}
                  title={featured.name}
                  eyebrow="TRFC assigned"
                  meta={programMeta(featured)}
                  footer={programFooter(featured)}
                />
              )}
              {rest.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {rest.map((program) => (
                    <CoachProgramCard
                      key={program.id}
                      variant="compact"
                      to={`/dashboard/coach/programs/${program.slug}`}
                      title={program.name}
                      meta={programMeta(program)}
                      footer={programFooter(program)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <p className={`m-0 text-sm ${coachMuted}`}>
            You cannot add or remove assignments yourself. Shared programs are view-only for coaching work.
          </p>
        </>
      )}
    </div>
  )
}
