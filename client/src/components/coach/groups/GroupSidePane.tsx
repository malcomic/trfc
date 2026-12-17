import { Link } from 'react-router-dom'
import {
  AUTO_POST_LABELS,
  formatQuietDays,
  type AutoPostWinType,
  type CoachGroupDetailResponse,
  type PostingMode,
} from '../../../api/groups'
import { CoachCard, CoachKvList, coachAvatar, coachInitials } from '../ui'

export default function GroupSidePane({
  detail,
  settingsBusy,
  onPostingMode,
  onToggleAutoPost,
}: {
  detail: CoachGroupDetailResponse
  settingsBusy: boolean
  onPostingMode: (mode: PostingMode) => void
  onToggleAutoPost: (key: AutoPostWinType, value: boolean) => void
}) {
  const postsMet = detail.stats.coachPostsThisWeek >= detail.stats.coachWeeklyTarget

  return (
    <aside className="space-y-4">
      <CoachCard title="Group summary">
        <CoachKvList
          items={[
            { label: 'Active members', value: String(detail.stats.activeMembers) },
            { label: 'Posted/reacted this week', value: String(detail.stats.activeInGroupThisWeek) },
            {
              label: 'Your posts this week',
              value: (
                <span className={postsMet ? 'text-emerald-300 light:text-emerald-700' : 'text-amber-300 light:text-amber-800'}>
                  {detail.stats.coachPostsThisWeek} / {detail.stats.coachWeeklyTarget}
                </span>
              ),
            },
          ]}
        />
      </CoachCard>

      <CoachCard title={`Quiet in group (${detail.stats.quietMembers.length})`}>
        {detail.stats.quietMembers.length === 0 ? (
          <p className="m-0 font-barlow text-xs text-fog light:text-fog-light">
            Everyone has been active recently.
          </p>
        ) : (
          <ul className="m-0 p-0 list-none space-y-2 max-h-48 overflow-y-auto">
            {detail.stats.quietMembers.map((q) => (
              <li key={q.userId} className="flex items-center gap-2 font-barlow text-xs">
                <div className={`${coachAvatar} !w-7 !h-7 text-[11px]`} aria-hidden>
                  {coachInitials(q.name)}
                </div>
                <Link
                  to={`/dashboard/coach/programs/${encodeURIComponent(q.programSlug)}/participants/${encodeURIComponent(q.userId)}`}
                  className="flex-1 min-w-0 text-chalk light:text-chalk-light no-underline hover:underline truncate"
                >
                  {q.name}
                </Link>
                <span className="shrink-0 text-fog light:text-fog-light">{formatQuietDays(q.daysQuiet)}</span>
              </li>
            ))}
          </ul>
        )}
      </CoachCard>

      <CoachCard title="Settings">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
              Who can post
            </div>
            <div className="flex gap-2">
              {(['everyone', 'coaches_only'] as PostingMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={settingsBusy}
                  onClick={() => onPostingMode(mode)}
                  className={`flex-1 px-2 py-2 min-h-[40px] text-[11px] font-barlow-condensed font-bold tracking-widest uppercase border transition-colors ${
                    detail.group.postingMode === mode
                      ? 'bg-cta text-cta-ink border-cta'
                      : 'border-white/15 light:border-black/15 text-fog light:text-fog-light hover:bg-white/5 light:hover:bg-black/5'
                  }`}
                >
                  {mode === 'everyone' ? 'Everyone' : 'Coaches only'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
              Auto-post wins
            </div>
            {(Object.keys(AUTO_POST_LABELS) as AutoPostWinType[]).map((key) => (
              <label
                key={key}
                className="flex items-center gap-2 font-barlow text-xs text-chalk light:text-chalk-light cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={settingsBusy}
                  checked={detail.group.autoPostSettings[key]}
                  onChange={(e) => onToggleAutoPost(key, e.target.checked)}
                />
                <span>{AUTO_POST_LABELS[key]}</span>
              </label>
            ))}
          </div>
        </div>
      </CoachCard>
    </aside>
  )
}
