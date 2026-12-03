import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  deleteBodyProgressEntry,
  deleteBodyProgressPhoto,
  getBodyProgress,
  getBodyProgressPhotoUrl,
  grantProgressConsent,
  saveBodyProgress,
  withdrawProgressConsent,
} from '../../../api/programs'
import {
  ANGLE_LABELS,
  CHECKPOINT_LABELS,
  PHOTO_ANGLES,
  formatKg,
  validateProgressForm,
  weightSeries,
  type EntryCheckpoint,
  type MemberProgressState,
  type PhotoAngle,
  type ProgressEntry,
} from '../../../api/memberProgress'
import { useMemberDashboard } from '../../../context/MemberDashboardContext'
import { dashboardProgramPath, programPath } from '../../../content/programs'
import { useMemberProgram } from '../../../hooks/useMemberProgram'
import { PROGRAM_COPY, splitHeading } from '../../../content/programPages'
import MemberPageHeader from '../../../components/member/MemberPageHeader'
import WeightChart from '../../../components/progress/WeightChart'
import { BackLink, LoadError, NotEnrolledCard, PageSpinner } from '../../../components/member/program/ProgramBits'
import { dashCard, dashHeading, dashLink, dashMuted } from '../../../components/member/dashboard/ui'
import { ctaButton } from '../../../utils/themeClasses'

const fieldClass =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-mist/40 light:border-mist-light/40 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'

function ConsentCard({ busy, error, onAgree }: { busy: boolean; error: string; onAgree: () => void }) {
  return (
    <section className={`${dashCard} max-w-xl`}>
      <h2 className={dashHeading}>Before you add your first one</h2>
      <ul className="mt-3 m-0 pl-5 space-y-2 font-barlow text-chalk light:text-chalk-light">
        <li>We keep your weight and any photos you add so you can see your own change over the program.</li>
        <li>Only you and your coach can see them. Photos are stored privately, and your coach opens them through links that expire within minutes.</li>
        <li>Adding them is your choice. You can skip any of them.</li>
        <li>You can delete one photo, one entry, or stop sharing at any time. Stopping deletes every photo straight away.</li>
      </ul>
      <p className={`${dashMuted} mt-3`}>
        Read the{' '}
        <Link to="/privacy" className={dashLink}>
          privacy policy
        </Link>
        . You can change this any time in{' '}
        <Link to="/dashboard/privacy" className={dashLink}>
          your privacy settings
        </Link>
        .
      </p>
      {error && <p className="m-0 mt-3 text-red-500 text-sm font-barlow">{error}</p>}
      <button type="button" onClick={onAgree} disabled={busy} className={`${ctaButton} mt-5 disabled:opacity-50`}>
        {busy ? 'Saving…' : 'I agree, continue'}
      </button>
    </section>
  )
}

function EntryForm({
  program,
  state,
  onSaved,
}: {
  program: string
  state: MemberProgressState
  onSaved: () => Promise<unknown>
}) {
  const dueChoices: EntryCheckpoint[] = [...state.checkpoints.filter((c) => c.state === 'due').map((c) => c.checkpoint), 'extra']
  const [checkpoint, setCheckpoint] = useState<EntryCheckpoint>(dueChoices[0])
  const [weightKg, setWeightKg] = useState('')
  const [photos, setPhotos] = useState<Partial<Record<PhotoAngle, File>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [formKey, setFormKey] = useState(0)

  // A checkpoint that was just saved is no longer on offer.
  useEffect(() => {
    if (!dueChoices.includes(checkpoint)) setCheckpoint(dueChoices[0])
  }, [dueChoices, checkpoint])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const problem = validateProgressForm({ weightKg, photos, limits: state.limits })
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError('')
    try {
      await saveBodyProgress(program, { checkpoint, weightKg, photos })
      setWeightKg('')
      setPhotos({})
      setFormKey((k) => k + 1)
      await onSaved()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save this. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form key={formKey} onSubmit={submit} className={`${dashCard} max-w-xl space-y-4`}>
      <h2 className={dashHeading}>Add weight and photos</h2>
      <label className="block font-barlow text-sm text-fog light:text-fog-light">
        For
        <select
          value={checkpoint}
          onChange={(e) => setCheckpoint(e.target.value as EntryCheckpoint)}
          className={`${fieldClass} mt-1`}
        >
          {dueChoices.map((c) => (
            <option key={c} value={c}>
              {c === 'extra' ? 'An extra check' : CHECKPOINT_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="block font-barlow text-sm text-fog light:text-fog-light">
        Weight in kg (optional)
        <input
          type="text"
          inputMode="decimal"
          value={weightKg}
          onChange={(e) => setWeightKg(e.target.value)}
          placeholder="For example 72.5"
          className={`${fieldClass} mt-1`}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {PHOTO_ANGLES.map((angle) => (
          <label key={angle} className="block font-barlow text-sm text-fog light:text-fog-light">
            {ANGLE_LABELS[angle]} photo (optional)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={(e) => {
                const file = e.target.files?.[0]
                setPhotos((prev) => ({ ...prev, [angle]: file }))
              }}
              className="mt-1 block w-full text-xs text-chalk light:text-chalk-light"
            />
          </label>
        ))}
      </div>
      <p className={dashMuted}>Photos can be JPG, PNG, WebP or HEIC, up to 5 MB each.</p>
      {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
      <button type="submit" disabled={busy} className={`${ctaButton} disabled:opacity-50`}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}

function PhotoLink({ program, photoId, angle, onDeleted }: { program: string; photoId: string; angle: PhotoAngle; onDeleted: () => Promise<unknown> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const open = async () => {
    try {
      setBusy(true)
      setError('')
      setUrl(await getBodyProgressPhotoUrl(program, photoId))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not open the photo')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete this ${ANGLE_LABELS[angle].toLowerCase()} photo?`)) return
    try {
      setBusy(true)
      await deleteBodyProgressPhoto(program, photoId)
      await onDeleted()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not delete the photo')
      setBusy(false)
    }
  }

  return (
    <li className="space-y-2">
      <div className="flex items-center gap-3 font-barlow text-sm">
        <span className="text-chalk light:text-chalk-light">{ANGLE_LABELS[angle]}</span>
        {!url && (
          <button type="button" onClick={open} disabled={busy} className={`${dashLink} disabled:opacity-50`}>
            View
          </button>
        )}
        <button type="button" onClick={remove} disabled={busy} className="text-red-400 light:text-red-700 disabled:opacity-50">
          Delete
        </button>
      </div>
      {url && <img src={url} alt={`Your ${angle} photo`} className="w-40 aspect-[3/4] object-cover bg-ash light:bg-smoke-light" />}
      {error && <p className="m-0 text-red-500 text-xs font-barlow">{error}</p>}
    </li>
  )
}

function EntryCard({ program, entry, onChanged }: { program: string; entry: ProgressEntry; onChanged: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const remove = async () => {
    if (!window.confirm('Delete this entry, including its photos?')) return
    try {
      setBusy(true)
      await deleteBodyProgressEntry(program, entry.id)
      await onChanged()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not delete the entry')
      setBusy(false)
    }
  }

  return (
    <li className="border-t border-mist/40 light:border-mist-light/40 pt-4 first:border-0 first:pt-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-barlow text-chalk light:text-chalk-light">
          <span className="font-semibold">{CHECKPOINT_LABELS[entry.checkpoint]}</span> · {entry.takenOn}
          {entry.weightKg != null && <> · {formatKg(entry.weightKg)}</>}
        </div>
        <button type="button" onClick={remove} disabled={busy} className="font-barlow text-sm text-red-400 light:text-red-700 disabled:opacity-50">
          Delete entry
        </button>
      </div>
      {entry.photos.length > 0 && (
        <ul className="m-0 p-0 list-none space-y-2">
          {entry.photos.map((p) => (
            <PhotoLink key={p.id} program={program} photoId={p.id} angle={p.angle} onDeleted={onChanged} />
          ))}
        </ul>
      )}
      {error && <p className="m-0 text-red-500 text-xs font-barlow">{error}</p>}
    </li>
  )
}

export default function ProgramProgress() {
  const { slug } = useParams()
  const program = useMemberProgram(slug)
  const { notify } = useMemberDashboard()
  const [state, setState] = useState<MemberProgressState | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<{ message: string; notEnrolled: boolean } | null>(null)
  const [consentBusy, setConsentBusy] = useState(false)
  const [consentError, setConsentError] = useState('')

  const programSlug = program?.slug ?? ''
  const load = useCallback(async () => {
    if (!programSlug) return
    try {
      setState(await getBodyProgress(programSlug))
      setLoadError(null)
    } catch (err: any) {
      setLoadError({
        message: err.response?.data?.error || 'Could not load your progress.',
        notEnrolled: err.response?.status === 403,
      })
    } finally {
      setLoading(false)
    }
  }, [programSlug])

  useEffect(() => {
    void load()
  }, [load])

  if (!program) return <Navigate to="/dashboard/programs" replace />
  const heading = splitHeading(program.name)

  const agree = async () => {
    try {
      setConsentBusy(true)
      setConsentError('')
      await grantProgressConsent(program.slug)
      await load()
    } catch (err: any) {
      setConsentError(err.response?.data?.error || 'Could not save your choice')
    } finally {
      setConsentBusy(false)
    }
  }

  const stopSharing = async () => {
    if (!window.confirm('Stop sharing? Every photo you have added will be deleted now. Your weights stay.')) return
    try {
      setConsentBusy(true)
      const { photosDeleted } = await withdrawProgressConsent(program.slug)
      notify('success', 'Sharing stopped', photosDeleted === 1 ? '1 photo deleted.' : `${photosDeleted} photos deleted.`)
      await load()
    } catch (err: any) {
      notify('error', 'Could not stop sharing', err.response?.data?.error || 'Please try again.')
    } finally {
      setConsentBusy(false)
    }
  }

  const body = () => {
    if (loading) return <PageSpinner />
    if (loadError?.notEnrolled) return <NotEnrolledCard programPagePath={programPath(program.slug)} />
    if (loadError || !state) return <LoadError message={loadError?.message ?? PROGRAM_COPY.loadFailed} onRetry={load} />
    if (state.checkpoints.length === 0 && state.entries.length === 0 && !state.consent) {
      return (
        <section className={`${dashCard} max-w-xl`}>
          <p className={dashMuted}>Weight and photo checks open once your program has started.</p>
        </section>
      )
    }
    if (!state.consent) return <ConsentCard busy={consentBusy} error={consentError} onAgree={agree} />

    const series = weightSeries(state.entries)
    return (
      <div className="space-y-6">
        <EntryForm program={program.slug} state={state} onSaved={load} />

        {series.length > 0 && (
          <section className={`${dashCard} max-w-xl`}>
            <h2 className={dashHeading}>Your weight</h2>
            <div className="mt-3">
              <WeightChart series={series} />
            </div>
          </section>
        )}

        <section className={`${dashCard} max-w-xl`}>
          <h2 className={dashHeading}>What you have added</h2>
          {state.entries.length === 0 ? (
            <p className={`${dashMuted} mt-3`}>Nothing yet.</p>
          ) : (
            <ul className="mt-3 m-0 p-0 list-none space-y-4">
              {state.entries.map((entry) => (
                <EntryCard key={entry.id} program={program.slug} entry={entry} onChanged={load} />
              ))}
            </ul>
          )}
        </section>

        <section className={`${dashCard} max-w-xl`}>
          <h2 className={dashHeading}>Sharing</h2>
          <p className={`${dashMuted} mt-2`}>
            Your coach can see your weights and photos. Stopping deletes every photo straight away.
          </p>
          <button
            type="button"
            onClick={stopSharing}
            disabled={consentBusy}
            className="mt-4 px-4 min-h-[44px] font-barlow font-semibold border border-red-400/50 text-red-400 light:text-red-700 disabled:opacity-50"
          >
            Stop sharing and delete photos
          </button>
        </section>
      </div>
    )
  }

  return (
    <>
      <BackLink to={dashboardProgramPath(program.slug)}>Back to program</BackLink>
      <MemberPageHeader title={heading.title} highlight={heading.highlight} subtitle="Weight and photos" />
      {body()}
    </>
  )
}
