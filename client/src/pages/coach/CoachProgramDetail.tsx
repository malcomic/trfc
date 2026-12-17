import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Loader } from 'lucide-react'
import {
  GENDER_LABELS,
  STAGE_LABELS,
  getCoachProgram,
  putProgramNote,
  reportProgramProblem,
  type CoachProgramDetail,
  type CoachRosterParticipant,
  type MemberGender,
  type MemberStage,
} from '../../api/coaches'
import { formatShortDay } from '../../utils/joinError'
import { memberFieldClass, memberPrimaryBtn, memberQuietBtn } from '../../components/coach/member/memberUi'
import {
  CoachCard,
  CoachChip,
  CoachFilterTabs,
  CoachGlanceRow,
  CoachGlanceStat,
  CoachKvList,
  coachCardBorder,
  coachEyebrow,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

type StageFilter = 'all' | MemberStage | 'quiet'
type GenderFilter = 'all' | MemberGender

const STAGE_FILTERS: { id: StageFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'registered', label: STAGE_LABELS.registered },
  { id: 'active', label: STAGE_LABELS.active },
  { id: 'quiet', label: 'Quiet' },
  { id: 'frozen', label: STAGE_LABELS.frozen },
  { id: 'finished', label: STAGE_LABELS.finished },
  { id: 'dropped', label: STAGE_LABELS.dropped },
]

const GENDER_FILTERS: { id: GenderFilter; label: string }[] = [
  { id: 'all', label: 'Women and men' },
  { id: 'woman', label: GENDER_LABELS.woman },
  { id: 'man', label: GENDER_LABELS.man },
]

const inputClass = memberFieldClass
const primaryBtn = memberPrimaryBtn
const quietBtn = memberQuietBtn

function stageRank(p: CoachRosterParticipant): number {
  if (p.stage === 'dropped') return 0
  if (p.quiet) return 1
  if (p.stage === 'active') return 2
  if (p.stage === 'registered') return 3
  if (p.stage === 'frozen') return 4
  return 5
}

function stageChip(p: CoachRosterParticipant) {
  const stage = p.stage ?? 'active'
  const tone =
    stage === 'dropped'
      ? 'pain'
      : stage === 'frozen'
        ? 'phase'
        : stage === 'registered'
          ? 'neutral'
          : stage === 'finished'
            ? 'neutral'
            : 'phase'
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <CoachChip tone={tone === 'pain' ? 'pain' : tone === 'phase' ? 'phase' : 'neutral'}>
        {STAGE_LABELS[stage]}
      </CoachChip>
      {p.quiet && <CoachChip tone="quiet">Quiet</CoachChip>}
    </span>
  )
}

function maxDaysPerWeek(weeks: Array<{ dayCount: number }> | undefined): string {
  if (!weeks?.length) return '—'
  return String(Math.max(...weeks.map((w) => w.dayCount)))
}

export default function CoachProgramDetailPage() {
  const { slug = '' } = useParams()
  const [data, setData] = useState<CoachProgramDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState<StageFilter>('all')
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all')
  const [noteBody, setNoteBody] = useState('')
  const [noteStatus, setNoteStatus] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportNote, setReportNote] = useState('')
  const [reportStatus, setReportStatus] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getCoachProgram(slug)
      .then((row) => {
        if (cancelled) return
        setData(row)
        setNoteBody(row.note?.body ?? '')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.response?.data?.error || 'Could not load this program.')
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [slug])

  const participants = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    let rows = data.participants
    if (stageFilter === 'quiet') rows = rows.filter((p) => p.quiet)
    else if (stageFilter !== 'all') rows = rows.filter((p) => p.stage === stageFilter)
    if (genderFilter !== 'all') rows = rows.filter((p) => p.gender === genderFilter)
    if (q) {
      rows = rows.filter((p) => p.name.toLowerCase().includes(q))
    }
    if (stageFilter === 'all') {
      rows = [...rows].sort((a, b) => stageRank(a) - stageRank(b))
    }
    return rows
  }, [data, query, stageFilter, genderFilter])

  async function saveNote() {
    if (!data) return
    setNoteStatus('Saving…')
    try {
      const saved = await putProgramNote(data.slug, noteBody)
      setNoteBody(saved.body)
      setNoteStatus('Saved')
    } catch {
      setNoteStatus('Could not save')
    }
  }

  async function submitReport() {
    if (!data) return
    setReportStatus('Sending…')
    try {
      await reportProgramProblem(data.slug, reportNote)
      setReportStatus('Sent to admin')
      setReportNote('')
      setTimeout(() => {
        setReportOpen(false)
        setReportStatus('')
      }, 1200)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setReportStatus(msg || 'Could not send')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading program…
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <p className="m-0 text-red-500 font-barlow">{error || 'Program not found.'}</p>
        <Link to="/dashboard/coach/programs" className="font-barlow text-accent light:text-accent-light">
          Back to programs
        </Link>
      </div>
    )
  }

  const { counts, places } = data
  const batch = data.currentBatch
  const next = data.nextBatch

  const stageTabs = STAGE_FILTERS.map((f) => ({
    id: f.id,
    label:
      counts && f.id !== 'all'
        ? `${f.label} ${f.id === 'quiet' ? counts.quiet : counts.byStage[f.id]}`
        : f.label,
  }))

  const batchKv = [
    ...(batch
      ? [
          { label: 'Current batch', value: batch.name },
          ...(batch.openWeek ? [{ label: 'Week open', value: String(batch.openWeek) }] : []),
          ...(batch.nextWeekOpensOn
            ? [{ label: 'Next week opens', value: formatShortDay(batch.nextWeekOpensOn) }]
            : []),
          ...(batch.graduationDate
            ? [{ label: 'Graduation', value: formatShortDay(batch.graduationDate) }]
            : []),
        ]
      : [{ label: 'Current batch', value: 'None running', muted: true as const }]),
    ...(next
      ? [
          { label: 'Next batch', value: next.name },
          { label: 'Starts', value: formatShortDay(next.startDate) },
          ...(next.enrolClosesOn
            ? [{ label: 'Enrolment closes', value: formatShortDay(next.enrolClosesOn) }]
            : []),
        ]
      : []),
  ]

  const coverBlurb =
    data.description ||
    data.objectives?.[0] ||
    `${data.enrolledCount} participant${data.enrolledCount === 1 ? '' : 's'} on this program.`

  return (
    <div className={coachSectionGap}>
      <Link to="/dashboard/coach/programs" className={`${coachEyebrow} no-underline hover:underline inline-flex`}>
        ← Programs
      </Link>

      <section
        className={`${coachCardBorder} bg-gradient-to-br from-cta/25 via-ash to-ink light:from-cta/30 light:via-ash-light light:to-smoke-light p-5 sm:p-6 space-y-3`}
      >
        <p className={coachEyebrow}>TRFC assigned</p>
        <h1 className="m-0 font-bebas text-4xl sm:text-5xl leading-none text-chalk light:text-chalk-light uppercase">
          {data.name}
        </h1>
        <p className={`m-0 ${coachMuted}`}>{coverBlurb}</p>
      </section>

      <CoachGlanceRow>
        <CoachGlanceStat value={data.totalWeeks || '—'} label="Weeks" />
        <CoachGlanceStat value={maxDaysPerWeek(data.weeksPreview)} label="Days / week" />
        <CoachGlanceStat value={data.durationLabel || '—'} label="Levels" />
      </CoachGlanceRow>

      {(data.description || (data.objectives && data.objectives.length > 0)) && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">A stronger start</h2>
          {data.description && <p className={`m-0 ${coachMuted}`}>{data.description}</p>}
          {data.objectives && data.objectives.length > 0 && (
            <ul className={`m-0 pl-5 ${coachMuted}`}>
              {data.objectives.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {data.weeksPreview && data.weeksPreview.length > 0 && (
        <section className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4 sm:p-5 space-y-3`}>
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Your week at a glance</h2>
          <ul className="m-0 p-0 list-none space-y-2">
            {data.weeksPreview.map((w) => (
              <li key={w.week} className="flex gap-3 font-barlow text-sm text-chalk light:text-chalk-light">
                <span className="font-bebas text-xl text-accent light:text-accent-light w-8 shrink-0">
                  {String(w.week).padStart(2, '0')}
                </span>
                <span className="pt-1">
                  {w.title}
                  <span className={` ${coachMuted}`}> · {w.dayCount} days</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-2">
        <a
          href="#program-roster"
          className="flex items-center justify-center min-h-[44px] px-3.5 font-barlow font-semibold text-sm no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5"
        >
          View roster
        </a>
        <p className={`m-0 text-center text-xs ${coachMuted}`}>
          {places
            ? `Places ${places.used}/${places.limit}${
                places.inThisProgram !== places.used ? ` (${places.inThisProgram} here)` : ''
              }`
            : 'Assigned program · coaching tools below'}
        </p>
      </div>

      <CoachCard title="Batches">
        <CoachKvList items={batchKv} />
      </CoachCard>

      <CoachCard title="Groups & schedule">
        <div className="flex flex-wrap gap-3 font-barlow text-sm">
          {(data.groups ?? []).map((g) => (
            <Link
              key={g.id}
              to={`/dashboard/coach/groups?group=${g.id}`}
              className="text-accent light:text-accent-light no-underline"
            >
              {g.gender === 'woman' ? 'Women' : 'Men'} group chat
            </Link>
          ))}
          <Link
            to={`/dashboard/coach/schedule?program=${encodeURIComponent(data.slug)}`}
            className="text-accent light:text-accent-light no-underline"
          >
            Sunday check-in
            {data.sunday?.nextOccurrence
              ? ` · ${formatShortDay(data.sunday.nextOccurrence.callDate)}`
              : data.sunday?.zoomLinkSet
                ? ''
                : ' · set Zoom link'}
          </Link>
        </div>
        {(data.groups ?? []).length === 0 && (
          <p className={`m-0 mt-2 text-sm ${coachMuted}`}>No groups linked yet.</p>
        )}
      </CoachCard>

      <CoachCard title="Private notes">
        <p className={`m-0 mb-3 text-sm ${coachMuted}`}>
          Only you see these. Not shared with members or other coaches.
        </p>
        <textarea
          value={noteBody}
          onChange={(e) => setNoteBody(e.target.value)}
          rows={4}
          className={inputClass}
          placeholder="Notes about this program…"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void saveNote()} className={primaryBtn}>
            Save notes
          </button>
          <button type="button" onClick={() => setReportOpen(true)} className={quietBtn}>
            Report a problem
          </button>
          {noteStatus && <span className={`text-sm ${coachMuted}`}>{noteStatus}</span>}
        </div>
        {reportOpen && (
          <div className="mt-4 pt-4 border-t border-white/10 light:border-black/10 space-y-3">
            <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Report a problem</h3>
            <p className={`m-0 text-sm ${coachMuted}`}>
              Sends a notice to admin. Your note is stored for follow-up.
            </p>
            <textarea
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              rows={3}
              className={inputClass}
              placeholder="What is wrong?"
            />
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => void submitReport()} className={primaryBtn}>
                Send to admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setReportOpen(false)
                  setReportStatus('')
                }}
                className="min-h-[44px] px-4 font-barlow text-sm text-fog light:text-fog-light"
              >
                Cancel
              </button>
              {reportStatus && <span className={`text-sm ${coachMuted}`}>{reportStatus}</span>}
            </div>
          </div>
        )}
      </CoachCard>

      <CoachCard
        title="Members"
        className=""
        titleRight={
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name"
            className={`${inputClass} max-w-xs`}
            aria-label="Search members"
          />
        }
      >
        <div id="program-roster" className="space-y-3 mb-4 scroll-mt-24">
          <CoachFilterTabs
            tabs={stageTabs}
            value={stageFilter}
            onChange={(id) => setStageFilter(id as StageFilter)}
            aria-label="Stage filter"
          />
          <CoachFilterTabs
            tabs={GENDER_FILTERS}
            value={genderFilter}
            onChange={(id) => setGenderFilter(id as GenderFilter)}
            aria-label="Gender filter"
          />
        </div>

        {participants.length === 0 ? (
          <p className={`m-0 ${coachMuted}`}>No participants match.</p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-sm font-barlow">
              <thead className="text-left text-fog light:text-fog-light">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Stage</th>
                  <th className="px-3 py-2 font-semibold">Group</th>
                  <th className="px-3 py-2 font-semibold">Batch</th>
                  <th className="px-3 py-2 font-semibold">Enrolled</th>
                  <th className="px-3 py-2 font-semibold">Week</th>
                  <th className="px-3 py-2 font-semibold">Sessions</th>
                  <th className="px-3 py-2 font-semibold">Check-ins</th>
                  <th className="px-3 py-2 font-semibold">To review</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => (
                  <tr key={p.id} className="border-t border-white/10 light:border-black/10">
                    <td className="px-3 py-3">
                      <Link
                        to={`/dashboard/coach/programs/${data.slug}/participants/${p.id}`}
                        className="text-chalk light:text-chalk-light font-semibold no-underline hover:text-accent light:hover:text-accent-light"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      {stageChip(p)}
                      {p.frozenUntil && (
                        <span className="block text-xs text-fog light:text-fog-light mt-1">
                          until {formatShortDay(p.frozenUntil)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">
                      {p.gender ? GENDER_LABELS[p.gender] : '—'}
                    </td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">{p.batch?.name ?? 'Rolling'}</td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">
                      {new Date(p.enrolledAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">
                      {p.graduated ? 'Completed' : `${p.currentWeek} / ${p.totalWeeks}`}
                    </td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">{p.sessionsDone}</td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">{p.checkinsDone}</td>
                    <td className="px-3 py-3 text-fog light:text-fog-light">
                      {p.unreviewedCount > 0 ? (
                        <span className="text-accent light:text-accent-light font-semibold">
                          {p.unreviewedCount}
                        </span>
                      ) : (
                        '0'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CoachCard>
    </div>
  )
}
