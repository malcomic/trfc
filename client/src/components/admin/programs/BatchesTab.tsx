import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader, Plus } from 'lucide-react'
import AdminConfirmDialog from '../../AdminConfirmDialog'
import type { ProgramEditorApi } from '../../../hooks/useProgramEditor'
import { errorMessage } from '../../../hooks/useProgramEditor'
import {
  cancelProgramBatch,
  createProgramBatch,
  listProgramBatches,
  updateProgramBatch,
  type AdminBatch,
  type BatchPhase,
} from '../../../api/admin/programs'
import { ErrorBox, TextField, cardClass, dangerButton, hintClass, inputClass, primaryButton, secondaryButton } from './fields'

const PHASE_LABEL: Record<BatchPhase, string> = {
  upcoming: 'Upcoming',
  running: 'Running',
  final_week: 'Final week',
  finished: 'Finished',
  cancelled: 'Cancelled',
}

const formatDay = (day: string | null) =>
  day ? new Date(`${day}T00:00:00+03:00`).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

interface Draft {
  id: string | null
  name: string
  startDate: string
  enrolClosesOn: string
  graduationDate: string
  placesLimit: number
}

const blankDraft: Draft = {
  id: null,
  name: '',
  startDate: '',
  enrolClosesOn: '',
  graduationDate: '',
  placesLimit: 100,
}

function DateField({
  label,
  value,
  onChange,
  disabled,
  hint,
  id,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  hint?: string
  id: string
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} disabled:opacity-60`}
      />
      {hint && <p className={hintClass}>{hint}</p>}
    </div>
  )
}

export default function BatchesTab({ api }: { api: ProgramEditorApi }) {
  const programId = api.editor!.program.id
  const [batches, setBatches] = useState<AdminBatch[] | null>(null)
  const [totalWeeks, setTotalWeeks] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [cancelling, setCancelling] = useState<AdminBatch | null>(null)

  const load = useCallback(async () => {
    try {
      const result = await listProgramBatches(programId)
      setBatches(result.batches)
      setTotalWeeks(result.totalWeeks)
      setError('')
    } catch (err) {
      setError(errorMessage(err, 'Could not load the batches'))
    }
  }, [programId])

  useEffect(() => {
    void load()
  }, [load])

  const editing = draft?.id ? batches?.find((b) => b.id === draft.id) : undefined
  const datesLocked = (editing?.enrolledCount ?? 0) > 0

  const save = async () => {
    if (!draft) return
    setBusy(true)
    setError('')
    try {
      if (draft.id) {
        await updateProgramBatch(programId, draft.id, {
          name: draft.name,
          enrolClosesOn: draft.enrolClosesOn,
          placesLimit: draft.placesLimit,
          ...(datesLocked ? {} : { startDate: draft.startDate, graduationDate: draft.graduationDate || null }),
        })
      } else {
        await createProgramBatch(programId, {
          name: draft.name,
          startDate: draft.startDate,
          enrolClosesOn: draft.enrolClosesOn,
          graduationDate: draft.graduationDate || null,
          placesLimit: draft.placesLimit,
        })
      }
      setDraft(null)
      await load()
    } catch (err) {
      setError(errorMessage(err, 'Could not save the batch'))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    if (!cancelling) return
    const target = cancelling
    setCancelling(null)
    setBusy(true)
    setError('')
    try {
      await cancelProgramBatch(programId, target.id)
      await load()
    } catch (err) {
      setError(errorMessage(err, 'Could not cancel the batch'))
    } finally {
      setBusy(false)
    }
  }

  if (!batches && !error) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader className="w-6 h-6 text-gray-400 animate-spin" />
      </div>
    )
  }

  const active = (batches ?? []).filter((b) => b.status !== 'cancelled')
  const cancelled = (batches ?? []).filter((b) => b.status === 'cancelled')

  return (
    <div className="space-y-6 max-w-3xl">
      <div className={`${cardClass} space-y-3`}>
        <h2 className="text-lg font-bold">Batches</h2>
        <p className={hintClass}>
          A batch is a group that starts together. Week {totalWeeks > 0 ? `1 to ${totalWeeks}` : 'dates'} open on the dates
          below, and a member also needs to finish the week before. With no batches, members join any time and move at their own
          pace. Once you add one, new members join the batch whose enrolment is open. These changes apply straight away and are not
          part of the draft.
        </p>
        {totalWeeks === 0 && <ErrorBox>Publish the program first. Batch dates are based on the published weeks.</ErrorBox>}
        {error && <ErrorBox>{error}</ErrorBox>}
        {!draft && (
          <div>
            <button
              type="button"
              disabled={busy || totalWeeks === 0}
              onClick={() => setDraft({ ...blankDraft })}
              className={primaryButton}
            >
              <Plus size={16} /> New batch
            </button>
          </div>
        )}
      </div>

      {draft && (
        <div className={`${cardClass} space-y-4`}>
          <h3 className="font-bold">{draft.id ? 'Edit batch' : 'New batch'}</h3>
          <TextField label="Name" value={draft.name} maxLength={80} onChange={(name) => setDraft({ ...draft, name })} />
          <div className="grid gap-4 sm:grid-cols-3">
            <DateField
              id="batch-start"
              label="Starts"
              value={draft.startDate}
              disabled={datesLocked}
              onChange={(startDate) => setDraft({ ...draft, startDate })}
              hint={datesLocked ? 'Locked, members have joined.' : 'Week 1 opens this day. The weeks after open 7 days apart.'}
            />
            <DateField
              id="batch-closes"
              label="Enrolment closes"
              value={draft.enrolClosesOn}
              onChange={(enrolClosesOn) => setDraft({ ...draft, enrolClosesOn })}
              hint="On or before the start date."
            />
            <DateField
              id="batch-grad"
              label="Graduation"
              value={draft.graduationDate}
              disabled={datesLocked}
              onChange={(graduationDate) => setDraft({ ...draft, graduationDate })}
              hint="Leave empty to use the default after the last week."
            />
          </div>
          <TextField
            label="Places limit"
            value={String(draft.placesLimit)}
            onChange={(value) => {
              const n = Number(value.replace(/\D/g, ''))
              setDraft({ ...draft, placesLimit: Number.isFinite(n) && n > 0 ? n : draft.placesLimit })
            }}
            hint="Max paid joiners for this batch (shown on the finder Offer bar)."
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !draft.name.trim() || !draft.startDate || !draft.enrolClosesOn || draft.placesLimit < 1}
              onClick={() => void save()}
              className={primaryButton}
            >
              {busy ? 'Saving…' : draft.id ? 'Save batch' : 'Create batch'}
            </button>
            <button type="button" disabled={busy} onClick={() => setDraft(null)} className={secondaryButton}>
              Close
            </button>
          </div>
        </div>
      )}

      <div className={`${cardClass} space-y-3`}>
        {active.length === 0 ? (
          <p className={hintClass}>No batches yet. This program is rolling, so people can join any day.</p>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {active.map((b) => (
              <li key={b.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-semibold">
                    {b.name}{' '}
                    <span className="ml-1 text-xs font-semibold rounded-full bg-gray-100 dark:bg-gray-700 px-2 py-0.5">
                      {PHASE_LABEL[b.phase]}
                    </span>
                  </p>
                  <p className={hintClass}>
                    Starts {formatDay(b.startDate)} · enrolment closes {formatDay(b.enrolClosesOn)} · graduation{' '}
                    {formatDay(b.graduationDate)} · {b.placesLimit} places
                  </p>
                  <p className={hintClass}>
                    <Link
                      to={`/admin/programs/${programId}/members?batch=${encodeURIComponent(b.id)}`}
                      className="font-semibold text-primary dark:text-primary-dark hover:underline"
                    >
                      {b.enrolledCount} member{b.enrolledCount === 1 ? '' : 's'}
                    </Link>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  className={secondaryButton}
                  onClick={() =>
                    setDraft({
                      id: b.id,
                      name: b.name,
                      startDate: b.startDate,
                      enrolClosesOn: b.enrolClosesOn,
                      graduationDate: b.graduationDate ?? '',
                      placesLimit: b.placesLimit ?? 100,
                    })
                  }
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy || b.enrolledCount > 0}
                  title={b.enrolledCount > 0 ? 'Members are in this batch' : undefined}
                  className={dangerButton}
                  onClick={() => setCancelling(b)}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
        {cancelled.length > 0 && (
          <p className={hintClass}>
            Cancelled: {cancelled.map((b) => `${b.name} (${formatDay(b.startDate)})`).join(', ')}
          </p>
        )}
      </div>

      <AdminConfirmDialog
        open={cancelling !== null}
        title={`Cancel ${cancelling?.name ?? 'this batch'}?`}
        message="No one has joined it. It stops showing to new members."
        confirmLabel="Cancel batch"
        cancelLabel="Keep it"
        variant="danger"
        onConfirm={() => void cancel()}
        onCancel={() => setCancelling(null)}
      />
    </div>
  )
}
