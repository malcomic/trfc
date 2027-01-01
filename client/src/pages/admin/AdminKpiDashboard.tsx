import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Download, Loader } from 'lucide-react'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import { downloadCsv } from '../../utils/csv'
import {
  closeCoachKpiMonth,
  closeKpiMonth,
  getCoachKpiMonth,
  getCoachKpiSplit,
  getKpiCaptainBoard,
  getKpiCaptainTable,
  getKpiMonth,
  getKpiSplit,
  reopenCoachKpiMonth,
  reopenKpiMonth,
  saveCoachKpiTargets,
  saveKpiAdSpend,
  saveKpiTargets,
  saveKpiWhatsappSize,
  type CoachKpiMonthView,
  type CoachKpiRow,
  type CoachKpiSplitView,
  type KpiCaptainBoardView,
  type KpiCaptainTableView,
  type KpiColour,
  type KpiMonthView,
  type KpiPaidEventRow,
  type KpiRow,
  type KpiSplitView,
} from '../../api/admin/kpi'

const KPI_START_MONTH = '2026-12'
const COACH_KPI_START_MONTH = '2027-01'

function nairobiMonthKey(now = new Date()) {
  const month = now.toLocaleString('en-CA', { timeZone: 'Africa/Nairobi' }).slice(0, 7)
  return month < KPI_START_MONTH ? KPI_START_MONTH : month
}

function formatValue(row: KpiRow | CoachKpiRow, value: number | null, noData: boolean) {
  if (noData || value == null) return 'No data yet'
  if (row.unit === 'kes') return `KES ${Math.round(value).toLocaleString()}`
  if (row.unit === 'percent') return `${value}%`
  if (row.key === 'captains_100plus' && 'activeCaptains' in row && row.activeCaptains != null) {
    return `${value} of ${row.activeCaptains}`
  }
  if ((row.key === 'sundayHeld' || row.key === 'weeks3Posts') && 'started' in row && row.started != null) {
    return `${row.held ?? value} of ${row.started}`
  }
  if (row.key === 'placesUsed' && 'limit' in row && row.limit != null) {
    return `${row.used ?? value} of ${row.limit}`
  }
  return value.toLocaleString()
}

function coachTargetKey(metric: string) {
  return `coach_${metric.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`
}

function colourClass(colour: KpiColour | null) {
  if (colour === 'red') return 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
  if (colour === 'yellow') return 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100'
  if (colour === 'green') return 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
  return 'border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white'
}

function targetText(row: Pick<KpiRow, 'unit' | 'floor' | 'realistic' | 'stretch'>) {
  const parts = [
    row.floor != null ? `Floor ${row.unit === 'kes' ? `KES ${row.floor.toLocaleString()}` : row.unit === 'percent' ? `${row.floor}%` : row.floor}` : null,
    row.realistic != null
      ? `Realistic ${row.unit === 'kes' ? `KES ${row.realistic.toLocaleString()}` : row.unit === 'percent' ? `${row.realistic}%` : row.realistic}`
      : null,
    row.stretch != null
      ? `Stretch ${row.unit === 'kes' ? `KES ${row.stretch.toLocaleString()}` : row.unit === 'percent' ? `${row.stretch}%` : row.stretch}`
      : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'No target set'
}

function previousText(row: KpiRow | CoachKpiRow, previousMonth: string | null) {
  if (!previousMonth) return 'Previous month —'
  if (row.previousNoData) return `Previous month: No data yet`
  if (row.previousActual == null) return 'Previous month —'
  return `Previous month: ${formatValue(row, row.previousActual, false)}`
}

function csvValue(row: KpiRow | CoachKpiRow) {
  if (row.noData || row.actual == null) return 'No data yet'
  const extra = row as CoachKpiRow
  if ((row.key === 'sundayHeld' || row.key === 'weeks3Posts') && extra.started != null) {
    return `${extra.held ?? row.actual} of ${extra.started}`
  }
  if (row.key === 'placesUsed' && extra.limit != null) return `${extra.used ?? row.actual} of ${extra.limit}`
  return row.actual
}

function CoachKpiCard({
  row,
  previousMonth,
  onOpen,
}: {
  row: CoachKpiRow
  previousMonth: string | null
  onOpen: (row: CoachKpiRow) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className={`rounded-xl border p-4 text-left ${colourClass(row.colour)}`}
    >
      <p className="text-sm font-semibold">{row.label}</p>
      <p className="mt-2 text-2xl font-bold">{formatValue(row, row.actual, row.noData)}</p>
      <p className="mt-2 text-sm opacity-80">{previousText(row, previousMonth)}</p>
      <p className="mt-1 text-xs opacity-80">{targetText(row)}</p>
    </button>
  )
}

function KpiCard({
  row,
  previousMonth,
  onOpen,
}: {
  row: KpiRow
  previousMonth: string | null
  onOpen?: (row: KpiRow) => void
}) {
  const body = (
    <>
      <p className="text-sm font-semibold">{row.label}</p>
      <p className="mt-2 text-2xl font-bold">{formatValue(row, row.actual, row.noData)}</p>
      <p className="mt-2 text-sm opacity-80">{previousText(row, previousMonth)}</p>
      <p className="mt-1 text-xs opacity-80">{targetText(row)}</p>
    </>
  )
  if (!onOpen) {
    return <div className={`rounded-xl border p-4 text-left ${colourClass(row.colour)}`}>{body}</div>
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className={`rounded-xl border p-4 text-left ${colourClass(row.colour)}`}
    >
      {body}
    </button>
  )
}

function MetricTable({
  title,
  rows,
  previousMonth,
  onOpen,
  exportName,
}: {
  title: string
  rows: Array<KpiRow | CoachKpiRow>
  previousMonth: string | null
  onOpen?: (row: KpiRow | CoachKpiRow) => void
  exportName: string
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
          onClick={() =>
            downloadCsv(
              exportName,
              rows.map((row) => ({
                Metric: row.label,
                Kind: row.kind,
                Actual: csvValue(row),
                Previous: row.previousNoData ? 'No data yet' : row.previousActual ?? '',
                Floor: row.floor ?? '',
                Realistic: row.realistic ?? '',
                Stretch: row.stretch ?? '',
              }))
            )
          }
        >
          <Download size={16} /> CSV
        </button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left dark:bg-gray-900">
            <tr>
              <th className="px-3 py-2">Metric</th>
              <th className="px-3 py-2">This month</th>
              <th className="px-3 py-2">Previous</th>
              <th className="px-3 py-2">Targets</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-3 py-2">
                  {onOpen ? (
                    <button type="button" className="font-semibold text-left" onClick={() => onOpen(row)}>
                      {row.label}
                    </button>
                  ) : (
                    <div className="font-semibold">{row.label}</div>
                  )}
                  <div className="text-xs text-gray-500">{row.kind === 'stock' ? 'Month-end stock' : 'This month'}</div>
                </td>
                <td className={`px-3 py-2 ${row.colour ? colourClass(row.colour) : ''}`}>{formatValue(row, row.actual, row.noData)}</td>
                <td className="px-3 py-2">{previousMonth ? formatValue(row, row.previousActual, row.previousNoData) : '—'}</td>
                <td className="px-3 py-2">{targetText(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function AdminKpiDashboard() {
  const [month, setMonth] = useState(nairobiMonthKey())
  const [tab, setTab] = useState<'captains' | 'coaches'>('captains')
  const [view, setView] = useState<KpiMonthView | null>(null)
  const [captainTable, setCaptainTable] = useState<KpiCaptainTableView | null>(null)
  const [captainTableError, setCaptainTableError] = useState('')
  const [selectedCaptain, setSelectedCaptain] = useState<string | null>(null)
  const [captainBoard, setCaptainBoard] = useState<KpiCaptainBoardView | null>(null)
  const [captainBoardError, setCaptainBoardError] = useState('')
  const [coachView, setCoachView] = useState<CoachKpiMonthView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState('')
  const [split, setSplit] = useState<KpiSplitView | null>(null)
  const [coachSplit, setCoachSplit] = useState<CoachKpiSplitView | null>(null)
  const [splitLabel, setSplitLabel] = useState('')
  const [adSpend, setAdSpend] = useState('')
  const [whatsappDrafts, setWhatsappDrafts] = useState<Record<string, string>>({})
  const [targetDrafts, setTargetDrafts] = useState<Record<string, { floor: string; realistic: string; stretch: string }>>({})
  const [coachTargetDrafts, setCoachTargetDrafts] = useState<Record<string, { floor: string; realistic: string; stretch: string }>>({})

  const load = (nextMonth: string) => {
    setLoading(true)
    setError('')
    if (tab === 'coaches') {
      setCoachSplit(null)
      setSelectedCaptain(null)
      setCaptainBoard(null)
      if (nextMonth < COACH_KPI_START_MONTH) {
        setCoachView(null)
        setLoading(false)
        return
      }
      getCoachKpiMonth(nextMonth)
        .then((data) => {
          setCoachView(data)
          const targets: Record<string, { floor: string; realistic: string; stretch: string }> = {}
          ;[...data.headlines, ...data.stock, ...data.metrics, ...data.care, ...data.group].forEach((row) => {
            targets[row.key] = {
              floor: row.floor == null ? '' : String(row.floor),
              realistic: row.realistic == null ? '' : String(row.realistic),
              stretch: row.stretch == null ? '' : String(row.stretch),
            }
          })
          setCoachTargetDrafts(targets)
        })
        .catch((err: any) => {
          setCoachView(null)
          setError(err.response?.data?.error || 'Failed to load the coaches KPI dashboard')
        })
        .finally(() => setLoading(false))
      return
    }
    setCaptainTable(null)
    setCaptainTableError('')
    getKpiCaptainTable(nextMonth)
      .then((data) => {
        setCaptainTable(data)
      })
      .catch((err: any) => {
        setCaptainTable(null)
        setCaptainTableError(err.response?.data?.error || 'Failed to load the captain KPI table')
      })
    getKpiMonth(nextMonth)
      .then((data) => {
        setView(data)
        setAdSpend(data.manual.adSpend == null ? '' : String(data.manual.adSpend))
        const drafts: Record<string, string> = {}
        data.whatsapp.forEach((row) => {
          drafts[row.captainId] = row.headcount == null ? '' : String(row.headcount)
        })
        setWhatsappDrafts(drafts)
        const targets: Record<string, { floor: string; realistic: string; stretch: string }> = {}
        ;[...data.headlines, ...data.stock, ...data.metrics, ...data.care, data.retention].forEach((row) => {
          targets[row.key] = {
            floor: row.floor == null ? '' : String(row.floor),
            realistic: row.realistic == null ? '' : String(row.realistic),
            stretch: row.stretch == null ? '' : String(row.stretch),
          }
        })
        setTargetDrafts(targets)
      })
      .catch((err: any) => {
        setView(null)
        setError(err.response?.data?.error || 'Failed to load the KPI dashboard')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load(month)
  }, [month, tab])

  useEffect(() => {
    if (tab !== 'captains' || !selectedCaptain) {
      setCaptainBoard(null)
      setCaptainBoardError('')
      return
    }
    setCaptainBoardError('')
    getKpiCaptainBoard(month, selectedCaptain)
      .then((data) => setCaptainBoard(data))
      .catch((err: any) => {
        setCaptainBoard(null)
        setCaptainBoardError(err.response?.data?.error || 'Failed to load the captain KPI board')
      })
  }, [month, tab, selectedCaptain])

  const editableRows = useMemo(() => {
    if (!view) return []
    return [...view.headlines, ...view.stock, ...view.metrics, ...view.care, view.retention]
  }, [view])

  const coachEditableRows = useMemo(() => {
    if (!coachView) return []
    return [...coachView.headlines, ...coachView.stock, ...coachView.metrics, ...coachView.care, ...coachView.group]
  }, [coachView])

  const openSplit = async (row: KpiRow) => {
    try {
      const data = await getKpiSplit(month, row.key)
      setSplit(data)
      setSplitLabel(row.label)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load the split')
    }
  }

  const openCoachSplit = async (row: KpiRow | CoachKpiRow) => {
    try {
      const data = await getCoachKpiSplit(month, row.key)
      setCoachSplit(data)
      setSplitLabel(row.label)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load the split')
    }
  }

  const saveCoachTargets = async () => {
    if (!coachView) return
    setSaving('coach-targets')
    try {
      await saveCoachKpiTargets(
        month,
        coachEditableRows.map((row) => ({
          metricKey: coachTargetKey(row.key),
          floor: coachTargetDrafts[row.key]?.floor === '' ? null : Number(coachTargetDrafts[row.key]?.floor),
          realistic: coachTargetDrafts[row.key]?.realistic === '' ? null : Number(coachTargetDrafts[row.key]?.realistic),
          stretch: coachTargetDrafts[row.key]?.stretch === '' ? null : Number(coachTargetDrafts[row.key]?.stretch),
        }))
      )
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save coaches targets')
    } finally {
      setSaving('')
    }
  }

  const closed = view?.close?.status === 'closed'
  const coachClosed = coachView?.close?.status === 'closed'

  const closeCoachMonth = async () => {
    setSaving('coach-close')
    setError('')
    try {
      await closeCoachKpiMonth(month)
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to close the coaches KPI month')
    } finally {
      setSaving('')
    }
  }

  const reopenCoachMonth = async () => {
    setSaving('coach-reopen')
    setError('')
    try {
      await reopenCoachKpiMonth(month)
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reopen the coaches KPI month')
    } finally {
      setSaving('')
    }
  }

  const closeMonth = async () => {
    setSaving('close')
    setError('')
    try {
      await closeKpiMonth(month)
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to close the KPI month')
    } finally {
      setSaving('')
    }
  }

  const reopenMonth = async () => {
    setSaving('reopen')
    setError('')
    try {
      await reopenKpiMonth(month)
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reopen the KPI month')
    } finally {
      setSaving('')
    }
  }

  const saveTargets = async () => {
    if (!view) return
    setSaving('targets')
    try {
      await saveKpiTargets(
        month,
        editableRows.map((row) => ({
          metricKey: row.key,
          floor: targetDrafts[row.key]?.floor === '' ? null : Number(targetDrafts[row.key]?.floor),
          realistic: targetDrafts[row.key]?.realistic === '' ? null : Number(targetDrafts[row.key]?.realistic),
          stretch: targetDrafts[row.key]?.stretch === '' ? null : Number(targetDrafts[row.key]?.stretch),
        }))
      )
      load(month)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save targets')
    } finally {
      setSaving('')
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="KPI dashboard"
        subtitle="Monthly goals from December 2026. Flow numbers are this month. Stock numbers are the totals at month end."
      />

      <div className="mb-6 flex gap-2">
        <button
          type="button"
          className={`rounded-lg px-3 py-2 text-sm ${tab === 'captains' ? 'bg-gray-900 text-white' : 'border border-gray-300 dark:border-gray-600'}`}
          onClick={() => setTab('captains')}
        >
          Captains
        </button>
        <button
          type="button"
          className={`rounded-lg px-3 py-2 text-sm ${tab === 'coaches' ? 'bg-gray-900 text-white' : 'border border-gray-300 dark:border-gray-600'}`}
          onClick={() => setTab('coaches')}
        >
          Coaches
        </button>
      </div>

      <label className="mb-6 block text-sm">
        <span className="mb-1 block font-semibold">Month</span>
        <input
          type="month"
          min={KPI_START_MONTH}
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-900"
          value={month}
          onChange={(e) => setMonth(e.target.value < KPI_START_MONTH ? KPI_START_MONTH : e.target.value)}
        />
      </label>

      {tab === 'coaches' && month >= COACH_KPI_START_MONTH && coachView?.close && (
        <section className="mb-6 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold">
              Status: {coachView.close.status === 'closed' ? 'Closed' : 'Open'}
            </p>
            {coachView.close.status === 'closed' ? (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Closed{coachView.close.closedByName ? ` by ${coachView.close.closedByName}` : ''}
                  {coachView.close.closedAt ? ` on ${new Date(coachView.close.closedAt).toLocaleString()}` : ''}
                </p>
                <button
                  type="button"
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                  onClick={reopenCoachMonth}
                >
                  {saving === 'coach-reopen' ? 'Reopening…' : 'Reopen month'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                  disabled={!coachView.close.canClose || saving === 'coach-close'}
                  onClick={closeCoachMonth}
                >
                  {saving === 'coach-close' ? 'Closing…' : 'Close month'}
                </button>
                {coachView.close.closeBlockReason && (
                  <p className="text-sm text-gray-600 dark:text-gray-300">{coachView.close.closeBlockReason}</p>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {tab === 'captains' && !selectedCaptain && view?.close && (
        <section className="mb-6 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold">
              Status: {view.close.status === 'closed' ? 'Closed' : 'Open'}
            </p>
            {view.close.status === 'closed' ? (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Closed{view.close.closedByName ? ` by ${view.close.closedByName}` : ''}
                  {view.close.closedAt ? ` on ${new Date(view.close.closedAt).toLocaleString()}` : ''}
                </p>
                <button
                  type="button"
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                  onClick={reopenMonth}
                >
                  {saving === 'reopen' ? 'Reopening…' : 'Reopen month'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                  disabled={!view.close.canClose || saving === 'close'}
                  onClick={closeMonth}
                >
                  {saving === 'close' ? 'Closing…' : 'Close month'}
                </button>
                {view.close.closeBlockReason && (
                  <p className="text-sm text-gray-600 dark:text-gray-300">{view.close.closeBlockReason}</p>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {error && (
        <div className="mb-6 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle size={18} /> {error}
        </div>
      )}

      {tab === 'coaches' && month < COACH_KPI_START_MONTH ? (
        <div className="rounded-xl border border-gray-200 p-6 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
          Coaches KPI counting starts in January 2027.
        </div>
      ) : loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader className="animate-spin text-gray-400" />
        </div>
      ) : tab === 'coaches' && coachView ? (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">This month</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {coachView.headlines.map((row) => (
                <CoachKpiCard key={row.key} row={row} previousMonth={coachView.previousMonth} onOpen={openCoachSplit} />
              ))}
            </div>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Month-end totals</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {coachView.stock.map((row) => (
                <CoachKpiCard key={row.key} row={row} previousMonth={coachView.previousMonth} onOpen={openCoachSplit} />
              ))}
            </div>
          </section>
          <MetricTable
            title="Care and progress"
            rows={coachView.metrics}
            previousMonth={coachView.previousMonth}
            onOpen={openCoachSplit}
            exportName={`kpi-coaches-metrics-${month}`}
          />
          <MetricTable
            title="Coach work"
            rows={coachView.care}
            previousMonth={coachView.previousMonth}
            onOpen={openCoachSplit}
            exportName={`kpi-coaches-care-${month}`}
          />
          <MetricTable
            title="Group, sessions, and fill"
            rows={coachView.group}
            previousMonth={coachView.previousMonth}
            onOpen={openCoachSplit}
            exportName={`kpi-coaches-group-${month}`}
          />
          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Places used</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-coaches-places-${month}`,
                    coachView.places.map((row) => ({
                      Coach: row.name,
                      Used: row.used,
                      Limit: row.limit,
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            {coachView.places.length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">No assigned coaches this month.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left dark:bg-gray-900">
                    <tr>
                      <th className="px-3 py-2">Coach</th>
                      <th className="px-3 py-2">Places used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coachView.places.map((row) => (
                      <tr key={row.coachId} className="border-t border-gray-200 dark:border-gray-700">
                        <td className="px-3 py-2 font-semibold">{row.name}</td>
                        <td className="px-3 py-2">
                          {row.used} of {row.limit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {coachSplit && (
            <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{splitLabel} by coach and program</h2>
                <button type="button" className="text-sm underline" onClick={() => setCoachSplit(null)}>
                  Close
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <SplitTable title="Coaches" rows={coachSplit.coaches} exportName={`kpi-coaches-split-coaches-${month}`} />
                <SplitTable title="Programs" rows={coachSplit.programs} exportName={`kpi-coaches-split-programs-${month}`} />
              </div>
            </section>
          )}

          <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Targets</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr>
                    <th className="px-2 py-2 text-left">Metric</th>
                    <th className="px-2 py-2 text-left">Floor</th>
                    <th className="px-2 py-2 text-left">Realistic</th>
                    <th className="px-2 py-2 text-left">Stretch</th>
                  </tr>
                </thead>
                <tbody>
                  {coachEditableRows.map((row) => (
                    <tr key={row.key} className="border-t border-gray-200 dark:border-gray-700">
                      <td className="px-2 py-2">{row.label}</td>
                      {(['floor', 'realistic', 'stretch'] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input
                            type="number"
                            className="w-28 rounded border border-gray-300 px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
                            value={coachTargetDrafts[row.key]?.[field] ?? ''}
                            disabled={coachClosed}
                            onChange={(e) =>
                              setCoachTargetDrafts((prev) => ({
                                ...prev,
                                [row.key]: { ...prev[row.key], [field]: e.target.value },
                              }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="mt-4 rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
              disabled={coachClosed || saving === 'coach-targets'}
              onClick={saveCoachTargets}
            >
              {saving === 'coach-targets' ? 'Saving…' : 'Save targets'}
            </button>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Change log</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-coaches-changes-${month}`,
                    coachView.changes.map((row) => ({
                      When: row.createdAt,
                      Who: row.changedByName ?? '',
                      Field: row.field,
                      Old: row.oldValue ?? '',
                      New: row.newValue ?? '',
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            {coachView.changes.length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">No typed or edited coaches targets this month.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {coachView.changes.map((row) => (
                  <li key={row.id} className="rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
                    {row.changedByName || 'Admin'} changed {row.field} from {row.oldValue ?? 'empty'} to {row.newValue ?? 'empty'}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : tab === 'captains' && selectedCaptain ? (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
              onClick={() => {
                setSelectedCaptain(null)
                setCaptainBoard(null)
                setCaptainBoardError('')
              }}
            >
              Back to all captains
            </button>
            {captainBoard && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(`kpi-captain-${selectedCaptain}-${month}`, [
                    ...captainBoard.headlines,
                    ...captainBoard.stock,
                    ...captainBoard.metrics,
                    ...captainBoard.care,
                    captainBoard.retention,
                  ].map((row) => ({
                    Metric: row.label,
                    Actual: csvValue(row),
                    Previous: row.previousNoData ? 'No data yet' : row.previousActual ?? '',
                  })))
                }
              >
                <Download size={16} /> CSV
              </button>
            )}
          </div>
          {view?.close?.status === 'closed' && captainBoard && !captainBoard.frozen && (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Captain rows stay live until a later close freeze.
            </p>
          )}
          {captainBoardError ? (
            <p className="text-sm text-red-700 dark:text-red-300">{captainBoardError}</p>
          ) : !captainBoard ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">Loading captain board…</p>
          ) : (
            <>
              <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{captainBoard.name}</h2>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                  Zone: {captainBoard.zone ?? '—'} · Points:{' '}
                  {captainBoard.points == null ? '—' : captainBoard.points} · 100 line:{' '}
                  {captainBoard.reachedSafeLine == null ? '—' : captainBoard.reachedSafeLine ? 'Yes' : 'No'}
                </p>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                  WhatsApp group size:{' '}
                  {captainBoard.whatsappHeadcount == null ? 'No data yet' : captainBoard.whatsappHeadcount}
                </p>
              </section>
              <section>
                <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">This month</h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {captainBoard.headlines.map((row) => (
                    <KpiCard key={row.key} row={row} previousMonth={captainBoard.previousMonth} />
                  ))}
                </div>
              </section>
              <section>
                <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Month-end totals</h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {captainBoard.stock.map((row) => (
                    <KpiCard key={row.key} row={row} previousMonth={captainBoard.previousMonth} />
                  ))}
                </div>
              </section>
              <MetricTable
                title="All metrics"
                rows={captainBoard.metrics}
                previousMonth={captainBoard.previousMonth}
                exportName={`kpi-captain-metrics-${selectedCaptain}-${month}`}
              />
              <MetricTable
                title="Care"
                rows={captainBoard.care}
                previousMonth={captainBoard.previousMonth}
                exportName={`kpi-captain-care-${selectedCaptain}-${month}`}
              />
              <MetricTable
                title="March retention"
                rows={[captainBoard.retention]}
                previousMonth={captainBoard.previousMonth}
                exportName={`kpi-captain-retention-${selectedCaptain}-${month}`}
              />
            </>
          )}
        </div>
      ) : tab === 'captains' && view ? (
        <div className="space-y-8">
          {view.q1 && (
            <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <h2 className="mb-2 text-lg font-bold text-gray-900 dark:text-white">Q1 readiness</h2>
              <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
                {view.q1.ready
                  ? 'Every realistic Q1 target is reached. Head Coach still changes the 20% captain share by hand.'
                  : 'Not every realistic Q1 target is reached yet. Head Coach still changes the 20% captain share by hand.'}
              </p>
              <ul className="space-y-2 text-sm">
                {view.q1.rows.map((row) => (
                  <li key={row.key} className="flex justify-between gap-3">
                    <span>{row.label}</span>
                    <span>
                      {row.noData || row.actual == null
                        ? 'No data yet'
                        : `${row.actual}${row.realistic != null ? ` / ${row.realistic}` : ''} · ${
                            row.reached ? 'Reached' : 'Not reached'
                          }`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">This month</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-headlines-${month}`,
                    view.headlines.map((row) => ({
                      Metric: row.label,
                      Actual: csvValue(row),
                      Previous: row.previousActual ?? '',
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {view.headlines.map((row) => (
                <KpiCard key={row.key} row={row} previousMonth={view.previousMonth} onOpen={openSplit} />
              ))}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Each captain</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                disabled={!captainTable}
                onClick={() =>
                  captainTable &&
                  downloadCsv(
                    `kpi-captains-${month}`,
                    captainTable.captains.map((row) => ({
                      Captain: row.name,
                      Zone: row.zone ?? '',
                      Points: row.points ?? '',
                      '100 line': row.reachedSafeLine == null ? '' : row.reachedSafeLine ? 'Yes' : 'No',
                      'New free sign-ups': row.newFreeSignups,
                      'New paid memberships': row.newPaidMemberships,
                      'Saturdays 3+': row.saturday3Plus,
                      'Program sales': row.programSalesKes,
                      'Tickets sold': row.ticketsSold,
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            {view.close?.status === 'closed' && captainTable && !captainTable.frozen && (
              <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
                Captain rows stay live until a later close freeze.
              </p>
            )}
            {captainTableError ? (
              <p className="text-sm text-red-700 dark:text-red-300">{captainTableError}</p>
            ) : !captainTable ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">Loading captain numbers…</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left dark:bg-gray-900">
                    <tr>
                      <th className="px-3 py-2">Captain</th>
                      <th className="px-3 py-2">Zone</th>
                      <th className="px-3 py-2">Points</th>
                      <th className="px-3 py-2">100 line</th>
                      <th className="px-3 py-2">New free sign-ups</th>
                      <th className="px-3 py-2">New paid memberships</th>
                      <th className="px-3 py-2">Saturdays 3+</th>
                      <th className="px-3 py-2">Program sales</th>
                      <th className="px-3 py-2">Tickets sold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {captainTable.captains.map((row) => (
                      <tr key={row.captainId ?? 'none'} className="border-t border-gray-200 dark:border-gray-700">
                        <td className="px-3 py-2 font-semibold">
                          <button
                            type="button"
                            className="text-left font-semibold"
                            onClick={() => setSelectedCaptain(row.captainId ?? 'none')}
                          >
                            {row.name}
                          </button>
                        </td>
                        <td className="px-3 py-2">{row.zone ?? '—'}</td>
                        <td className="px-3 py-2">{row.points == null ? '—' : row.points}</td>
                        <td className="px-3 py-2">
                          {row.reachedSafeLine == null ? '—' : row.reachedSafeLine ? 'Yes' : 'No'}
                        </td>
                        <td className="px-3 py-2">{row.newFreeSignups}</td>
                        <td className="px-3 py-2">{row.newPaidMemberships}</td>
                        <td className="px-3 py-2">{row.saturday3Plus}</td>
                        <td className="px-3 py-2">KES {Math.round(row.programSalesKes).toLocaleString()}</td>
                        <td className="px-3 py-2">{row.ticketsSold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Month-end totals</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-stock-${month}`,
                    view.stock.map((row) => ({
                      Metric: row.label,
                      Actual: csvValue(row),
                      Previous: row.previousActual ?? '',
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {view.stock.map((row) => (
                <KpiCard key={row.key} row={row} previousMonth={view.previousMonth} onOpen={openSplit} />
              ))}
            </div>
          </section>

          <MetricTable
            title="All metrics"
            rows={view.metrics}
            previousMonth={view.previousMonth}
            onOpen={openSplit}
            exportName={`kpi-metrics-${month}`}
          />
          <MetricTable
            title="Care"
            rows={view.care}
            previousMonth={view.previousMonth}
            onOpen={openSplit}
            exportName={`kpi-care-${month}`}
          />
          <MetricTable
            title="March retention"
            rows={[view.retention]}
            previousMonth={view.previousMonth}
            onOpen={openSplit}
            exportName={`kpi-retention-${month}`}
          />

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Members scanned at each event</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-scans-${month}`,
                    view.scans.map((row) => ({ Event: row.title, Date: row.eventDate, Scanned: row.scanned }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            <EventScanTable rows={view.scans} onOpen={() => openSplit({ key: 'scans', label: 'Members scanned at each event' } as KpiRow)} />
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Paid events: tickets and profit</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-paid-events-${month}`,
                    view.paidEvents.map((row) => ({
                      Event: row.title,
                      Tickets: row.ticketsNoData ? 'No data yet' : row.ticketsSold,
                      BreakEven: row.breakEven ?? '',
                      Target: row.target ?? '',
                      Profit: row.profitNoData ? 'No data yet' : row.profit,
                      PreviousProfit: row.previousProfitNoData ? 'No data yet' : row.previousProfit,
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            <PaidEventTable
              rows={view.paidEvents}
              onOpenTickets={() => openSplit({ key: 'ticket_sales', label: 'Tickets sold' } as KpiRow)}
              onOpenProfit={() => openSplit({ key: 'paid_event_trfc_keeps', label: 'Net profit from paid events' } as KpiRow)}
            />
          </section>

          {split && (
            <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{splitLabel} by captain and zone</h2>
                <button type="button" className="text-sm underline" onClick={() => setSplit(null)}>
                  Close
                </button>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <SplitTable title="Captains" rows={split.captains} exportName={`kpi-split-captains-${month}`} />
                <SplitTable title="Zones" rows={split.zones} exportName={`kpi-split-zones-${month}`} />
              </div>
            </section>
          )}

          <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">WhatsApp group sizes</h2>
            <div className="space-y-3">
              {view.whatsapp.map((row) => (
                <div key={row.captainId} className="flex flex-wrap items-end gap-3">
                  <label className="text-sm">
                    <span className="mb-1 block font-semibold">{row.name}</span>
                    <input
                      type="number"
                      min={0}
                      className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-900"
                      value={whatsappDrafts[row.captainId] ?? ''}
                      disabled={closed}
                      onChange={(e) => setWhatsappDrafts((prev) => ({ ...prev, [row.captainId]: e.target.value }))}
                    />
                  </label>
                  <button
                    type="button"
                    className="rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                    disabled={closed}
                    onClick={async () => {
                      setSaving(row.captainId)
                      try {
                        await saveKpiWhatsappSize(month, row.captainId, Number(whatsappDrafts[row.captainId]))
                        load(month)
                      } catch (err: any) {
                        setError(err.response?.data?.error || 'Failed to save WhatsApp size')
                      } finally {
                        setSaving('')
                      }
                    }}
                  >
                    {saving === row.captainId ? 'Saving…' : 'Save'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Ad spend</h2>
            <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
              Cost per sign-up:{' '}
              {view.manual.costPerSignupNoData || view.manual.costPerSignup == null
                ? 'No data yet'
                : `KES ${view.manual.costPerSignup.toLocaleString()}`}
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-semibold">Ad spend this month</span>
                <input
                  type="number"
                  min={0}
                  className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-900"
                  value={adSpend}
                  disabled={closed}
                  onChange={(e) => setAdSpend(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                disabled={closed}
                onClick={async () => {
                  setSaving('ad')
                  try {
                    await saveKpiAdSpend(month, adSpend === '' ? null : Number(adSpend))
                    load(month)
                  } catch (err: any) {
                    setError(err.response?.data?.error || 'Failed to save ad spend')
                  } finally {
                    setSaving('')
                  }
                }}
              >
                {saving === 'ad' ? 'Saving…' : 'Save ad spend'}
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Targets</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr>
                    <th className="px-2 py-2 text-left">Metric</th>
                    <th className="px-2 py-2 text-left">Floor</th>
                    <th className="px-2 py-2 text-left">Realistic</th>
                    <th className="px-2 py-2 text-left">Stretch</th>
                  </tr>
                </thead>
                <tbody>
                  {editableRows.map((row) => (
                    <tr key={row.key} className="border-t border-gray-200 dark:border-gray-700">
                      <td className="px-2 py-2">{row.label}</td>
                      {(['floor', 'realistic', 'stretch'] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input
                            type="number"
                            className="w-28 rounded border border-gray-300 px-2 py-1 dark:border-gray-600 dark:bg-gray-900"
                            value={targetDrafts[row.key]?.[field] ?? ''}
                            disabled={closed}
                            onChange={(e) =>
                              setTargetDrafts((prev) => ({
                                ...prev,
                                [row.key]: { ...prev[row.key], [field]: e.target.value },
                              }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="mt-4 rounded-lg bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
              disabled={closed}
              onClick={saveTargets}
            >
              {saving === 'targets' ? 'Saving…' : 'Save targets'}
            </button>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Change log</h2>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600"
                onClick={() =>
                  downloadCsv(
                    `kpi-changes-${month}`,
                    view.changes.map((row) => ({
                      When: row.createdAt,
                      Who: row.changedByName ?? '',
                      Field: row.field,
                      Old: row.oldValue ?? '',
                      New: row.newValue ?? '',
                    }))
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            </div>
            {view.changes.length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">No typed or edited numbers this month.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {view.changes.map((row) => (
                  <li key={row.id} className="rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
                    {row.changedByName || 'Admin'} changed {row.field} from {row.oldValue ?? 'empty'} to {row.newValue ?? 'empty'}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  )
}

function EventScanTable({
  rows,
  onOpen,
}: {
  rows: KpiMonthView['scans']
  onOpen: () => void
}) {
  if (rows.length === 0) return <p className="text-sm text-gray-600">No started events this month.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left dark:bg-gray-900">
          <tr>
            <th className="px-3 py-2">Event</th>
            <th className="px-3 py-2">Scanned</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.eventId} className="border-t border-gray-200 dark:border-gray-700">
              <td className="px-3 py-2">
                <button type="button" className="font-semibold" onClick={onOpen}>
                  {row.title}
                </button>
              </td>
              <td className="px-3 py-2">{row.scanned}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PaidEventTable({
  rows,
  onOpenTickets,
  onOpenProfit,
}: {
  rows: KpiPaidEventRow[]
  onOpenTickets: () => void
  onOpenProfit: () => void
}) {
  if (rows.length === 0) return <p className="text-sm text-gray-600">No paid events this month.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left dark:bg-gray-900">
          <tr>
            <th className="px-3 py-2">Event</th>
            <th className="px-3 py-2">Tickets</th>
            <th className="px-3 py-2">Break-even</th>
            <th className="px-3 py-2">Target</th>
            <th className="px-3 py-2">Profit</th>
            <th className="px-3 py-2">Previous profit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.eventId} className={`border-t border-gray-200 dark:border-gray-700 ${row.colour ? colourClass(row.colour) : ''}`}>
              <td className="px-3 py-2">
                <button type="button" className="font-semibold" onClick={onOpenTickets}>
                  {row.title}
                </button>
              </td>
              <td className="px-3 py-2">{row.ticketsNoData ? 'No data yet' : row.ticketsSold}</td>
              <td className="px-3 py-2">{row.breakEven ?? '—'}</td>
              <td className="px-3 py-2">{row.realistic ?? row.target ?? '—'}</td>
              <td className="px-3 py-2">
                <button type="button" onClick={onOpenProfit}>
                  {row.profitNoData || row.profit == null ? 'No data yet' : `KES ${Math.round(row.profit).toLocaleString()}`}
                </button>
              </td>
              <td className="px-3 py-2">
                {row.previousProfitNoData || row.previousProfit == null
                  ? 'No data yet'
                  : `KES ${Math.round(row.previousProfit).toLocaleString()}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SplitTable({
  title,
  rows,
  exportName,
}: {
  title: string
  rows: KpiSplitView['captains']
  exportName: string
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <button
          type="button"
          className="text-sm underline"
          onClick={() => downloadCsv(exportName, rows.map((row) => ({ Name: row.name, Value: row.value })))}
        >
          CSV
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-600">No split for this number.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.map((row) => (
            <li key={`${row.id ?? 'none'}-${row.name}`} className="flex justify-between gap-3">
              <span>{row.name}</span>
              <span>{row.value.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
