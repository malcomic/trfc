import { FormEvent } from 'react'
import { Loader } from 'lucide-react'
import {
  groupTitle,
  type CoachGroupDetailResponse,
  type GroupMessageItem,
  type GroupReaction,
} from '../../../api/groups'
import GroupMessageList, { PinnedBanner } from '../../groups/GroupMessageList'
import { CoachChip, coachCardBorder, coachCardPad, coachMuted } from '../ui'

const inputClass = `${coachCardBorder} w-full px-3 py-2 bg-ash/40 light:bg-ash-light/60 text-chalk light:text-chalk-light font-barlow text-sm outline-none`

export default function GroupChatPane({
  detail,
  messages,
  chatLoading,
  chatError,
  flagStatus,
  draft,
  onDraftChange,
  sendBusy,
  sendError,
  sheetOpen,
  onToggleSheet,
  selectedWeek,
  onSelectedWeek,
  onSendText,
  onSendWeekSheet,
  onPin,
  onRemove,
  onReact,
  onFlagPain,
}: {
  detail: CoachGroupDetailResponse | null
  messages: GroupMessageItem[]
  chatLoading: boolean
  chatError: string
  flagStatus: string
  draft: string
  onDraftChange: (v: string) => void
  sendBusy: boolean
  sendError: string
  sheetOpen: boolean
  onToggleSheet: () => void
  selectedWeek: number
  onSelectedWeek: (w: number) => void
  onSendText: (e: FormEvent) => void
  onSendWeekSheet: () => void
  onPin: (messageId: string | null) => void
  onRemove: (messageId: string) => void
  onReact: (messageId: string, emoji: GroupReaction) => void
  onFlagPain: (userId: string, name: string) => void
}) {
  const postsMet =
    detail != null && detail.stats.coachPostsThisWeek >= detail.stats.coachWeeklyTarget

  return (
    <section className={`${coachCardBorder} bg-ash/30 light:bg-ash-light/40 ${coachCardPad} space-y-4 min-w-0`}>
      {chatError && <p className="m-0 text-red-500 font-barlow text-sm">{chatError}</p>}
      {flagStatus && (
        <p className="m-0 text-accent light:text-accent-light font-barlow text-sm">{flagStatus}</p>
      )}

      {chatLoading || !detail ? (
        <div className={`flex items-center gap-2 ${coachMuted} font-barlow min-h-[240px]`}>
          <Loader className="animate-spin" size={16} /> Loading chat…
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 light:border-black/10">
            <h2 className="m-0 font-bebas text-2xl sm:text-3xl leading-none text-chalk light:text-chalk-light uppercase">
              {groupTitle(detail.group.programName, detail.group.gender)}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <CoachChip tone={postsMet ? 'phase' : 'quiet'}>
                Posts {detail.stats.coachPostsThisWeek}/{detail.stats.coachWeeklyTarget}
              </CoachChip>
              <span className={`font-barlow text-xs uppercase tracking-widest ${coachMuted}`}>
                {detail.group.postingMode === 'coaches_only' ? 'Coaches only' : 'Everyone can post'}
              </span>
            </div>
          </div>

          <PinnedBanner message={detail.pinnedMessage} canUnpin onUnpin={() => onPin(null)} />

          <div className="max-h-[min(520px,55vh)] min-h-[200px] overflow-y-auto pr-1">
            <GroupMessageList
              messages={messages}
              pinnedMessageId={detail.group.pinnedMessageId}
              programSlug={detail.group.programSlug}
              coachMode
              onReact={onReact}
              onPin={(id) => onPin(id === detail.group.pinnedMessageId ? null : id)}
              onRemove={onRemove}
              onFlagPain={onFlagPain}
            />
          </div>

          {!detail.group.archivedAt && (
            <div className="space-y-3 pt-3 border-t border-white/10 light:border-black/10">
              <form onSubmit={onSendText} className="space-y-2">
                <textarea
                  value={draft}
                  onChange={(e) => onDraftChange(e.target.value)}
                  rows={3}
                  placeholder="Post to the group…"
                  className={inputClass}
                />
                {sendError && <p className="m-0 text-red-500 text-xs font-barlow">{sendError}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={sendBusy}
                    className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
                  >
                    {sendBusy ? 'Sending…' : 'Send'}
                  </button>
                  {detail.weeks.length > 0 && (
                    <button
                      type="button"
                      onClick={onToggleSheet}
                      className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light"
                    >
                      Post this week&apos;s sheet
                    </button>
                  )}
                </div>
              </form>

              {sheetOpen && detail.weeks.length > 0 && (
                <div className={`p-3 ${coachCardBorder} bg-ash/40 light:bg-ash-light/60 flex flex-wrap items-center gap-2`}>
                  <select
                    value={selectedWeek}
                    onChange={(e) => onSelectedWeek(Number(e.target.value))}
                    className={`${coachCardBorder} px-3 py-2 bg-ash/40 light:bg-ash-light/60 text-chalk light:text-chalk-light font-barlow text-sm`}
                  >
                    {detail.weeks.map((w) => (
                      <option key={w.week} value={w.week}>
                        Week {w.week}: {w.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={sendBusy}
                    onClick={onSendWeekSheet}
                    className="px-3 min-h-[40px] text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
                  >
                    Post sheet
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
