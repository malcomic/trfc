import { useEffect, useState } from 'react'
import { PauseCircle } from 'lucide-react'
import { getProgramFreeze, startProgramFreeze, type FreezeStatus } from '../../../api/programs'
import type { ProgramId } from '../../../content/programs'
import { formatProgramDay } from '../../../utils/joinError'
import { ctaButton } from '../../../utils/themeClasses'
import { dashCard, dashHeading, dashMuted } from '../dashboard/ui'

const primary = `${ctaButton} min-h-[44px] px-5 border font-barlow font-semibold cursor-pointer`

/** One freeze per program: a week off that moves the later weeks back. */
export default function FreezeCard({ programId, onChanged }: { programId: ProgramId; onChanged?: () => void }) {
  const [status, setStatus] = useState<FreezeStatus | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getProgramFreeze(programId)
      .then((next) => !cancelled && setStatus(next))
      .catch(() => !cancelled && setStatus(null))
    return () => {
      cancelled = true
    }
  }, [programId])

  if (!status) return null
  // Nothing to say before they join or after they finish.
  if (!status.canFreeze && !status.freeze && (status.message === null || /Join|finished/.test(status.message))) return null

  const freeze = async () => {
    setBusy(true)
    setError('')
    try {
      setStatus(await startProgramFreeze(programId))
      setConfirming(false)
      onChanged?.()
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Could not freeze your program')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={dashCard}>
      <h2 className={`${dashHeading} flex items-center gap-2`}>
        <PauseCircle size={22} aria-hidden="true" /> Need a week off?
      </h2>
      {status.frozenNow && status.freeze ? (
        <p className={`${dashMuted} mt-3`}>
          Your program is paused until {formatProgramDay(status.freeze.endsOn)}. Your weeks open again after that.
        </p>
      ) : status.freeze ? (
        <p className={`${dashMuted} mt-3`}>You used your one freeze for this program.</p>
      ) : status.canFreeze ? (
        <>
          <p className={`${dashMuted} mt-3`}>
            Pause for 7 days if life gets in the way. Sessions and check-ins stop, and your later weeks move back by a week.
            You can do this once.
          </p>
          {confirming ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void freeze()} disabled={busy} className={`${primary} disabled:opacity-50`}>
                {busy ? 'Freezing…' : 'Yes, freeze for 7 days'}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="min-h-[44px] px-4 font-barlow font-semibold text-chalk light:text-chalk-light bg-transparent border border-mist light:border-mist-light cursor-pointer"
              >
                Not now
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={`${primary} mt-4`}>
              Freeze my program
            </button>
          )}
          {error && <p className="m-0 mt-3 text-sm text-red-500 font-barlow">{error}</p>}
        </>
      ) : (
        <p className={`${dashMuted} mt-3`}>{status.message}</p>
      )}
    </section>
  )
}
