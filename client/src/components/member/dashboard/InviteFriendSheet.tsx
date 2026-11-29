import { useMemo, useState } from 'react'

interface InviteFriendSheetProps {
  open: boolean
  link: string
  loading?: boolean
  onClose: () => void
  onShared: () => void
}

export default function InviteFriendSheet({
  open,
  link,
  loading = false,
  onClose,
  onShared,
}: InviteFriendSheetProps) {
  const [copied, setCopied] = useState(false)

  const whatsappHref = useMemo(() => {
    if (!link) return '#'
    const message = `Hello friend, I joined a TRFC fitness program and I think you will love it. Use my link and you get 2 extra weeks free on your program: ${link}`
    return `https://wa.me/?text=${encodeURIComponent(message)}`
  }, [link])

  if (!open) return null

  const copyLink = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      onShared()
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="invite-friend-title">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-ash light:bg-ash-light border border-mist light:border-mist-light rounded-2xl p-4 sm:p-6 shadow-2xl">
        <h2 id="invite-friend-title" className="font-bebas text-3xl tracking-wide text-chalk light:text-chalk-light">
          Invite a friend
        </h2>
        <p className="mt-1 text-sm text-fog light:text-fog-light">
          You get 10% wallet credit. Your friend gets 2 extra weeks free.
        </p>

        <div className="mt-4 rounded-xl border border-mist light:border-mist-light bg-white/50 light:bg-white p-3">
          <p className="m-0 text-xs text-fog light:text-fog-light uppercase tracking-wider">Your personal link</p>
          <p className="m-0 mt-1 text-sm break-all text-night light:text-night-light">
            {loading ? 'Preparing your link…' : link || 'Link unavailable right now'}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyLink}
            disabled={!link || loading}
            className="min-h-[44px] px-4 rounded-full border border-gold/70 bg-[#fff4d8] text-[#6b4f13] font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (link) onShared()
            }}
            className={`min-h-[44px] px-4 rounded-full border border-green-300 bg-green-50 text-green-800 font-semibold inline-flex items-center ${
              !link || loading ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            Share on WhatsApp
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 text-sm text-fog light:text-fog-light underline underline-offset-2"
        >
          Maybe later
        </button>
      </div>
    </div>
  )
}
