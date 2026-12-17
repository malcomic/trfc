import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import {
  coachMoreHubDestinations,
  coachMoreNav,
} from '../../components/coach/coachNav'
import {
  CoachDestinationRow,
  CoachIntroHeader,
  coachCardBorder,
  coachEyebrow,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

export default function CoachMore() {
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const settingsItem = coachMoreNav.find((i) => i.path === '/dashboard/coach/profile')

  return (
    <div className={`${coachSectionGap} max-w-lg`}>
      <CoachIntroHeader
        eyebrow="Your coaching space"
        title="More ways to make impact."
      />

      <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-4 sm:p-5 space-y-4`}>
        <div>
          <p className="m-0 font-bebas text-3xl sm:text-4xl text-chalk light:text-chalk-light leading-none truncate">
            {(user?.name || 'Coach').toUpperCase()}
          </p>
          <p className={`m-0 mt-2 ${coachMuted}`}>TRFC Coach</p>
        </div>
        <Link
          to="/dashboard/coach/profile"
          className="flex items-center justify-between gap-3 px-3.5 py-3 min-h-[44px] no-underline border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5 transition-colors"
        >
          <span className="font-barlow font-semibold text-sm">View profile</span>
          <span className="text-fog light:text-fog-light" aria-hidden>
            →
          </span>
        </Link>
      </section>

      <section className="space-y-2">
        <p className={`${coachEyebrow} px-0.5`}>Coaching</p>
        <div className="space-y-2">
          {coachMoreHubDestinations.map((item) => (
            <CoachDestinationRow
              key={item.path}
              to={item.path}
              title={item.label}
              subline={item.subline}
            />
          ))}
          {settingsItem && (
            <CoachDestinationRow
              to={settingsItem.path}
              title={settingsItem.label}
              subline={settingsItem.subline}
            />
          )}
        </div>
      </section>

      <section className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4 space-y-3`}>
        <p className={coachEyebrow}>Appearance preferences</p>
        <div
          className="flex gap-1 p-1 border border-white/10 light:border-black/10"
          role="group"
          aria-label="Theme"
        >
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`flex-1 min-h-[44px] font-barlow-condensed font-bold text-sm tracking-widest uppercase transition-colors ${
              theme === 'dark'
                ? 'bg-cta text-cta-ink'
                : 'text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light'
            }`}
          >
            Dark
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`flex-1 min-h-[44px] font-barlow-condensed font-bold text-sm tracking-widest uppercase transition-colors ${
              theme === 'light'
                ? 'bg-cta text-cta-ink'
                : 'text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light'
            }`}
          >
            Light
          </button>
        </div>
      </section>

      <button
        type="button"
        onClick={handleLogout}
        className="w-full px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-chalk light:text-chalk-light hover:bg-white/5 light:hover:bg-black/5 transition-colors"
      >
        Sign out
      </button>

      <p className={`m-0 text-center ${coachMuted} text-xs`}>Coach access only · TRFC</p>
    </div>
  )
}
