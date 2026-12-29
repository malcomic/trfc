import { useEffect, useState } from 'react'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import { getCaptainLeaderboard } from '../../api/admin/captainPoints'

function nairobiMonthKey(now = new Date()) {
  return now.toLocaleString('en-CA', { timeZone: 'Africa/Nairobi' }).slice(0, 7)
}

function formatShare(value: unknown) {
  return `${Math.round(Number(value || 0) * 1000) / 10}%`
}

export default function AdminCaptainLeaderboard() {
  const [month, setMonth] = useState(nairobiMonthKey())
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])
  const [awards, setAwards] = useState<Array<Record<string, unknown>>>([])
  const [practice, setPractice] = useState(false)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    getCaptainLeaderboard(month)
      .then((data) => {
        setRows(data.rows ?? [])
        setAwards(data.awards ?? [])
        setPractice(!!data.practice)
        setClosed(!!data.closed)
      })
      .catch(() => {
        setRows([])
        setAwards([])
      })
  }, [month])

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Captain leaderboard</h1>
        <p className="text-sm text-gray-500 mt-1">
          Action-points ranking for every active captain. Monthly score is points earned minus lost. Season total
          starts in December 2026.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <label className="text-sm">
          <span className="text-gray-500">Month</span>
          <input
            type="month"
            className="mt-1 block rounded border px-3 py-2 dark:bg-gray-900"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        {practice && (
          <p className="text-sm text-amber-700">Practice month: the board is shown, and no Captain of the Month bonus is awarded.</p>
        )}
        {closed && !practice && awards.length === 0 && (
          <p className="text-sm text-gray-500">This month is closed. No Captain of the Month awards were recorded.</p>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="py-2 pr-4">Place</th>
                <th className="py-2 pr-4">Captain</th>
                <th className="py-2 pr-4">Zone</th>
                <th className="py-2 pr-4">Share</th>
                <th className="py-2 pr-4">Month score</th>
                <th className="py-2 pr-4">Season total</th>
                <th className="py-2 pr-4">CotM</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="py-3 text-gray-500" colSpan={7}>
                    No active captains.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={String(row.captainId)} className="border-t border-gray-200 dark:border-gray-700">
                    <td className="py-2 pr-4">{String(row.monthPlace)}</td>
                    <td className="py-2 pr-4">{String(row.name ?? '')}</td>
                    <td className="py-2 pr-4">{String(row.zone ?? '—')}</td>
                    <td className="py-2 pr-4">{formatShare(row.share)}</td>
                    <td className="py-2 pr-4">{String(row.monthScore)}</td>
                    <td className="py-2 pr-4">{String(row.seasonTotal)}</td>
                    <td className="py-2 pr-4">
                      {row.cotmPlace ? `Place ${row.cotmPlace} · +${row.cotmPoints}` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
