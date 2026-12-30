import { FormEvent, useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { cardSurface } from '../../utils/themeClasses'
import {
  getMyCaptainEventFeedback,
  getMyCaptainPosts,
  getMyCaptainReports,
  getMyCaptainSocialPosts,
  publishMyCaptainPost,
  submitMyCaptainReport,
  submitMyCaptainSocialPost,
  type CaptainMemberPost,
  type CaptainReport,
  type CaptainSocialPost,
} from '../../api/captains'
import { formatDate } from '../../utils/captainDisplay'

const fieldClass =
  'w-full bg-smoke light:bg-smoke-light border border-white/10 light:border-black/10 px-3 py-2 text-sm text-chalk light:text-chalk-light'
const buttonClass =
  'bg-cta text-cta-ink px-4 py-2.5 min-h-[44px] font-barlow-condensed font-black text-xs tracking-widest uppercase clip-angled hover:bg-cta/90 disabled:opacity-50'

function errorMessage(err: unknown, fallback: string) {
  const data = (err as { response?: { data?: { error?: string } } })?.response?.data
  return data?.error || fallback
}

export function CaptainReportsPanel() {
  const [periodKey, setPeriodKey] = useState('')
  const [reports, setReports] = useState<CaptainReport[] | null>(null)
  const [body, setBody] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<
    Array<{ event_id: string; title: string; event_date: string; scanned_count: number; reply_count: number }>
  >([])

  const load = () => {
    getMyCaptainReports()
      .then((data) => {
        setPeriodKey(data.periodKey)
        setReports(data.reports)
      })
      .catch(() => setReports([]))
    getMyCaptainEventFeedback()
      .then(setFeedback)
      .catch(() => setFeedback([]))
  }

  useEffect(load, [])

  const current = reports?.find((row) => row.period_key === periodKey)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await submitMyCaptainReport(body)
      setBody('')
      setMessage('Report sent. Head Coach will mark it on time, late, or missing.')
      load()
    } catch (err) {
      setMessage(errorMessage(err, 'Could not send the report'))
    } finally {
      setBusy(false)
    }
  }

  if (reports === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className={`${cardSurface} p-5 space-y-3`}>
        <h2 className="font-barlow-condensed font-bold text-lg tracking-wide uppercase">This period · {periodKey}</h2>
        <p className="text-sm text-fog light:text-fog-light">
          One report per two Nairobi weeks. Sending does not change points. Head Coach marks on time, late, or missing.
        </p>
        {current ? (
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">{current.status}</p>
            <p className="text-sm text-chalk light:text-chalk-light whitespace-pre-wrap">{current.body || 'No text on this report.'}</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <textarea
              className={`${fieldClass} min-h-[140px]`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="What happened in your zone this period"
              required
              minLength={10}
            />
            <button type="submit" className={buttonClass} disabled={busy}>
              Send report
            </button>
          </form>
        )}
        {message && <p className="text-sm text-fog light:text-fog-light">{message}</p>}
      </div>

      <div className="space-y-3">
        <h3 className="font-barlow-condensed font-bold tracking-wide uppercase">Past reports</h3>
        {reports.filter((row) => row.period_key !== periodKey).length === 0 ? (
          <p className="text-sm text-fog light:text-fog-light">No earlier reports yet.</p>
        ) : (
          reports
            .filter((row) => row.period_key !== periodKey)
            .map((row) => (
              <div key={row.id || row.period_key} className={`${cardSurface} p-4`}>
                <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
                  {row.period_key} · {row.status}
                </p>
                <p className="mt-2 text-sm whitespace-pre-wrap">{row.body || 'No text'}</p>
              </div>
            ))
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-barlow-condensed font-bold tracking-wide uppercase">Event replies</h3>
        {feedback.length === 0 ? (
          <p className="text-sm text-fog light:text-fog-light">No event feedback emails have gone out yet.</p>
        ) : (
          feedback.map((row) => (
            <div key={row.event_id} className={`${cardSurface} p-4`}>
              <p className="font-semibold">{row.title}</p>
              <p className="text-sm text-fog light:text-fog-light">
                {formatDate(row.event_date)} · {row.reply_count} of {row.scanned_count} scanned members replied
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function CaptainPostsPanel() {
  const [posts, setPosts] = useState<CaptainMemberPost[] | null>(null)
  const [awarded, setAwarded] = useState(0)
  const [cap, setCap] = useState(12)
  const [points, setPoints] = useState(3)
  const [kind, setKind] = useState<'announcement' | 'motivation'>('announcement')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => {
    getMyCaptainPosts()
      .then((data) => {
        setPosts(data.posts)
        setAwarded(data.awardedThisMonth)
        setCap(data.cap)
        setPoints(data.points)
      })
      .catch(() => setPosts([]))
  }

  useEffect(load, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const result = await publishMyCaptainPost({ kind, title, body })
      setTitle('')
      setBody('')
      setMessage(
        result.pointsAwarded
          ? `Posted. +${result.pointsAwarded} points.`
          : 'Posted. This month’s point cap is already reached.'
      )
      load()
    } catch (err) {
      setMessage(errorMessage(err, 'Could not publish the post'))
    } finally {
      setBusy(false)
    }
  }

  if (posts === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className={`${cardSurface} p-5 space-y-3`}>
        <h2 className="font-barlow-condensed font-bold text-lg tracking-wide uppercase">Post to your members</h2>
        <p className="text-sm text-fog light:text-fog-light">
          Announcements and motivation go only to members who chose you. Each post pays +{points} until {cap} awards this
          Nairobi month ({awarded}/{cap} used).
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <select className={fieldClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="announcement">Announcement</option>
            <option value="motivation">Motivation</option>
          </select>
          <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" required />
          <textarea
            className={`${fieldClass} min-h-[120px]`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message"
            required
          />
          <button type="submit" className={buttonClass} disabled={busy}>
            Publish
          </button>
        </form>
        {message && <p className="text-sm text-fog light:text-fog-light">{message}</p>}
      </div>
      {posts.length === 0 ? (
        <p className="text-sm text-fog light:text-fog-light">No posts yet.</p>
      ) : (
        posts.map((post) => (
          <div key={post.id} className={`${cardSurface} p-4`}>
            <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
              {post.kind} · {formatDate(post.published_at)}
            </p>
            <p className="mt-1 font-semibold">{post.title}</p>
            <p className="mt-2 text-sm whitespace-pre-wrap">{post.body}</p>
          </div>
        ))
      )}
    </div>
  )
}

export function CaptainSocialPanel() {
  const [posts, setPosts] = useState<CaptainSocialPost[] | null>(null)
  const [awarded, setAwarded] = useState(0)
  const [cap, setCap] = useState(4)
  const [points, setPoints] = useState(5)
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => {
    getMyCaptainSocialPosts()
      .then((data) => {
        setPosts(data.posts)
        setAwarded(data.awardedThisMonth)
        setCap(data.cap)
        setPoints(data.points)
      })
      .catch(() => setPosts([]))
  }

  useEffect(load, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await submitMyCaptainSocialPost({ url, note: note || undefined })
      setUrl('')
      setNote('')
      setMessage('Sent to Head Coach. Points are added after approval.')
      load()
    } catch (err) {
      setMessage(errorMessage(err, 'Could not submit the social post'))
    } finally {
      setBusy(false)
    }
  }

  if (posts === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader className="w-8 h-8 animate-spin text-accent light:text-accent-light" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className={`${cardSurface} p-5 space-y-3`}>
        <h2 className="font-barlow-condensed font-bold text-lg tracking-wide uppercase">Social post</h2>
        <p className="text-sm text-fog light:text-fog-light">
          Paste an https:// link. Head Coach approval pays +{points}, up to {cap} approved posts this Nairobi month (
          {awarded}/{cap} used).
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <input
            className={fieldClass}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
            required
          />
          <input className={fieldClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
          <button type="submit" className={buttonClass} disabled={busy}>
            Submit for approval
          </button>
        </form>
        {message && <p className="text-sm text-fog light:text-fog-light">{message}</p>}
      </div>
      {posts.length === 0 ? (
        <p className="text-sm text-fog light:text-fog-light">No social posts yet.</p>
      ) : (
        posts.map((post) => (
          <div key={post.id} className={`${cardSurface} p-4 space-y-1`}>
            <p className="text-xs uppercase tracking-widest text-fog light:text-fog-light">
              {post.status} · {formatDate(post.created_at)}
            </p>
            <a href={post.url} className="text-sm underline break-all" target="_blank" rel="noreferrer">
              {post.url}
            </a>
            {post.note && <p className="text-sm">{post.note}</p>}
            {post.reject_reason && <p className="text-sm text-red-400">{post.reject_reason}</p>}
          </div>
        ))
      )}
    </div>
  )
}
