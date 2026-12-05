import { useEffect, useState } from 'react'
import { Download, Loader } from 'lucide-react'
import {
  getDecemberBonusDownloadUrl,
  getDecemberBonuses,
  type DecemberBonusGuide,
} from '../../../api/membership'
import { useMemberDashboard } from '../../../context/MemberDashboardContext'
import { dashCard, dashHeading, dashMuted } from './ui'

function BonusRow({ bonus }: { bonus: DecemberBonusGuide }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const download = async () => {
    const tab = window.open('', '_blank')
    try {
      setBusy(true)
      setError('')
      const url = await getDecemberBonusDownloadUrl(bonus.bonusNumber)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else {
        window.location.href = url
      }
    } catch (err: any) {
      tab?.close()
      setError(err?.response?.data?.error || 'Could not prepare the download')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="border-t border-mist light:border-mist-light pt-3 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-chalk light:text-chalk-light leading-snug">
            {bonus.bonusNumber}. {bonus.title}
          </div>
          {bonus.description ? <div className={`${dashMuted} mt-0.5`}>{bonus.description}</div> : null}
        </div>
        {bonus.downloadable ? (
          <button
            type="button"
            onClick={() => void download()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border border-cta bg-cta text-cta-ink font-barlow font-semibold text-sm disabled:opacity-60"
          >
            {busy ? <Loader size={16} className="animate-spin" /> : <Download size={16} />}
            Download
          </button>
        ) : (
          <span className="text-sm font-semibold text-fog light:text-fog-light whitespace-nowrap">
            PDF coming soon
          </span>
        )}
      </div>
      {error && <p className="m-0 mt-2 text-sm text-red-400">{error}</p>}
    </li>
  )
}

export default function DecemberBonusesCard() {
  const { data } = useMemberDashboard()
  const granted = data?.program?.bonusesGranted
  const [bonuses, setBonuses] = useState<DecemberBonusGuide[] | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!granted?.bonusNumbers?.length) {
      setBonuses(null)
      return
    }
    let cancelled = false
    getDecemberBonuses()
      .then((list) => {
        if (!cancelled) setBonuses(list)
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Could not load your bonus downloads')
          setBonuses([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [granted?.bonusNumbers?.join(',')])

  if (!granted?.bonusNumbers?.length) return null

  const count = granted.bonusNumbers.length
  const allDownloadable = bonuses !== null && bonuses.length > 0 && bonuses.every((b) => b.downloadable)
  const anyPending = bonuses !== null && bonuses.some((b) => !b.downloadable)

  return (
    <div className={dashCard}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className={dashHeading}>
          Your {count} December bonus{count === 1 ? '' : 'es'}
        </h2>
        <span className="rounded-full bg-cta text-cta-ink px-3 py-1 font-barlow font-semibold text-sm">
          Locked in when you joined
        </span>
      </div>

      {bonuses === null && !loadError ? (
        <div className="flex justify-center py-6">
          <Loader className="w-6 h-6 animate-spin text-cta" />
        </div>
      ) : (
        <ul className="m-0 mt-4 pl-0 list-none space-y-3">
          {(bonuses ?? []).map((bonus) => (
            <BonusRow key={bonus.bonusNumber} bonus={bonus} />
          ))}
        </ul>
      )}

      {loadError && <p className={`${dashMuted} mt-4`}>{loadError}</p>}
      {allDownloadable && (
        <p className={`${dashMuted} mt-4`}>Your bonus guides are ready to download now.</p>
      )}
      {anyPending && (
        <p className={`${dashMuted} mt-4`}>
          Download any guide that is ready. Others will unlock here as soon as we publish the PDF.
        </p>
      )}
    </div>
  )
}
