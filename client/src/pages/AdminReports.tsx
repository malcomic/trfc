import { useEffect, useState } from 'react'
import { Loader, AlertCircle, Download, Trash2, Plus } from 'lucide-react'
import Papa from 'papaparse'
import {
  getAnalyticsSummary,
  getRevenueTimeline,
  getPaymentStats,
  getTopProducts,
  getTopEvents,
  getUserStats,
  getOrderStats,
  getRevenueByCategory,
  getUserGrowth,
  getPaymentTimeline,
  getEventAttendance,
} from '../api/analytics'
import AdminPageHeader from '../components/admin/AdminPageHeader'
import AdminMobileCard, { AdminMobileCardRow } from '../components/admin/AdminMobileCard'
import AdminResponsiveData from '../components/admin/AdminResponsiveData'
import AnalyticsDateRange, {
  DateRangeValue,
  describeDateRange,
  toAnalyticsParams,
} from '../components/admin/AnalyticsDateRange'

interface ReportMetrics {
  summary: boolean
  revenue: boolean
  payments: boolean
  products: boolean
  events: boolean
  users: boolean
  orders: boolean
  category: boolean
  userGrowth: boolean
  paymentTimeline: boolean
  attendance: boolean
}

interface ReportConfig {
  id: string
  name: string
  metrics: ReportMetrics
  dateRange: DateRangeValue
  createdAt: string
}

const DEFAULT_METRICS: ReportMetrics = {
  summary: true,
  revenue: true,
  payments: true,
  products: true,
  events: true,
  users: true,
  orders: true,
  category: false,
  userGrowth: false,
  paymentTimeline: false,
  attendance: false,
}

const METRIC_LABELS: Record<keyof ReportMetrics, string> = {
  summary: 'Summary Metrics',
  revenue: 'Revenue Timeline',
  payments: 'Payment Stats',
  products: 'Top Products',
  events: 'Top Events',
  users: 'User Stats',
  orders: 'Order Stats',
  category: 'Revenue by Category',
  userGrowth: 'User Growth',
  paymentTimeline: 'Payment Timeline',
  attendance: 'Event Attendance',
}

function normalizeMetrics(raw: Partial<ReportMetrics> | undefined): ReportMetrics {
  return { ...DEFAULT_METRICS, ...raw }
}

function normalizeDateRange(raw: any): DateRangeValue {
  if (raw && typeof raw === 'object' && raw.mode === 'custom' && raw.startDate && raw.endDate) {
    return { mode: 'custom', startDate: raw.startDate, endDate: raw.endDate }
  }
  if (raw && typeof raw === 'object' && raw.mode === 'preset' && raw.days) {
    return { mode: 'preset', days: raw.days }
  }
  if (raw === '7' || raw === '30' || raw === '90') {
    return { mode: 'preset', days: raw }
  }
  return { mode: 'preset', days: '30' }
}

export default function AdminReports() {
  const [reports, setReports] = useState<ReportConfig[]>([])
  const [selectedMetrics, setSelectedMetrics] = useState<ReportMetrics>({ ...DEFAULT_METRICS })
  const [dateRange, setDateRange] = useState<DateRangeValue>({ mode: 'preset', days: '30' })
  const [reportName, setReportName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadReports()
  }, [])

  const loadReports = () => {
    const saved = localStorage.getItem('savedReports')
    if (!saved) return
    try {
      const parsed = JSON.parse(saved) as any[]
      setReports(
        parsed.map((r) => ({
          id: r.id,
          name: r.name,
          metrics: normalizeMetrics(r.metrics),
          dateRange: normalizeDateRange(r.dateRange),
          createdAt: r.createdAt,
        }))
      )
    } catch {
      setReports([])
    }
  }

  const saveReport = () => {
    if (!reportName.trim()) {
      setError('Please enter a report name')
      return
    }

    const newReport: ReportConfig = {
      id: Date.now().toString(),
      name: reportName,
      metrics: selectedMetrics,
      dateRange,
      createdAt: new Date().toISOString(),
    }

    const updated = [...reports, newReport]
    setReports(updated)
    localStorage.setItem('savedReports', JSON.stringify(updated))
    setReportName('')
    setError('')
  }

  const generateReport = async (config?: ReportConfig) => {
    try {
      setLoading(true)
      setError('')

      const metrics = normalizeMetrics(config?.metrics || selectedMetrics)
      const range = normalizeDateRange(config?.dateRange || dateRange)
      const params = toAnalyticsParams(range)
      const reportData: Record<string, unknown> = {}

      if (metrics.summary) reportData.summary = await getAnalyticsSummary(params)
      if (metrics.revenue) reportData.revenue = await getRevenueTimeline(params)
      if (metrics.payments) reportData.payments = await getPaymentStats(params)
      if (metrics.products) reportData.products = await getTopProducts({ ...params, limit: 10 })
      if (metrics.events) reportData.events = await getTopEvents({ ...params, limit: 5 })
      if (metrics.users) reportData.users = await getUserStats(params)
      if (metrics.orders) reportData.orders = await getOrderStats(params)
      if (metrics.category) reportData.category = await getRevenueByCategory(params)
      if (metrics.userGrowth) reportData.userGrowth = await getUserGrowth(params)
      if (metrics.paymentTimeline) reportData.paymentTimeline = await getPaymentTimeline(params)
      if (metrics.attendance) reportData.attendance = await getEventAttendance(params)

      downloadCSV(reportData, config?.name || 'custom-report', range)
    } catch (err: any) {
      console.error('Error generating report:', err)
      setError('Failed to generate report')
    } finally {
      setLoading(false)
    }
  }

  const downloadCSV = (reportData: any, name: string, range: DateRangeValue) => {
    const rows: any[] = []

    rows.push([`Report: ${name}`])
    rows.push([`Generated: ${new Date().toLocaleString()}`])
    rows.push([`Date Range: ${describeDateRange(range)}`])
    rows.push([])

    if (reportData.summary) {
      rows.push(['SUMMARY METRICS'])
      Object.entries(reportData.summary).forEach(([key, value]) => {
        if (key === 'trends') return
        rows.push([key, typeof value === 'object' ? JSON.stringify(value) : value])
      })
      rows.push([])
    }

    if (reportData.revenue) {
      rows.push(['REVENUE TIMELINE'])
      rows.push(['Date', 'Revenue', 'Transactions', 'Shop', 'Tickets', 'Hire', 'Medals', 'Other'])
      reportData.revenue.forEach((row: any) => {
        rows.push([
          row.date,
          row.revenue,
          row.transactions,
          row.bySource?.shop,
          row.bySource?.tickets,
          row.bySource?.hire,
          row.bySource?.medals,
          row.bySource?.other,
        ])
      })
      rows.push([])
    }

    if (reportData.payments) {
      rows.push(['PAYMENT STATISTICS'])
      Object.entries(reportData.payments).forEach(([key, value]) => {
        if (key === 'breakdown') return
        rows.push([key, value])
      })
      rows.push([])
    }

    if (reportData.products) {
      rows.push(['TOP PRODUCTS'])
      rows.push(['Product Name', 'Revenue', 'Quantity Sold', 'Category'])
      reportData.products.forEach((p: any) => {
        rows.push([p.name, p.revenue, p.quantitySold, p.category])
      })
      rows.push([])
    }

    if (reportData.events) {
      rows.push(['TOP EVENTS'])
      rows.push(['Event Name', 'Tickets Sold', 'Capacity', 'Utilization', 'Revenue'])
      reportData.events.forEach((e: any) => {
        rows.push([e.name, e.ticketsSold, e.capacity, e.utilization, e.revenue])
      })
      rows.push([])
    }

    if (reportData.users) {
      rows.push(['USER STATISTICS'])
      Object.entries(reportData.users).forEach(([key, value]) => {
        rows.push([key, typeof value === 'object' ? JSON.stringify(value) : value])
      })
      rows.push([])
    }

    if (reportData.orders) {
      rows.push(['ORDER STATISTICS'])
      Object.entries(reportData.orders).forEach(([key, value]) => {
        rows.push([key, value])
      })
      rows.push([])
    }

    if (reportData.category) {
      rows.push(['REVENUE BY CATEGORY'])
      rows.push(['Category', 'Revenue', 'Items Sold', 'Orders'])
      reportData.category.forEach((c: any) => {
        rows.push([c.category, c.revenue, c.itemsSold, c.orders])
      })
      rows.push([])
    }

    if (reportData.userGrowth) {
      rows.push(['USER GROWTH'])
      rows.push(['Date', 'New Users', 'Cumulative'])
      reportData.userGrowth.forEach((r: any) => {
        rows.push([r.date, r.newUsers, r.cumulative])
      })
      rows.push([])
    }

    if (reportData.paymentTimeline) {
      rows.push(['PAYMENT TIMELINE'])
      rows.push(['Date', 'Total', 'Successful', 'Pending', 'Failed'])
      reportData.paymentTimeline.forEach((r: any) => {
        rows.push([r.date, r.total, r.successful, r.pending, r.failed])
      })
      rows.push([])
    }

    if (reportData.attendance) {
      rows.push(['EVENT ATTENDANCE'])
      rows.push(['Event', 'Tickets Sold', 'Capacity', 'Utilization'])
      reportData.attendance.forEach((e: any) => {
        rows.push([e.name, e.ticketsSold, e.capacity, e.utilization])
      })
      rows.push([])
    }

    const csv = Papa.unparse(rows)
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const deleteReport = (id: string) => {
    const updated = reports.filter((r) => r.id !== id)
    setReports(updated)
    localStorage.setItem('savedReports', JSON.stringify(updated))
  }

  const metricCount = Object.keys(METRIC_LABELS).length

  return (
    <div className="space-y-8">
      <AdminPageHeader title="Reports" subtitle="Create and manage custom analytics reports" />

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 flex gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
          <p className="text-red-700 dark:text-red-400">{error}</p>
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow dark:shadow-lg p-6">
        <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-white">Create New Report</h2>

        <div className="mb-6">
          <label className="block text-sm font-semibold mb-2 text-gray-900 dark:text-gray-100">Report Name</label>
          <input
            type="text"
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            placeholder="e.g., Monthly Revenue Report"
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          />
        </div>

        <div className="mb-6">
          <AnalyticsDateRange value={dateRange} onChange={setDateRange} />
        </div>

        <div className="mb-6">
          <label className="block text-sm font-semibold mb-3 text-gray-900 dark:text-gray-100">Metrics to Include</label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(METRIC_LABELS) as Array<keyof ReportMetrics>).map((key) => (
              <label
                key={key}
                className="flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedMetrics[key]}
                  onChange={(e) =>
                    setSelectedMetrics({
                      ...selectedMetrics,
                      [key]: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {METRIC_LABELS[key]}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => generateReport()}
            disabled={loading}
            className="flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-2 min-h-[44px] rounded-lg hover:bg-blue-700 transition disabled:opacity-50 w-full sm:w-auto"
          >
            {loading ? <Loader className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Generate & Download
          </button>
          <button
            onClick={saveReport}
            disabled={loading}
            className="flex items-center justify-center gap-2 bg-green-600 text-white px-6 py-2 min-h-[44px] rounded-lg hover:bg-green-700 transition disabled:opacity-50 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            Save Report Template
          </button>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-4">
          Templates are saved in this browser only.
        </p>
      </div>

      {reports.length > 0 && (
        <div>
          <h2 className="text-xl sm:text-2xl font-bold mb-6 text-gray-900 dark:text-white">Saved Report Templates</h2>
          <AdminResponsiveData
            desktop={
              <table className="w-full text-sm min-w-[560px]">
                <thead className="bg-gray-50 dark:bg-gray-700 border-b dark:border-gray-600">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">Report Name</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">Created</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">Date Range</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">Metrics</th>
                    <th className="text-right px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report.id} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{report.name}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {new Date(report.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {describeDateRange(report.dateRange)}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {Object.values(report.metrics).filter(Boolean).length}/{metricCount}
                      </td>
                      <td className="text-right px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => generateReport(report)}
                            disabled={loading}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-700 disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteReport(report.id)}
                            className="text-red-600 dark:text-red-400 hover:text-red-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
            mobile={reports.map((report) => (
              <AdminMobileCard
                key={report.id}
                footer={
                  <>
                    <button
                      onClick={() => generateReport(report)}
                      disabled={loading}
                      className="flex items-center gap-2 text-blue-600 dark:text-blue-400 disabled:opacity-50 min-h-[44px] px-3"
                    >
                      <Download className="w-4 h-4" /> Download
                    </button>
                    <button
                      onClick={() => deleteReport(report.id)}
                      className="flex items-center gap-2 text-red-600 dark:text-red-400 min-h-[44px] px-3"
                    >
                      <Trash2 className="w-4 h-4" /> Delete
                    </button>
                  </>
                }
              >
                <p className="font-semibold text-gray-900 dark:text-white">{report.name}</p>
                <AdminMobileCardRow label="Created" value={new Date(report.createdAt).toLocaleDateString()} />
                <AdminMobileCardRow label="Date range" value={describeDateRange(report.dateRange)} />
                <AdminMobileCardRow
                  label="Metrics"
                  value={`${Object.values(report.metrics).filter(Boolean).length}/${metricCount}`}
                />
              </AdminMobileCard>
            ))}
          />
        </div>
      )}
    </div>
  )
}
