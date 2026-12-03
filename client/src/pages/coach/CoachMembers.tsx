import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, Loader, PenSquare } from 'lucide-react'
import {
  GENDER_LABELS,
  STAGE_LABELS,
  getCoachMembers,
  type CoachMembersResponse,
  type MemberGender,
  type MemberStage,
} from '../../api/coaches'
import ComplianceCells from '../../components/coach/ComplianceCells'
import FlagBadges from '../../components/coach/FlagBadges'
import NewMessageDialog from '../../components/coach/NewMessageDialog'
import {
  EMPTY_ROW_FILTERS,
  SORT_LABELS,
  agoLabel,
  batchOptions,
  filterMemberRows,
  sortMemberRows,
  type FlagFilter,
  type MemberRowFilters,
  type MemberSort,
} from '../../components/coach/memberFilters'
import {
  BROADCAST_MAX,
  allInViewSelected,
  clearView,
  memberKey,
  selectAllInView,
  toggleKey,
} from '../../components/coach/memberSelection'

const field =
  'px-3 min-h-[44px] bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'

const stageTone: Record<MemberStage, string> = {
  registered: 'bg-sky-500/20 text-sky-200 light:text-sky-800',
  active: 'bg-emerald-500/20 text-emerald-200 light:text-emerald-800',
  frozen: 'bg-sky-400/20 text-sky-200 light:text-sky-800',
  finished: 'bg-white/10 light:bg-black/10 text-fog light:text-fog-light',
  dropped: 'bg-red-500/20 text-red-300 light:text-red-700',
}

const chip = 'inline-block px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase'

export default function CoachMembers() {
  const [data, setData] = useState<CoachMembersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState<MemberRowFilters>(EMPTY_ROW_FILTERS)
  const [sort, setSort] = useState<MemberSort>('flags')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [composing, setComposing] = useState(false)

  useEffect(() => {
    let cancelled = false
    getCoachMembers()
      .then((response) => !cancelled && setData(response))
      .catch(() => !cancelled && setError('Could not load your members.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const members = data?.members ?? []
  const view = useMemo(() => sortMemberRows(filterMemberRows(members, filters), sort), [members, filters, sort])
  const batches = useMemo(() => batchOptions(members), [members])
  const everyoneInView = allInViewSelected(selected, view)

  const setFilter = <K extends keyof MemberRowFilters>(key: K, value: MemberRowFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }))

  const toggleExpanded = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading members…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">Members</h1>
          <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light max-w-2xl">
            Everyone across your programs. Red flags need you now; orange ones are worth a look.
            {data && ` ${data.places.used} of ${data.places.limit} places used.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposing(true)}
          disabled={members.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
        >
          <PenSquare size={16} /> {selected.size > 0 ? `Message ${selected.size} selected` : 'New message'}
        </button>
      </div>

      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilter('search', e.target.value)}
          placeholder="Search by name"
          aria-label="Search members"
          className={`${field} lg:col-span-2`}
        />
        <select
          value={filters.flag}
          onChange={(e) => setFilter('flag', e.target.value as FlagFilter)}
          aria-label="Filter by flags"
          className={field}
        >
          <option value="all">Any flags</option>
          <option value="any">Has a flag</option>
          <option value="red">Red flags</option>
          <option value="orange">Orange flags</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as MemberSort)} aria-label="Sort members" className={field}>
          {(Object.keys(SORT_LABELS) as MemberSort[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
        <select
          value={filters.stage}
          onChange={(e) => setFilter('stage', e.target.value as MemberStage | 'all')}
          aria-label="Filter by stage"
          className={field}
        >
          <option value="all">All stages</option>
          {(Object.keys(STAGE_LABELS) as MemberStage[]).map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABELS[stage]}
            </option>
          ))}
        </select>
        <select
          value={filters.gender}
          onChange={(e) => setFilter('gender', e.target.value as MemberGender | 'all')}
          aria-label="Filter by group"
          className={field}
        >
          <option value="all">Women and men</option>
          {(Object.keys(GENDER_LABELS) as MemberGender[]).map((gender) => (
            <option key={gender} value={gender}>
              {GENDER_LABELS[gender]}
            </option>
          ))}
        </select>
        <select
          value={filters.program}
          onChange={(e) => setFilter('program', e.target.value)}
          aria-label="Filter by program"
          className={field}
        >
          <option value="all">All programs</option>
          {(data?.programs ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={filters.batch}
          onChange={(e) => setFilter('batch', e.target.value)}
          aria-label="Filter by batch"
          className={field}
        >
          <option value="all">All batches</option>
          <option value="none">No batch (rolling)</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 min-h-[44px] font-barlow text-sm text-chalk light:text-chalk-light">
          <input
            type="checkbox"
            checked={everyoneInView}
            disabled={view.length === 0}
            onChange={() => setSelected(everyoneInView ? clearView(selected, view) : selectAllInView(selected, view))}
          />
          Select everyone shown
        </label>
        <span className="font-barlow text-sm text-fog light:text-fog-light">
          Showing {view.length} of {members.length}
          {selected.size > 0 && ` · ${selected.size} selected (up to ${BROADCAST_MAX})`}
        </span>
      </div>

      {view.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">
          {members.length === 0 ? 'No members yet.' : 'No members match these filters.'}
        </p>
      ) : (
        <div className="overflow-x-auto border border-white/10 light:border-black/10">
          <table className="w-full min-w-[860px] border-collapse text-left font-barlow text-sm">
            <thead>
              <tr className="border-b border-white/10 light:border-black/10 text-xs uppercase tracking-widest text-fog light:text-fog-light">
                <th className="px-3 py-2 w-10" scope="col">
                  <span className="sr-only">Select</span>
                </th>
                <th className="px-3 py-2" scope="col">Member</th>
                <th className="px-3 py-2" scope="col">Program</th>
                <th className="px-3 py-2" scope="col">Last 4 weeks</th>
                <th className="px-3 py-2" scope="col">Flags</th>
                <th className="px-3 py-2" scope="col">Last activity</th>
                <th className="px-3 py-2" scope="col">You wrote</th>
              </tr>
            </thead>
            <tbody>
              {view.map((m) => {
                const key = memberKey(m)
                const open = expanded.has(key)
                const hasReasons = m.flags.reasons.length > 0
                return (
                  <Fragment key={key}>
                    <tr className="border-b border-white/10 light:border-black/10 align-top hover:bg-white/5 light:hover:bg-black/5">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(key)}
                          onChange={() => setSelected(toggleKey(selected, key))}
                          aria-label={`Select ${m.participantName}`}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          to={`/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`}
                          className="font-semibold text-chalk light:text-chalk-light no-underline hover:underline"
                        >
                          {m.participantName}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className={`${chip} ${stageTone[m.stage]}`}>{STAGE_LABELS[m.stage]}</span>
                          {m.quiet && (
                            <span className={`${chip} bg-amber-500/20 text-amber-200 light:text-amber-800`}>Quiet</span>
                          )}
                          {m.gender && (
                            <span className="text-xs text-fog light:text-fog-light">{GENDER_LABELS[m.gender]}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-fog light:text-fog-light">
                        <div>{m.programName}</div>
                        <div className="text-xs">
                          {m.batch ? m.batch.name : 'Rolling'}
                          {m.totalWeeks > 0 && ` · week ${m.expectedWeek} of ${m.totalWeeks}`}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <ComplianceCells weeks={m.weeks} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-start gap-1">
                          <FlagBadges flags={m.flags} />
                          {hasReasons && (
                            <button
                              type="button"
                              onClick={() => toggleExpanded(key)}
                              aria-expanded={open}
                              aria-label={`${open ? 'Hide' : 'Show'} why ${m.participantName} is flagged`}
                              className="min-h-[24px] min-w-[24px] text-fog light:text-fog-light"
                            >
                              {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-fog light:text-fog-light">{agoLabel(m.lastActivityAt)}</td>
                      <td className="px-3 py-3 text-fog light:text-fog-light">{agoLabel(m.lastCoachMessageAt)}</td>
                    </tr>
                    {open && hasReasons && (
                      <tr className="border-b border-white/10 light:border-black/10 bg-white/5 light:bg-black/5">
                        <td />
                        <td colSpan={6} className="px-3 py-3">
                          <FlagBadges flags={m.flags} showReasons />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {composing && (
        <NewMessageDialog
          members={members}
          initialSelected={[...selected]}
          onClose={() => setComposing(false)}
          onSent={() => setSelected(new Set())}
        />
      )}
    </div>
  )
}
