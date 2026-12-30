import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import {
  approveCaptainRaise,
  closeCaptainMonth,
  draftCaptainMonth,
  getCaptainMonthClose,
  listCaptainDemotions,
  listPendingCaptainRaises,
  markCaptainDemotionReviewed,
  rejectCaptainRaise,
} from '../../api/admin/captainPoints'

function previousMonthKey(now = new Date()) {
  const nairobi = now.toLocaleString('en-CA', { timeZone: 'Africa/Nairobi' })
  const [y, m] = nairobi.slice(0, 7).split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 2, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export default function AdminCaptainMonthClose() {
  const [month, setMonth] = useState(previousMonthKey())
  const [close, setClose] = useState<{ status: string } | null>(null)
  const [results, setResults] = useState<Array<Record<string, unknown>>>([])
  const [raises, setRaises] = useState<Array<Record<string, unknown>>>([])
  const [demotions, setDemotions] = useState<Array<Record<string, unknown>>>([])
  const [awards, setAwards] = useState<Array<Record<string, unknown>>>([])
  const [saturdayBonuses, setSaturdayBonuses] = useState<Array<Record<string, unknown>>>([])
  const [practice, setPractice] = useState(false)
  const [message, setMessage] = useState('')

  const reload = () => {
    getCaptainMonthClose(month)
      .then((data) => {
        setClose(data.close)
        setResults(data.results ?? [])
        setAwards(data.awards ?? [])
        setSaturdayBonuses(data.saturdayBonuses ?? [])
        setPractice(!!data.practice)
      })
      .catch(() => {
        setClose(null)
        setResults([])
        setAwards([])
        setSaturdayBonuses([])
        setPractice(false)
      })
    listPendingCaptainRaises().then(setRaises).catch(() => setRaises([]))
    listCaptainDemotions().then(setDemotions).catch(() => setDemotions([]))
  }

  useEffect(() => {
    reload()
  }, [month])

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Month close</h1>
        <p className="text-sm text-gray-500 mt-1">
          Draft scores after duties are confirmed, then close the month. Raises pay only after you approve them.
        </p>
        {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
      </div>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="text-gray-500">Month</span>
            <input
              type="month"
              className="mt-1 block rounded border px-3 py-2 dark:bg-gray-900"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
            onClick={async () => {
              try {
                await draftCaptainMonth(month)
                setMessage('Month drafted')
                reload()
              } catch {
                setMessage('Could not draft month')
              }
            }}
          >
            Draft month
          </button>
          <button
            type="button"
            className="rounded bg-emerald-700 text-white px-4 py-2 text-sm"
            disabled={close?.status === 'closed'}
            onClick={async () => {
              try {
                await closeCaptainMonth(month)
                setMessage('Month closed')
                reload()
              } catch {
                setMessage('Could not close month')
              }
            }}
          >
            Close month
          </button>
          <span className="text-sm text-gray-500">Status: {close?.status ?? 'not drafted'}</span>
        </div>
        <ul className="space-y-2 text-sm max-h-96 overflow-y-auto">
          {results.length === 0 && <li className="text-gray-500">No results yet. Draft the month first.</li>}
          {results.map((row) => (
            <li
              key={`${row.captain_id}-${row.month}`}
              className="flex justify-between gap-3 border-b border-gray-100 dark:border-gray-800 py-2"
            >
              <span>
                <strong>{String(row.captain_name)}</strong> · score {Number(row.month_score)} · ladder{' '}
                {Number(row.ladder_total)} · {String(row.outcome)}
              </span>
              <span>
                {(Number(row.rate_before) * 100).toFixed(1)}% → {(Number(row.rate_after) * 100).toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
        {close?.status === 'closed' && practice && (
          <p className="text-sm text-amber-700">Practice month, no CotM bonus.</p>
        )}
        {awards.length > 0 && (
          <div className="space-y-1 text-sm">
            <h3 className="font-medium">Captain of the Month</h3>
            {awards.map((row) => (
              <p key={String(row.id)}>
                Place {String(row.place)} · {String(row.captain_name ?? row.captain_id)} · +{String(row.points)}
              </p>
            ))}
          </div>
        )}
        {saturdayBonuses.length > 0 && (
          <div className="space-y-1 text-sm">
            <h3 className="font-medium">Saturday attendance bonus</h3>
            {saturdayBonuses.map((row) => (
              <p key={String(row.captain_id)}>
                {String(row.captain_name ?? row.captain_id)} · +{String(row.points)}
              </p>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Pending raises</h2>
        <ul className="space-y-2 text-sm">
          {raises.length === 0 && <li className="text-gray-500">No pending raises.</li>}
          {raises.map((row) => (
            <li key={String(row.id)} className="flex flex-wrap justify-between gap-3 border-b py-2">
              <span>
                {String(row.captain_name)} · {(Number(row.from_rate) * 100).toFixed(1)}% →{' '}
                {(Number(row.to_rate) * 100).toFixed(1)}% · ladder {Number(row.ladder_total)}
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  className="rounded bg-gray-900 text-white px-3 py-1"
                  onClick={async () => {
                    try {
                      await approveCaptainRaise(String(row.id))
                      setMessage('Raise approved')
                      reload()
                    } catch {
                      setMessage('Could not approve raise')
                    }
                  }}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="rounded border px-3 py-1"
                  onClick={async () => {
                    try {
                      await rejectCaptainRaise(String(row.id))
                      setMessage('Raise rejected')
                      reload()
                    } catch {
                      setMessage('Could not reject raise')
                    }
                  }}
                >
                  Reject
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Demotion review</h2>
        <p className="text-sm text-gray-500">
          Demoted captains are back at 10%. Keep them, or remove them from{' '}
          <Link className="underline" to="/admin/captains">
            Captains
          </Link>
          .
        </p>
        <ul className="space-y-2 text-sm">
          {demotions.length === 0 && <li className="text-gray-500">No demotions waiting for review.</li>}
          {demotions.map((row) => (
            <li key={`${row.captain_id}-${row.month}`} className="flex justify-between gap-3 border-b py-2">
              <span>
                {String(row.captain_name)} · {String(row.month)} · score {Number(row.month_score)}
              </span>
              <button
                type="button"
                className="rounded border px-3 py-1"
                onClick={async () => {
                  try {
                    await markCaptainDemotionReviewed({
                      captainId: String(row.captain_id),
                      month: String(row.month).trim(),
                    })
                    setMessage('Marked reviewed')
                    reload()
                  } catch {
                    setMessage('Could not mark reviewed')
                  }
                }}
              >
                Keep captain
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
