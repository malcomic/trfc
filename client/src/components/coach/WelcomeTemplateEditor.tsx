import { useEffect, useState } from 'react'
import { getWelcomeTemplate, saveWelcomeTemplate, type WelcomeTemplateInfo } from '../../api/coaches'
import { coachCardBorder, coachMuted } from './ui'

const textarea = `${coachCardBorder} w-full px-3 py-2 bg-ash/40 light:bg-ash-light/60 text-chalk light:text-chalk-light font-barlow text-sm outline-none`

/** The welcome message every new member gets from their coach. Plain text with a few placeholders. */
export default function WelcomeTemplateEditor({ embedded = false }: { embedded?: boolean }) {
  const [info, setInfo] = useState<WelcomeTemplateInfo | null>(null)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getWelcomeTemplate()
      .then((data) => {
        if (cancelled) return
        setInfo(data)
        setText(data.template)
        setPreview(data.preview)
      })
      .catch(() => !cancelled && setError('Could not load your welcome message.'))
    return () => {
      cancelled = true
    }
  }, [])

  // Preview with sample data as the coach types. Nothing is saved.
  useEffect(() => {
    if (!info) return
    const timer = setTimeout(() => {
      saveWelcomeTemplate(text, true)
        .then((data) => setPreview(data.preview))
        .catch(() => undefined)
    }, 400)
    return () => clearTimeout(timer)
  }, [text, info])

  const save = async (value: string) => {
    try {
      setBusy(true)
      setError('')
      setMessage('')
      const saved = await saveWelcomeTemplate(value)
      setInfo(saved)
      setText(saved.template)
      setPreview(saved.preview)
      setMessage(saved.isDefault ? 'Back to the standard welcome message.' : 'Welcome message saved.')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save your welcome message')
    } finally {
      setBusy(false)
    }
  }

  if (!info) {
    return error ? <p className="m-0 text-red-500 font-barlow text-sm">{error}</p> : null
  }

  return (
    <section className="space-y-3">
      {!embedded && (
        <div>
          <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Welcome message</h2>
          <p className={`m-0 mt-1 text-sm ${coachMuted}`}>
            Sent to each new member in their chat the moment they join. It is plain text. Use{' '}
            {info.placeholders.map((p) => `{${p}}`).join(', ')}. A sentence that needs a detail we do not have, like a
            batch date, is left out.
          </p>
        </div>
      )}
      {embedded && (
        <p className={`m-0 text-sm ${coachMuted}`}>
          Sent to each new member in their chat the moment they join. Use{' '}
          {info.placeholders.map((p) => `{${p}}`).join(', ')}.
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
        maxLength={info.maxLength}
        aria-label="Welcome message"
        className={textarea}
      />
      <div className="space-y-1">
        <div className="font-barlow text-xs uppercase tracking-widest text-fog light:text-fog-light">Preview</div>
        <p
          className={`m-0 p-3 font-barlow text-sm text-chalk light:text-chalk-light whitespace-pre-wrap ${coachCardBorder}`}
        >
          {preview || 'Nothing to send. Add some text or reset to the standard message.'}
        </p>
      </div>
      {error && <p className="m-0 text-red-500 text-sm font-barlow">{error}</p>}
      {message && (
        <p className="m-0 text-emerald-400 light:text-emerald-700 text-sm font-barlow" role="status">
          {message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => save(text)}
          disabled={busy}
          className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase bg-cta text-cta-ink disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        {!info.isDefault && (
          <button
            type="button"
            onClick={() => save('')}
            disabled={busy}
            className="px-4 min-h-[44px] font-barlow-condensed font-bold tracking-widest uppercase border border-white/15 light:border-black/15 text-fog light:text-fog-light disabled:opacity-50"
          >
            Use the standard message
          </button>
        )}
      </div>
      <p className={`m-0 text-xs ${coachMuted}`}>
        Members who joined before today are not sent a welcome message, and members of a program with no coach yet do not
        get one either.
      </p>
    </section>
  )
}
