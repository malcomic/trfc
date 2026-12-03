import type { SavedReply } from '../../api/coaches'

/** Chips for the coach's saved replies. Picking one hands its text back so the coach can edit it before sending. */
export default function SavedReplyPicker({
  replies,
  onPick,
  disabled,
}: {
  replies: SavedReply[]
  onPick: (body: string) => void
  disabled?: boolean
}) {
  if (replies.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Saved replies">
      {replies.map((reply) => (
        <button
          key={reply.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(reply.body)}
          title={reply.body}
          className="px-3 min-h-[36px] font-barlow text-xs border border-white/15 light:border-black/15 text-fog light:text-fog-light hover:border-accent/50 hover:text-chalk light:hover:text-chalk-light disabled:opacity-50"
        >
          {reply.title}
        </button>
      ))}
    </div>
  )
}
