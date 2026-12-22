import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader } from 'lucide-react'
import MemberPageHeader from '../../components/member/MemberPageHeader'
import { dashCard, dashHeading, dashMuted } from '../../components/member/dashboard/ui'
import {
  getMyCaptainMessages,
  postMyCaptainMessage,
  type MemberCaptainThreadResponse,
} from '../../api/memberCaptain'
import type { CaptainChatMessage } from '../../api/captains'

export default function MemberCaptainMessages() {
  const [data, setData] = useState<MemberCaptainThreadResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    const next = await getMyCaptainMessages()
    setData(next)
    return next
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    load()
      .catch(() => {
        if (!cancelled) setData({ conversation: null, messages: [], captain: null, unreadCount: 0 })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) {
      setError('Write a message before sending.')
      return
    }
    try {
      setBusy(true)
      setError('')
      const { message } = await postMyCaptainMessage(body)
      setBody('')
      setData((prev) =>
        prev
          ? { ...prev, messages: [...prev.messages, message], unreadCount: 0 }
          : prev
      )
      await load().catch(() => undefined)
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined
      setError(message || 'Could not send message')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MemberPageHeader
        title="MY"
        highlight="CAPTAIN"
        subtitle="Message your zone captain in the TRFC app."
      />
      {loading && (
        <div className="flex justify-center py-16">
          <Loader className="w-10 h-10 animate-spin text-accent light:text-accent-light" />
        </div>
      )}
      {!loading && data && (
        <section className={dashCard}>
          {!data.captain ? (
            <>
              <h2 className={dashHeading}>Pick a captain first</h2>
              <p className={`${dashMuted} mt-3`}>
                Choose your zone captain, then you can message them here.
              </p>
              <Link
                to="/dashboard/zone"
                className="inline-block mt-4 text-accent light:text-accent-light font-barlow-condensed font-bold tracking-widest uppercase text-sm"
              >
                Go to My Zone
              </Link>
            </>
          ) : (
            <>
              <h2 className={dashHeading}>Chat with {data.captain.name}</h2>
              <p className={`${dashMuted} mt-2`}>
                Private messages with your captain
                {data.unreadCount > 0 ? ' · New messages' : ''}
              </p>
              <ThreadList messages={data.messages} captainName={data.captain.name} />
              <form onSubmit={send} className="mt-4 space-y-3">
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={3}
                  placeholder="Write a message"
                  className="w-full bg-transparent border border-fog/30 light:border-fog-light/40 px-3 py-2 text-sm"
                />
                {error && <p className="m-0 text-sm text-red-500">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 bg-cta text-cta-ink font-barlow-condensed font-bold text-sm tracking-widest uppercase disabled:opacity-50"
                >
                  {busy ? 'Sending…' : 'Send'}
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  )
}

function ThreadList({
  messages,
  captainName,
}: {
  messages: CaptainChatMessage[]
  captainName: string
}) {
  if (messages.length === 0) {
    return <p className={`${dashMuted} mt-3`}>No messages yet. Say hello below.</p>
  }
  return (
    <ul className="mt-3 m-0 p-0 list-none space-y-3 max-h-96 overflow-y-auto">
      {messages.map((m) => (
        <li
          key={m.id}
          className={`border-t border-mist/40 light:border-mist-light/40 pt-3 first:border-0 first:pt-0 ${
            m.mine ? 'pl-4' : ''
          }`}
        >
          <div className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
            {m.mine ? 'You' : captainName} · {new Date(m.createdAt).toLocaleString()}
            {m.kind !== 'message' && (
              <span className="ml-2 normal-case tracking-normal opacity-80">{m.kind.replace('_', ' ')}</span>
            )}
          </div>
          <p className="m-0 mt-1 text-sm whitespace-pre-wrap">{m.body}</p>
        </li>
      ))}
    </ul>
  )
}
