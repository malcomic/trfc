import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader } from 'lucide-react'
import { getMyGroups, groupTitle, type MemberGroupSummary } from '../../api/groups'
import { useMemberDashboard } from '../../context/MemberDashboardContext'
import { DASHBOARD_COPY } from '../../content/dashboard'
import { FREE_PROGRAM_SLUG, dashboardProgramPath, formatKsh, programPath } from '../../content/programs'
import { usePrograms } from '../../context/ProgramsContext'
import { loadFinderProgramHint } from '../../content/finder/resultHint'
import { formatDate } from '../../utils/captainDisplay'
import MemberPageHeader from '../../components/member/MemberPageHeader'
import ProgramProgressCard from '../../components/member/dashboard/ProgramProgressCard'
import CtaButton from '../../components/programs/CtaButton'
import { dashCard, dashHeading, dashLink, dashMuted } from '../../components/member/dashboard/ui'

const copy = DASHBOARD_COPY.programs

export default function MemberPrograms() {
  const { data, loading } = useMemberDashboard()
  const enrolled = data?.program ?? null
  const matchId = loadFinderProgramHint()
  const { programs, byId } = usePrograms()
  const others = programs.filter((p) => p.id !== enrolled?.id)
  const match = matchId ? byId(matchId) : undefined
  const [myGroups, setMyGroups] = useState<MemberGroupSummary[]>([])

  useEffect(() => {
    let cancelled = false
    getMyGroups()
      .then((rows) => !cancelled && setMyGroups(rows))
      .catch(() => !cancelled && setMyGroups([]))
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <>
      <MemberPageHeader title={copy.title} highlight={copy.highlight} subtitle={copy.subtitle} />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader className="w-10 h-10 animate-spin text-cta" />
        </div>
      ) : (
        <div className="space-y-6">
          {enrolled ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={dashMuted}>
                  {copy.joinedOn(formatDate(enrolled.enrolled_at))}
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <Link to={dashboardProgramPath(enrolled.slug)} className={`${dashLink} text-sm`}>
                    {copy.openProgram}
                  </Link>
                  {byId(enrolled.id) && (
                    <Link to={programPath(enrolled.slug)} className={`${dashLink} text-sm`}>
                      {copy.viewPage}
                    </Link>
                  )}
                </div>
              </div>
              <ProgramProgressCard />
              {myGroups.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {myGroups.map((g) => (
                    <Link
                      key={g.id}
                      to={`${dashboardProgramPath(g.programSlug)}/group`}
                      className={`${dashCard} !p-5 no-underline block hover:border-cta transition-colors`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bebas text-2xl text-chalk light:text-chalk-light">
                          {groupTitle(g.programName, g.gender)}
                        </span>
                        {g.unreadCount > 0 && (
                          <span className="px-2 py-0.5 text-[10px] font-barlow-condensed font-bold tracking-widest uppercase bg-accent text-ink">
                            {g.unreadCount > 99 ? '99+' : g.unreadCount} new
                          </span>
                        )}
                      </div>
                      <p className={`${dashMuted} mt-1`}>
                        {g.memberCount} member{g.memberCount === 1 ? '' : 's'} · Open group chat
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <div className={dashCard}>
              <h2 className={dashHeading}>{copy.noneHeading}</h2>
              <p className={`${dashMuted} mt-2`}>{copy.noneBody}</p>
              <CtaButton to={programPath(FREE_PROGRAM_SLUG)} size="sm" className="mt-5">
                {DASHBOARD_COPY.program.startFree}
              </CtaButton>
            </div>
          )}

          {match && (
            <div className={dashCard}>
              <h2 className={dashHeading}>{copy.quizHeading}</h2>
              <p className="mt-2 text-chalk light:text-chalk-light">{copy.quizMatch(match.name)}</p>
              <Link to="/find-my-program/start" className={`${dashLink} text-sm mt-2 inline-block`}>
                Continue finder
              </Link>
            </div>
          )}

          <section>
            <h2 className={`${dashHeading} mb-4`}>{copy.others}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {others.map((p) => (
                <Link
                  key={p.id}
                  to={programPath(p.slug)}
                  className={`${dashCard} !p-5 no-underline block hover:border-cta transition-colors`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-barlow font-semibold text-chalk light:text-chalk-light">{p.name}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        p.price === 0 ? 'bg-cta text-cta-ink' : 'bg-smoke light:bg-smoke-light text-fog light:text-fog-light'
                      }`}
                    >
                      {p.price === 0 ? copy.free : copy.available}
                    </span>
                  </div>
                  <p className={`${dashMuted} mt-2`}>{p.tagline}</p>
                  <p className="mt-3 text-sm text-chalk light:text-chalk-light">
                    {p.lengthWeeks} weeks · {formatKsh(p.price)}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
