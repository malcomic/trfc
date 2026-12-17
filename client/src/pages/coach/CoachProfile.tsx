import { useEffect, useMemo, useState } from 'react'
import { Loader } from 'lucide-react'
import { getCoachMe, type CoachMe } from '../../api/coaches'
import SavedRepliesManager from '../../components/coach/SavedRepliesManager'
import WelcomeTemplateEditor from '../../components/coach/WelcomeTemplateEditor'
import {
  CoachCard,
  CoachIntroHeader,
  CoachKvList,
  coachSectionGap,
} from '../../components/coach/ui'
import { useAuth } from '../../context/AuthContext'

export default function CoachProfile() {
  const { logout } = useAuth()
  const [me, setMe] = useState<CoachMe | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getCoachMe()
      .then((row) => !cancelled && setMe(row))
      .catch(() => !cancelled && setError('Could not load your profile.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const accountKv = useMemo(
    () =>
      me
        ? [
            { label: 'Name', value: me.name },
            { label: 'Email', value: me.email },
            { label: 'Phone', value: me.phone || '—' },
            { label: 'Assigned programs', value: String(me.assignedProgramCount) },
          ]
        : [],
    [me]
  )

  return (
    <div className={`${coachSectionGap} max-w-2xl`}>
      <CoachIntroHeader
        eyebrow="Your account"
        title="Settings."
        subline="Account details, the welcome message new members get, and your saved replies. Program assignments are managed by an admin."
      />

      {loading && (
        <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
          <Loader className="animate-spin" size={18} /> Loading…
        </div>
      )}
      {error && <p className="m-0 text-red-500 font-barlow text-sm">{error}</p>}

      {me && (
        <CoachCard title="Account">
          <CoachKvList items={accountKv} />
        </CoachCard>
      )}

      <CoachCard title="Welcome message">
        <WelcomeTemplateEditor embedded />
      </CoachCard>

      <CoachCard title="Saved replies">
        <SavedRepliesManager embedded />
      </CoachCard>

      <button
        type="button"
        onClick={() => logout()}
        className="w-full sm:w-auto px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5 transition-colors"
      >
        Sign out
      </button>
    </div>
  )
}
