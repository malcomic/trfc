import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, Loader, PenSquare, Search } from 'lucide-react'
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
  attentionCounts,
  filterByAttention,
  memberAttentionKind,
  memberStatusLabel,
  type MemberAttentionFilter,
} from '../../components/coach/member/memberStatus'
import {
  BROADCAST_MAX,
  allInViewSelected,
  clearView,
  memberKey,
  selectAllInView,
  toggleKey,
} from '../../components/coach/memberSelection'
import {
  CoachCard,
  CoachChip,
  CoachFilterTabs,
  CoachIntroHeader,
  CoachMemberCard,
  coachCardBorder,
  coachMuted,
  coachSectionGap,
  type CoachChipTone,
} from '../../components/coach/ui'

const field =
  'px-3 min-h-[44px] bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50 w-full'

const stageChipTone: Record<MemberStage, CoachChipTone> = {
  registered: 'neutral',
  active: 'phase',
  frozen: 'phase',
  finished: 'neutral',
  dropped: 'pain',
}

export default function CoachMembers() {
  const [data, setData] = useState<CoachMembersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState<MemberRowFilters>(EMPTY_ROW_FILTERS)
  const [sort, setSort] = useState<MemberSort>('flags')
  const [attention, setAttention] = useState<MemberAttentionFilter>('all')
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false)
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
  const filtered = useMemo(() => filterMemberRows(members, filters), [members, filters])
  const counts = useMemo(() => attentionCounts(filtered), [filtered])
  const view = useMemo(
    () => sortMemberRows(filterByAttention(filtered, attention), sort),
    [filtered, attention, sort]
  )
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

  const attentionTabs = [
    { id: 'all', label: `All · ${counts.all}` },
    { id: 'needs', label: `Needs attention · ${counts.needs}` },
    { id: 'on_track', label: 'On track' },
  ]

  return (
    <div className={coachSectionGap}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <CoachIntroHeader
          eyebrow="Your people. Your purpose."
          title="Coaching starts here."
          subline={
            data
              ? `${data.places.used} members. Every journey matters.`
              : 'Every journey matters.'
          }
        />
        <button
          type="button"
          onClick={() => setComposing(true)}
          disabled={members.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50 shrink-0"
        >
          <PenSquare size={16} /> {selected.size > 0 ? `Message ${selected.size} selected` : 'New message'}
        </button>
      </div>

      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      <div className={`relative ${coachCardBorder} bg-ash/40 light:bg-ash-light/60`}>
        <Search
          size={18}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fog light:text-fog-light pointer-events-none"
          aria-hidden
        />
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilter('search', e.target.value)}
          placeholder="Search by member name"
          aria-label="Search members"
          className={`${field} border-0 bg-transparent pl-11`}
        />
      </div>

      <CoachFilterTabs
        tabs={attentionTabs}
        value={attention}
        onChange={(id) => setAttention(id as MemberAttentionFilter)}
        aria-label="Attention filter"
      />

      <div>
        <button
          type="button"
          onClick={() => setMoreFiltersOpen((o) => !o)}
          className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light min-h-[44px]"
          aria-expanded={moreFiltersOpen}
        >
          {moreFiltersOpen ? 'Hide more filters' : 'More filters'}
        </button>
        {moreFiltersOpen && (
          <CoachCard title="Filters" className="mt-2">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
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
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as MemberSort)}
                aria-label="Sort members"
                className={field}
              >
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
          </CoachCard>
        )}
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
        <span className={`text-sm ${coachMuted}`}>
          Showing {view.length} of {members.length}
          {selected.size > 0 && ` · ${selected.size} selected (up to ${BROADCAST_MAX})`}
        </span>
      </div>

      {view.length === 0 ? (
        <p className={`m-0 ${coachMuted}`}>
          {members.length === 0 ? 'No members yet.' : 'No members match these filters.'}
        </p>
      ) : (
        <div className="space-y-3">
          {view.map((m) => {
            const key = memberKey(m)
            const kind = memberAttentionKind(m)
            const weekLine =
              m.totalWeeks > 0 ? `Week ${m.currentWeek || m.expectedWeek}` : STAGE_LABELS[m.stage]
            return (
              <CoachMemberCard
                key={key}
                to={`/dashboard/coach/programs/${m.programSlug}/participants/${m.participantId}`}
                name={m.participantName}
                detail={`${m.programName} · ${weekLine}`}
                status={memberStatusLabel(kind)}
                selected={selected.has(key)}
                onToggleSelect={() => setSelected(toggleKey(selected, key))}
                selectAriaLabel={`Select ${m.participantName}`}
              />
            )
          })}
        </div>
      )}

      <CoachCard title="Roster detail" className="hidden lg:block">
        {view.length === 0 ? (
          <p className={`m-0 ${coachMuted}`}>No rows to show.</p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full min-w-[860px] border-collapse text-left font-barlow text-sm">
              <thead>
                <tr className="border-b border-white/10 light:border-black/10 text-xs uppercase tracking-widest text-fog light:text-fog-light">
                  <th className="px-3 py-2 w-10" scope="col">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="px-3 py-2" scope="col">
                    Member
                  </th>
                  <th className="px-3 py-2" scope="col">
                    Program
                  </th>
                  <th className="px-3 py-2" scope="col">
                    Last 4 weeks
                  </th>
                  <th className="px-3 py-2" scope="col">
                    Flags
                  </th>
                  <th className="px-3 py-2" scope="col">
                    Last activity
                  </th>
                  <th className="px-3 py-2" scope="col">
                    You wrote
                  </th>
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
                            <CoachChip tone={stageChipTone[m.stage]}>{STAGE_LABELS[m.stage]}</CoachChip>
                            {m.quiet && <CoachChip tone="quiet">Quiet</CoachChip>}
                            {m.gender && (
                              <span className="text-xs text-fog light:text-fog-light">
                                {GENDER_LABELS[m.gender]}
                              </span>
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
                        <td className="px-3 py-3 text-fog light:text-fog-light">
                          {agoLabel(m.lastCoachMessageAt)}
                        </td>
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
      </CoachCard>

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
