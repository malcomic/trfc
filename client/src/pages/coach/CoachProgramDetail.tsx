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

type StageFilter = 'all' | MemberStage | 'quiet'
type GenderFilter = 'all' | MemberGender

const STAGE_FILTERS: { value: StageFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'registered', label: STAGE_LABELS.registered },
  { value: 'active', label: STAGE_LABELS.active },
  { value: 'quiet', label: 'Quiet' },
  { value: 'frozen', label: STAGE_LABELS.frozen },
  { value: 'finished', label: STAGE_LABELS.finished },
  { value: 'dropped', label: STAGE_LABELS.dropped },
]

const GENDER_FILTERS: { value: GenderFilter; label: string }[] = [
  { value: 'all', label: 'Women and men' },
  { value: 'woman', label: GENDER_LABELS.woman },
  { value: 'man', label: GENDER_LABELS.man },
]

/** Members who need a look come first. */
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
      ? 'bg-red-500/20 text-red-300 light:text-red-700'
      : stage === 'frozen'
        ? 'bg-sky-500/20 text-sky-200 light:text-sky-800'
        : stage === 'registered'
          ? 'bg-violet-500/20 text-violet-200 light:text-violet-800'
          : stage === 'finished'
            ? 'bg-white/10 light:bg-black/10 text-fog light:text-fog-light'
            : 'bg-emerald-500/20 text-emerald-200 light:text-emerald-800'
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`inline-block px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase ${tone}`}>
        {STAGE_LABELS[stage]}
      </span>
      {p.quiet && (
        <span className="inline-block px-2 py-0.5 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase bg-amber-500/20 text-amber-200 light:text-amber-800">
          Quiet
        </span>
      )}
    </span>
  )
}

const chipButton = (selected: boolean) =>
  `px-3 min-h-[36px] text-xs font-barlow-condensed font-bold tracking-widest uppercase border ${
    selected
      ? 'border-accent text-accent light:border-accent-light light:text-accent-light'
      : 'border-white/15 light:border-black/15 text-fog light:text-fog-light'
  }`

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

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/dashboard/coach/programs"
          className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-fog light:text-fog-light no-underline"
        >
          ← My programs
        </Link>
        <h1 className="m-0 mt-3 font-bebas text-4xl text-chalk light:text-chalk-light">{data.name}</h1>
        {data.description && (
          <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light max-w-2xl">{data.description}</p>
        )}
        <p className="m-0 mt-2 font-barlow text-sm text-fog light:text-fog-light">
          {data.totalWeeks} weeks · {data.enrolledCount} participant{data.enrolledCount === 1 ? '' : 's'}
          {data.durationLabel ? ` · ${data.durationLabel}` : ''}
        </p>
        {places && (
          <p className="m-0 mt-1 font-barlow text-sm text-fog light:text-fog-light">
            Places used:{' '}
            <strong className="text-chalk light:text-chalk-light">
              {places.used} out of {places.limit}
            </strong>
            {places.inThisProgram !== places.used ? ` (${places.inThisProgram} in this program)` : ''}
            {counts
              ? ` · ${counts.byGender.woman} women · ${counts.byGender.man} men${
                  counts.byGender.unknown ? ` · ${counts.byGender.unknown} not set` : ''
                }`
              : ''}
          </p>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Batches</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          {batch ? (
            <>
              Current: <strong className="text-chalk light:text-chalk-light">{batch.name}</strong>
              {batch.openWeek ? ` · week ${batch.openWeek} open` : ''}
              {batch.nextWeekOpensOn ? ` · next week opens ${formatShortDay(batch.nextWeekOpensOn)}` : ''}
              {batch.graduationDate ? ` · graduation ${formatShortDay(batch.graduationDate)}` : ''}
            </>
          ) : (
            'No current batch running.'
          )}
        </p>
        {next && (
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
            Next: <strong className="text-chalk light:text-chalk-light">{next.name}</strong> starts{' '}
            {formatShortDay(next.startDate)}
            {next.enrolClosesOn ? ` · enrolment closes ${formatShortDay(next.enrolClosesOn)}` : ''}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Groups &amp; schedule</h2>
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
      </section>

      {data.weeksPreview && data.weeksPreview.length > 0 && (
        <section className="space-y-2">
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Week content</h2>
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
            What members see, read only.
          </p>
          <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
            {data.weeksPreview.map((w) => (
              <li key={w.week} className="px-4 py-3 font-barlow text-sm text-chalk light:text-chalk-light">
                Week {w.week}: {w.title}
                <span className="text-fog light:text-fog-light"> · {w.dayCount} days</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Private notes</h2>
        <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
          Only you see these. Not shared with members or other coaches.
        </p>
        <textarea
          value={noteBody}
          onChange={(e) => setNoteBody(e.target.value)}
          rows={4}
          className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
          placeholder="Notes about this program…"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void saveNote()}
            className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
          >
            Save notes
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase border border-white/20 light:border-black/20 text-chalk light:text-chalk-light"
          >
            Report a problem
          </button>
          {noteStatus && <span className="font-barlow text-sm text-fog light:text-fog-light">{noteStatus}</span>}
        </div>
      </section>

      {reportOpen && (
        <section className="space-y-3 border border-white/10 light:border-black/10 p-4">
          <h3 className="m-0 font-bebas text-xl text-chalk light:text-chalk-light">Report a problem</h3>
          <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">
            Sends a notice to admin. Your note is stored for follow-up.
          </p>
          <textarea
            value={reportNote}
            onChange={(e) => setReportNote(e.target.value)}
            rows={3}
            className="w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
            placeholder="What is wrong?"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void submitReport()}
              className="min-h-[44px] px-4 font-barlow-condensed font-bold text-xs tracking-widest uppercase bg-accent text-ink light:bg-accent-light"
            >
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
            {reportStatus && <span className="font-barlow text-sm text-fog light:text-fog-light">{reportStatus}</span>}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Participants</h2>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name"
              className="px-3 py-2 min-h-[44px] bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {STAGE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={stageFilter === f.value}
                onClick={() => setStageFilter(f.value)}
                className={chipButton(stageFilter === f.value)}
              >
                {f.label}
                {counts && f.value !== 'all' ? ` ${f.value === 'quiet' ? counts.quiet : counts.byStage[f.value]}` : ''}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {GENDER_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={genderFilter === f.value}
                onClick={() => setGenderFilter(f.value)}
                className={chipButton(genderFilter === f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {participants.length === 0 ? (
          <p className="m-0 font-barlow text-fog light:text-fog-light">No participants match.</p>
        ) : (
          <div className="overflow-x-auto border border-white/10 light:border-black/10">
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
                    <td className="px-3 py-3 text-fog light:text-fog-light">{p.gender ? GENDER_LABELS[p.gender] : '—'}</td>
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
                        <span className="text-accent light:text-accent-light font-semibold">{p.unreviewedCount}</span>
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
      </section>
    </div>
  )
}
