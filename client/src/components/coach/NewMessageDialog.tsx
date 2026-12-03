import { useEffect, useMemo, useState } from 'react'
import { Loader, X } from 'lucide-react'
import {
  GENDER_LABELS,
  STAGE_LABELS,
  getCoachMembers,
  getSavedReplies,
  sendCoachBroadcast,
  type BroadcastResult,
  type CoachMemberRow,
  type MemberGender,
  type MemberStage,
  type SavedReply,
} from '../../api/coaches'
import SavedReplyPicker from './SavedReplyPicker'
import {
  BROADCAST_MAX,
  EMPTY_PICK_FILTERS,
  allInViewSelected,
  clearView,
  filterMembers,
  memberKey,
  selectAllInView,
  toRecipients,
  toggleKey,
  type MemberPickFilters,
} from './memberSelection'

const field =
  'px-3 min-h-[44px] bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'
const primaryButton =
  'px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50'
const quietButton =
  'px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light disabled:opacity-50'

type Step = 'write' | 'confirm' | 'done'

interface Props {
  /** Members already loaded by the page. When missing, the dialog loads them. */
  members?: CoachMemberRow[]
  /** Keys (programId:participantId) to start with. */
  initialSelected?: string[]
  onClose: () => void
  onSent?: (result: BroadcastResult) => void
}

/** Write one message and send it to several members. Each person gets their own 1:1 thread. */
export default function NewMessageDialog({ members: given, initialSelected = [], onClose, onSent }: Props) {
  const [members, setMembers] = useState<CoachMemberRow[]>(given ?? [])
  const [loading, setLoading] = useState(!given)
  const [replies, setReplies] = useState<SavedReply[]>([])
  const [filters, setFilters] = useState<MemberPickFilters>(EMPTY_PICK_FILTERS)
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelected))
  const [body, setBody] = useState('')
  const [step, setStep] = useState<Step>('write')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<BroadcastResult | null>(null)

  useEffect(() => {
    if (given) return
    let cancelled = false
    getCoachMembers()
      .then((data) => !cancelled && setMembers(data.members))
      .catch(() => !cancelled && setError('Could not load your members.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [given])

  useEffect(() => {
    let cancelled = false
    getSavedReplies()
      .then((rows) => !cancelled && setReplies(rows))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const programs = useMemo(() => {
    const seen = new Map<string, string>()
    for (const m of members) seen.set(m.programId, m.programName)
    return [...seen.entries()]
  }, [members])

  const view = useMemo(() => filterMembers(members, filters), [members, filters])
  const nameByKey = useMemo(() => new Map(members.map((m) => [memberKey(m), m.participantName])), [members])
  const everyoneInView = allInViewSelected(selected, view)

  const setFilter = <K extends keyof MemberPickFilters>(key: K, value: MemberPickFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }))

  const review = () => {
    if (selected.size === 0) return setError('Choose at least one member.')
    if (!body.trim()) return setError('Write a message before sending.')
    setError('')
    setStep('confirm')
  }

  const send = async () => {
    try {
      setBusy(true)
      setError('')
      const outcome = await sendCoachBroadcast(toRecipients(selected, members), body)
      setResult(outcome)
      setStep('done')
      onSent?.(outcome)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not send the message')
      setStep('write')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-message-title"
        className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-ink light:bg-ink-light border border-white/10 light:border-black/10"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 light:border-black/10">
          <h2 id="new-message-title" className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">
            New message
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-fog light:text-fog-light"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {step === 'done' && result ? (
            <div className="space-y-3" role="status">
              <p className="m-0 font-barlow text-chalk light:text-chalk-light">
                Sent to {result.sent} member{result.sent === 1 ? '' : 's'}.
                {result.failed.length > 0 && ` ${result.failed.length} could not be sent.`}
              </p>
              {result.failed.length > 0 && (
                <ul className="m-0 pl-5 font-barlow text-sm text-red-400 light:text-red-700">
                  {result.failed.map((f) => (
                    <li key={`${f.programId}:${f.userId}`}>
                      {nameByKey.get(`${f.programId}:${f.userId}`) ?? 'A member'}: {f.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : step === 'confirm' ? (
            <div className="space-y-3">
              <p className="m-0 font-barlow text-chalk light:text-chalk-light">
                This sends your message to {selected.size} member{selected.size === 1 ? '' : 's'}, each in their own
                private chat. They will not see who else got it.
              </p>
              <p className="m-0 p-3 font-barlow text-sm text-fog light:text-fog-light whitespace-pre-wrap border border-white/10 light:border-black/10">
                {body}
              </p>
            </div>
          ) : loading ? (
            <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
              <Loader className="animate-spin" size={18} /> Loading members…
            </div>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-4">
                <input
                  type="search"
                  value={filters.search}
                  onChange={(e) => setFilter('search', e.target.value)}
                  placeholder="Search by name"
                  aria-label="Search members"
                  className={`${field} sm:col-span-2`}
                />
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
                {programs.length > 1 && (
                  <select
                    value={filters.program}
                    onChange={(e) => setFilter('program', e.target.value)}
                    aria-label="Filter by program"
                    className={`${field} sm:col-span-4`}
                  >
                    <option value="all">All programs</option>
                    {programs.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 min-h-[44px] font-barlow text-sm text-chalk light:text-chalk-light">
                  <input
                    type="checkbox"
                    checked={everyoneInView}
                    onChange={() => setSelected(everyoneInView ? clearView(selected, view) : selectAllInView(selected, view))}
                    disabled={view.length === 0}
                  />
                  Select everyone shown ({view.length})
                </label>
                <span className="font-barlow text-sm text-fog light:text-fog-light">
                  {selected.size} chosen · up to {BROADCAST_MAX}
                </span>
              </div>

              {view.length === 0 ? (
                <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No members match.</p>
              ) : (
                <ul className="m-0 p-0 list-none max-h-56 overflow-y-auto divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
                  {view.map((m) => {
                    const key = memberKey(m)
                    return (
                      <li key={key}>
                        <label className="flex items-center gap-3 px-3 min-h-[44px] cursor-pointer hover:bg-white/5 light:hover:bg-black/5">
                          <input type="checkbox" checked={selected.has(key)} onChange={() => setSelected(toggleKey(selected, key))} />
                          <span className="font-barlow text-sm text-chalk light:text-chalk-light">{m.participantName}</span>
                          <span className="ml-auto font-barlow text-xs text-fog light:text-fog-light truncate">
                            {m.programName} · {STAGE_LABELS[m.stage]}
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}
              {selected.size >= BROADCAST_MAX && (
                <p className="m-0 font-barlow text-xs text-fog light:text-fog-light">You have reached the limit of {BROADCAST_MAX}.</p>
              )}

              <div className="space-y-2">
                <SavedReplyPicker replies={replies} onPick={setBody} />
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                  aria-label="Message"
                  placeholder="Write your message. Use {first_name} to put each person's name in."
                  className={`${field} w-full py-2`}
                />
              </div>
            </>
          )}
          {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
        </div>

        <div className="flex flex-wrap justify-end gap-2 px-4 py-3 border-t border-white/10 light:border-black/10">
          {step === 'done' ? (
            <button type="button" onClick={onClose} className={primaryButton}>
              Done
            </button>
          ) : step === 'confirm' ? (
            <>
              <button type="button" onClick={() => setStep('write')} disabled={busy} className={quietButton}>
                Back
              </button>
              <button type="button" onClick={send} disabled={busy} className={primaryButton}>
                {busy ? 'Sending…' : `Send to ${selected.size}`}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onClose} className={quietButton}>
                Cancel
              </button>
              <button type="button" onClick={review} disabled={loading} className={primaryButton}>
                Review and send
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
