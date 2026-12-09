import { useEffect, useState } from 'react'
import { AlertCircle, Loader, BarChart3 } from 'lucide-react'
import {
  getAdminFinderFunnel,
  type FinderFunnelFilters,
  type FinderFunnelReport,
} from '../../api/finderFunnel'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import AdminMobileCard, { AdminMobileCardRow } from '../../components/admin/AdminMobileCard'
import AdminResponsiveData from '../../components/admin/AdminResponsiveData'
import FinderFunnelChart from '../../components/charts/FinderFunnelChart'

const selectClass =
  'w-full sm:w-auto px-4 py-2 min-h-[44px] border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white'

const GOAL_OPTIONS = [
  { value: 'lose_fat', label: 'Lose fat' },
  { value: 'build_muscle', label: 'Build muscle' },
  { value: 'get_stronger', label: 'Get stronger' },
  { value: 'start_running', label: 'Start running' },
  { value: 'longer_race', label: 'Longer race' },
  { value: 'hike', label: 'Hike' },
]

function phaseLabel(phase: string | null) {
  if (phase === 'getting_started') return 'Getting started'
  if (phase === 'your_goal') return 'Your goal'
  if (phase === 'your_plan') return 'Your plan'
  return '—'
}

function abandonRate(views: number, abandons: number) {
  if (views <= 0) return abandons > 0 ? '—' : '0%'
  return `${Math.round((abandons / views) * 100)}%`
}

export default function AdminFinderFunnel() {
  const [filters, setFilters] = useState<FinderFunnelFilters>({})
  const [report, setReport] = useState<FinderFunnelReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    getAdminFinderFunnel(filters)
      .then((data) => {
        if (!cancelled) setReport(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err?.response?.data?.error || 'Failed to load finder funnel')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [filters])

  const setFilter = (key: keyof FinderFunnelFilters, value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value || undefined }))

  const steps = report?.steps ?? []

  return (
    <div>
      <AdminPageHeader
        title="Finder funnel"
        actions={<BarChart3 size={28} className="text-primary dark:text-primary-dark hidden sm:block" />}
      />

      <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
        Anonymous step traffic for Find My Program. Unpaid quiz answers are not stored — use this page to see where
        people drop. Reminder emails for people who reached Offer are on Finder leads.
      </p>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 flex gap-3 mb-6">
          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0" />
          <p className="text-red-700 dark:text-red-400">{error}</p>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          type="date"
          aria-label="From date"
          value={filters.from ?? ''}
          onChange={(e) => setFilter('from', e.target.value)}
          className={selectClass}
        />
        <input
          type="date"
          aria-label="To date"
          value={filters.to ?? ''}
          onChange={(e) => setFilter('to', e.target.value)}
          className={selectClass}
        />
        <select
          value={filters.goal ?? ''}
          onChange={(e) => setFilter('goal', e.target.value)}
          className={selectClass}
        >
          <option value="">All goals</option>
          {GOAL_OPTIONS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        <select
          value={filters.sex ?? ''}
          onChange={(e) => setFilter('sex', e.target.value)}
          className={selectClass}
        >
          <option value="">All groups</option>
          <option value="women">Women</option>
          <option value="men">Men</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 mb-6">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">Milestone sessions</h2>
            <FinderFunnelChart data={report?.milestones ?? []} />
          </div>

          <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">
            Steps by abandon count
          </h2>
          <AdminResponsiveData
            isEmpty={steps.length === 0}
            empty={
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-12 text-center">
                <p className="text-gray-600 dark:text-gray-400 text-lg">No funnel events yet</p>
              </div>
            }
            desktop={
              <table className="w-full min-w-[700px]">
                <thead className="bg-gray-100 dark:bg-gray-700 border-b border-gray-200 dark:border-gray-600">
                  <tr>
                    {['Step', 'Phase', 'Views', 'Abandons', 'Abandon rate'].map((h) => (
                      <th
                        key={h}
                        className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {steps.map((row) => (
                    <tr
                      key={row.stepId}
                      className="border-b border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100"
                    >
                      <td className="px-6 py-4 font-semibold">{row.stepId}</td>
                      <td className="px-6 py-4">{phaseLabel(row.phase)}</td>
                      <td className="px-6 py-4">{row.views}</td>
                      <td className="px-6 py-4">{row.abandons}</td>
                      <td className="px-6 py-4">{abandonRate(row.views, row.abandons)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
            mobile={steps.map((row) => (
              <AdminMobileCard key={row.stepId}>
                <p className="font-semibold text-gray-900 dark:text-white">{row.stepId}</p>
                <AdminMobileCardRow label="Phase" value={phaseLabel(row.phase)} />
                <AdminMobileCardRow label="Views" value={String(row.views)} />
                <AdminMobileCardRow label="Abandons" value={String(row.abandons)} />
                <AdminMobileCardRow
                  label="Abandon rate"
                  value={abandonRate(row.views, row.abandons)}
                />
              </AdminMobileCard>
            ))}
          />
        </>
      )}
    </div>
  )
}
