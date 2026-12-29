import { useEffect, useState } from 'react'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import {
  approveMemberRemoval,
  listFlaggedMembers,
  rejectMemberRemoval,
} from '../../api/admin/captainPoints'

function formatWhen(value: unknown): string {
  if (!value) return '—'
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export default function AdminCaptainFlagged() {
  const [members, setMembers] = useState<Array<Record<string, unknown>>>([])
  const [pending, setPending] = useState<Array<Record<string, unknown>>>([])
  const [message, setMessage] = useState('')

  const reload = () => {
    listFlaggedMembers()
      .then((data) => {
        setMembers(data.members ?? [])
        setPending(data.pending ?? [])
      })
      .catch(() => {
        setMembers([])
        setPending([])
      })
  }

  useEffect(() => {
    reload()
  }, [])

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Flagged members</h1>
        <p className="text-sm text-gray-500 mt-1">
          Head Coach approves or rejects removal. Approving keeps the account, hides the member from captain team
          lists, and blocks event check-in until they buy membership. Ask the captain to remove them from WhatsApp
          by hand.
        </p>
        {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
      </div>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Pending removals</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-gray-500">No pending removal requests.</p>
        ) : (
          <ul className="space-y-3">
            {pending.map((row) => (
              <li
                key={String(row.id)}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 dark:border-gray-700 p-3"
              >
                <div>
                  <p className="font-medium">{String(row.member_name ?? row.member_id)}</p>
                  <p className="text-sm text-gray-500">Captain {String(row.captain_name ?? '—')}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="rounded bg-gray-900 text-white px-3 py-1.5 text-sm"
                    onClick={async () => {
                      try {
                        await approveMemberRemoval(String(row.id))
                        setMessage('Removal approved. Tell the captain to remove them from WhatsApp.')
                        reload()
                      } catch {
                        setMessage('Could not approve removal')
                      }
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="rounded border px-3 py-1.5 text-sm"
                    onClick={async () => {
                      try {
                        await rejectMemberRemoval(String(row.id))
                        setMessage('Removal rejected. The member stays flagged.')
                        reload()
                      } catch {
                        setMessage('Could not reject removal')
                      }
                    }}
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Flagged and removed</h2>
        {members.length === 0 ? (
          <p className="text-sm text-gray-500">No flagged members right now.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-2 pr-4">Member</th>
                  <th className="py-2 pr-4">Captain</th>
                  <th className="py-2 pr-4">Flagged</th>
                  <th className="py-2 pr-4">Pending</th>
                  <th className="py-2 pr-4">Removed</th>
                </tr>
              </thead>
              <tbody>
                {members.map((row) => (
                  <tr key={String(row.id)} className="border-t border-gray-200 dark:border-gray-700">
                    <td className="py-2 pr-4">{String(row.name ?? '')}</td>
                    <td className="py-2 pr-4">{String(row.captain_name ?? '—')}</td>
                    <td className="py-2 pr-4">{formatWhen(row.flagged_at)}</td>
                    <td className="py-2 pr-4">{formatWhen(row.pending_removal_at)}</td>
                    <td className="py-2 pr-4">{formatWhen(row.removed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
