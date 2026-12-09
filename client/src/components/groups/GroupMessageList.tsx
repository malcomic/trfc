import { Link } from 'react-router-dom'
import { Pin, Trash2 } from 'lucide-react'
import { GROUP_REACTIONS, type GroupMessageItem, type GroupReaction } from '../../api/groups'

export function PinnedBanner({
  message,
  canUnpin,
  onUnpin,
}: {
  message: GroupMessageItem | null | undefined
  canUnpin?: boolean
  onUnpin?: () => void
}) {
  if (!message || message.removed) return null
  return (
    <div className="px-4 py-3 border border-accent/40 bg-accent/10 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light">
          <Pin size={13} aria-hidden="true" /> Pinned
        </div>
        <p className="m-0 mt-1 font-barlow text-sm text-chalk light:text-chalk-light whitespace-pre-wrap break-words">
          {message.body}
        </p>
      </div>
      {canUnpin && onUnpin && (
        <button
          type="button"
          onClick={onUnpin}
          className="shrink-0 text-xs font-barlow-condensed font-bold tracking-widest uppercase text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light"
        >
          Unpin
        </button>
      )}
    </div>
  )
}

export default function GroupMessageList({
  messages,
  pinnedMessageId,
  programSlug,
  coachMode = false,
  onReact,
  onPin,
  onRemove,
  onFlagPain,
}: {
  messages: GroupMessageItem[]
  pinnedMessageId: string | null
  programSlug: string
  coachMode?: boolean
  onReact: (messageId: string, emoji: GroupReaction) => void
  onPin?: (messageId: string) => void
  onRemove?: (messageId: string) => void
  onFlagPain?: (userId: string, name: string) => void
}) {
  if (messages.length === 0) {
    return <p className="m-0 font-barlow text-sm text-fog light:text-fog-light">No messages yet. Say hello below.</p>
  }

  return (
    <ul className="m-0 p-0 list-none space-y-3">
      {messages.map((m) => {
        const isPinned = m.id === pinnedMessageId
        const isCoachMsg = m.senderRole === 'coach'
        const isAuto = m.kind === 'auto_win'
        const isSheet = m.kind === 'week_sheet'
        const reactionByCode = new Map(m.reactions.map((r) => [r.emoji, r]))

        return (
          <li
            key={m.id}
            className={`p-3 border ${
              isAuto
                ? 'border-accent/30 bg-accent/5'
                : isSheet
                  ? 'border-cta/40 bg-cta/5'
                  : 'border-white/10 light:border-black/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light flex flex-wrap items-center gap-2">
                <span className="font-semibold text-chalk light:text-chalk-light normal-case tracking-normal">
                  {m.removed ? 'Removed' : isAuto ? 'TRFC Win' : (m.senderName ?? 'Member')}
                </span>
                {isCoachMsg && !m.removed && (
                  <span className="px-1.5 py-0.5 text-[10px] font-barlow-condensed font-bold tracking-widest uppercase bg-accent/20 text-accent light:text-accent-light">
                    Coach
                  </span>
                )}
                {isSheet && !m.removed && (
                  <span className="px-1.5 py-0.5 text-[10px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta/20 text-cta">
                    Week sheet
                  </span>
                )}
                {isPinned && !m.removed && (
                  <span className="px-1.5 py-0.5 text-[10px] font-barlow-condensed font-bold tracking-widest uppercase bg-white/10 light:bg-black/10">
                    Pinned
                  </span>
                )}
                <span>· {new Date(m.createdAt).toLocaleString()}</span>
              </div>

              {coachMode && !m.removed && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-barlow-condensed font-bold tracking-widest uppercase">
                  {onPin && (
                    <button
                      type="button"
                      onClick={() => onPin(m.id)}
                      className="inline-flex items-center gap-1 text-fog light:text-fog-light hover:text-accent light:hover:text-accent-light"
                    >
                      <Pin size={12} aria-hidden="true" /> {isPinned ? 'Pinned' : 'Pin'}
                    </button>
                  )}
                  {m.senderId && !isCoachMsg && (
                    <>
                      <Link
                        to={`/dashboard/coach/members/${encodeURIComponent(programSlug)}/${encodeURIComponent(m.senderId)}?tab=messages`}
                        className="text-fog light:text-fog-light hover:text-chalk light:hover:text-chalk-light no-underline"
                      >
                        Reply in private
                      </Link>
                      {onFlagPain && (
                        <button
                          type="button"
                          onClick={() => onFlagPain(m.senderId!, m.senderName ?? 'Member')}
                          className="text-red-300 light:text-red-700 hover:underline"
                        >
                          Flag pain
                        </button>
                      )}
                    </>
                  )}
                  {onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(m.id)}
                      className="inline-flex items-center gap-1 text-red-300 light:text-red-700 hover:underline"
                    >
                      <Trash2 size={12} aria-hidden="true" /> Remove
                    </button>
                  )}
                </div>
              )}
            </div>

            <p
              className={`m-0 mt-1.5 font-barlow text-sm whitespace-pre-wrap break-words ${
                m.removed ? 'italic text-fog light:text-fog-light' : 'text-chalk light:text-chalk-light'
              }`}
            >
              {m.body}
            </p>

            {!m.removed && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {GROUP_REACTIONS.map(({ code, label }) => {
                  const current = reactionByCode.get(code)
                  const count = current?.count ?? 0
                  const mine = current?.mine ?? false
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onReact(m.id, code)}
                      aria-pressed={mine}
                      className={`px-2 py-1 text-[11px] font-barlow-condensed font-bold tracking-widest uppercase border transition-colors ${
                        mine
                          ? 'border-accent bg-accent/15 text-accent light:text-accent-light'
                          : 'border-white/10 light:border-black/10 text-fog light:text-fog-light hover:border-white/25 light:hover:border-black/25'
                      }`}
                    >
                      {label}
                      {count > 0 ? ` · ${count}` : ''}
                    </button>
                  )
                })}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
