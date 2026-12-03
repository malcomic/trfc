import { FormEvent, useState } from 'react'
import { flagPain, postCoachMessage, type CoachMessage, type CoachParticipantDetail, type SavedReply } from '../../../api/coaches'
import SavedReplyPicker from '../SavedReplyPicker'
import { fillFirstName } from '../home/homeLabels'
import { messageKindLabel } from '../inboxFilters'

const inputClass =
  'w-full px-3 py-2 bg-ash light:bg-smoke-light border border-white/10 light:border-black/10 text-chalk light:text-chalk-light font-barlow text-sm outline-none focus:border-accent/50'

export default function MessagesTab({
  data,
  slug,
  userId,
  messages,
  replies,
  reload,
  reloadMessages,
}: {
  data: CoachParticipantDetail
  slug: string
  userId: string
  messages: CoachMessage[]
  replies: SavedReply[]
  reload: () => Promise<unknown>
  reloadMessages: () => Promise<unknown>
}) {
  const [messageBody, setMessageBody] = useState('')
  const [messageError, setMessageError] = useState('')
  const [messageBusy, setMessageBusy] = useState(false)
  const [flagOpen, setFlagOpen] = useState(false)
  const [flagNote, setFlagNote] = useState('')
  const [flagBusy, setFlagBusy] = useState(false)
  const [flagError, setFlagError] = useState('')

  const submitMessage = async (e: FormEvent) => {
    e.preventDefault()
    if (!messageBody.trim()) {
      setMessageError('Write a message before sending.')
      return
    }
    try {
      setMessageBusy(true)
      setMessageError('')
      await postCoachMessage(slug, userId, messageBody)
      setMessageBody('')
      await reloadMessages()
    } catch (err: any) {
      setMessageError(err.response?.data?.error || 'Could not send message')
    } finally {
      setMessageBusy(false)
    }
  }

  const submitPainFlag = async () => {
    try {
      setFlagBusy(true)
      setFlagError('')
      await flagPain(slug, userId, flagNote)
      setFlagOpen(false)
      setFlagNote('')
      await Promise.all([reload(), reloadMessages()])
    } catch (err: any) {
      setFlagError(err.response?.data?.error || 'Could not flag this member')
    } finally {
      setFlagBusy(false)
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Messages</h2>
      {messages.length === 0 ? (
        <p className="m-0 font-barlow text-fog light:text-fog-light">No messages yet. Start the conversation below.</p>
      ) : (
        <ul className="m-0 p-0 list-none space-y-3 max-h-96 overflow-y-auto">
          {messages.map((m) => (
            <li key={m.id} className={`p-3 border border-white/10 light:border-black/10 ${m.mine ? 'ml-6' : 'mr-6'}`}>
              <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">
                {m.mine ? 'You' : data.name} · {new Date(m.createdAt).toLocaleString()}
                {messageKindLabel(m.kind, m.mine) && (
                  <span className="ml-2 px-1.5 py-0.5 bg-white/10 light:bg-black/10 normal-case tracking-normal">
                    {messageKindLabel(m.kind, m.mine)}
                  </span>
                )}
              </div>
              <p className="m-0 mt-1 font-barlow text-sm text-chalk light:text-chalk-light whitespace-pre-wrap">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submitMessage} className="space-y-3">
        <SavedReplyPicker
          replies={replies}
          disabled={messageBusy}
          onPick={(text) => setMessageBody(fillFirstName(text, data.name))}
        />
        <textarea
          value={messageBody}
          onChange={(e) => setMessageBody(e.target.value)}
          rows={3}
          placeholder="Message this participant"
          className={inputClass}
        />
        {messageError && <p className="m-0 text-red-500 text-sm font-barlow">{messageError}</p>}
        <button
          type="submit"
          disabled={messageBusy}
          className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
        >
          {messageBusy ? 'Sending…' : 'Send message'}
        </button>
      </form>

      <div className="space-y-3 pt-2 border-t border-white/10 light:border-black/10">
        <div className="flex flex-wrap items-center gap-3">
          {data.painFlags?.some((f) => f.status === 'open') ? (
            <span className="px-2 py-1 text-xs font-barlow-condensed font-bold tracking-widest uppercase bg-red-500/20 text-red-300 light:text-red-700">
              Pain flag open. The TRFC team has been told.
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setFlagOpen((open) => !open)}
              className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-red-400/50 text-red-300 light:text-red-700"
            >
              Flag pain or injury
            </button>
          )}
          {data.painFlags && data.painFlags.length > 0 && !data.painFlags.some((f) => f.status === 'open') && (
            <span className="font-barlow text-xs text-fog light:text-fog-light">
              Last flag handled {data.painFlags[0].handledAt ? new Date(data.painFlags[0].handledAt).toLocaleDateString() : ''}
            </span>
          )}
        </div>
        {flagOpen && (
          <div className="space-y-2 p-3 border border-white/10 light:border-black/10">
            <p className="m-0 font-barlow text-sm text-chalk light:text-chalk-light">
              This tells the TRFC team to follow up with {data.name.split(' ')[0]} and sends them a short note in this chat.
              We do not give medical advice. The email to the team names the member and program only.
            </p>
            <textarea
              value={flagNote}
              onChange={(e) => setFlagNote(e.target.value)}
              rows={3}
              maxLength={1000}
              aria-label="Note for the team"
              placeholder="Optional note for the team"
              className={inputClass}
            />
            {flagError && <p className="m-0 text-red-500 text-sm font-barlow">{flagError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={submitPainFlag}
                disabled={flagBusy}
                className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-red-500 text-white disabled:opacity-50"
              >
                {flagBusy ? 'Flagging…' : 'Confirm flag'}
              </button>
              <button
                type="button"
                onClick={() => setFlagOpen(false)}
                disabled={flagBusy}
                className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
