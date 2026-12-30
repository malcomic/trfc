import { useEffect, useState } from 'react'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import { getAdminIssues, solveAdminIssue, type MemberIssue } from '../../api/issues'

function formatWhen(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export default function AdminCaptainIssues() {
  const [items, setItems] = useState<MemberIssue[]>([])
  const [openOnly, setOpenOnly] = useState(true)
  const [message, setMessage] = useState('')

  const reload = () => {
    getAdminIssues(openOnly)
      .then(setItems)
      .catch(() => setItems([]))
  }

  useEffect(() => {
    reload()
  }, [openOnly])

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Issues</h1>
        <p className="text-sm text-gray-500 mt-1">
          Member feedback and issues. Head Coach can mark an open issue solved. A solve within 7 days pays the
          captain stored on the issue.
        </p>
        {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
        Open issues only
      </label>

      {items.length === 0 ? (
        <p className="text-sm text-gray-500">{openOnly ? 'No open issues.' : 'No feedback or issues yet.'}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-2"
            >
              <p className="text-sm text-gray-500">
                {item.kind} · {item.status} · {formatWhen(item.created_at)}
              </p>
              <p className="font-medium">{item.member_name || 'Member'}</p>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Captain {item.captain_name || 'none'}
              </p>
              <p className="text-sm whitespace-pre-wrap">{item.message}</p>
              {item.kind === 'issue' && item.status === 'open' && (
                <button
                  type="button"
                  className="rounded bg-gray-900 text-white px-3 py-1.5 text-sm"
                  onClick={async () => {
                    try {
                      const result = await solveAdminIssue(item.id)
                      setMessage(
                        result.awarded
                          ? `Issue solved. Captain awarded +${result.points}.`
                          : 'Issue solved.'
                      )
                      reload()
                    } catch {
                      setMessage('Could not solve this issue')
                    }
                  }}
                >
                  Mark solved
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
