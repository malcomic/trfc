import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, HeartPulse, Loader } from 'lucide-react'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import { handlePainFlag, listPainFlags, type AdminPainFlag, type PainFlagStatus } from '../../api/admin/painFlags'

const TABS: { id: PainFlagStatus; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'handled', label: 'Handled' },
]

const formatWhen = (value: string) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function AdminPainFlags() {
  const [status, setStatus] = useState<PainFlagStatus>('open')
  const [flags, setFlags] = useState<AdminPainFlag[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      setFlags(await listPainFlags(status))
    } catch (err) {
      console.error(err)
      setError('Failed to load pain flags')
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  const markHandled = async (flag: AdminPainFlag) => {
    try {
      setBusyId(flag.id)
      setError('')
      await handlePainFlag(flag.id)
      setFlags((prev) => prev.filter((f) => f.id !== flag.id))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not update the flag')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Pain flags"
        subtitle="Members a coach has flagged for pain or an injury. Follow up with them, then mark the flag handled."
        actions={<HeartPulse size={28} className="text-primary dark:text-primary-dark hidden sm:block" />}
      />

      <div className="mb-6 flex gap-2" role="tablist" aria-label="Flag status">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={status === tab.id}
            onClick={() => setStatus(tab.id)}
            className={`px-4 min-h-[44px] rounded-lg border text-sm font-semibold transition ${
              status === tab.id
                ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white'
                : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 flex gap-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
          <p className="m-0 text-sm text-red-700 dark:text-red-400">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      ) : flags.length === 0 ? (
        <div className="rounded-lg bg-white dark:bg-gray-800 shadow-md p-12 text-center">
          <p className="m-0 text-lg text-gray-600 dark:text-gray-400">
            {status === 'open' ? 'No open pain flags' : 'No handled pain flags yet'}
          </p>
        </div>
      ) : (
        <ul className="m-0 p-0 list-none space-y-3">
          {flags.map((flag) => (
            <li
              key={flag.id}
              className="rounded-lg bg-white dark:bg-gray-800 shadow-md p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="m-0 font-semibold text-gray-900 dark:text-white">
                  {flag.participantName ?? 'Member'}
                  <span className="font-normal text-gray-500 dark:text-gray-400"> · {flag.programName ?? flag.programId}</span>
                </p>
                <p className="m-0 text-sm text-gray-500 dark:text-gray-400">
                  Flagged by {flag.coachName ?? 'a coach'} on {formatWhen(flag.createdAt)}
                </p>
                {flag.coachNote ? (
                  <p className="m-0 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{flag.coachNote}</p>
                ) : (
                  <p className="m-0 text-sm italic text-gray-500 dark:text-gray-400">No note from the coach</p>
                )}
                {flag.status === 'handled' && (
                  <p className="m-0 text-sm text-green-700 dark:text-green-400">
                    Handled{flag.handledByName ? ` by ${flag.handledByName}` : ''}
                    {flag.handledAt ? ` on ${formatWhen(flag.handledAt)}` : ''}
                  </p>
                )}
              </div>
              {flag.status === 'open' && (
                <button
                  type="button"
                  disabled={busyId === flag.id}
                  onClick={() => markHandled(flag)}
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50 transition"
                >
                  <CheckCircle2 size={16} /> {busyId === flag.id ? 'Saving…' : 'Mark handled'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
