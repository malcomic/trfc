import { useEffect, useState } from 'react'
import { AlertCircle, Download, Loader, Mail } from 'lucide-react'
import {
  getAdminFinderLeads,
  type AdminFinderLead,
  type AdminFinderLeadFilters,
} from '../../api/finderLeads'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import AdminMobileCard, { AdminMobileCardRow } from '../../components/admin/AdminMobileCard'
import AdminResponsiveData from '../../components/admin/AdminResponsiveData'
import { coreProgramName } from '../../content/programs'

const selectClass =
  'w-full sm:w-auto px-4 py-2 min-h-[44px] border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white'

function leadStatus(lead: AdminFinderLead): 'converted' | 'unsubscribed' | 'open' {
  if (lead.converted_at) return 'converted'
  if (lead.unsubscribed_at) return 'unsubscribed'
  return 'open'
}

function statusColor(status: ReturnType<typeof leadStatus>) {
  switch (status) {
    case 'converted':
      return 'text-green-600 dark:text-green-400'
    case 'unsubscribed':
      return 'text-gray-500 dark:text-gray-400'
    default:
      return 'text-yellow-600 dark:text-yellow-400'
  }
}

function csvEscape(value: unknown) {
  const text = value == null ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function exportCsv(rows: AdminFinderLead[]) {
  const header = [
    'Created',
    'Email',
    'Name',
    'Program',
    'Last seen',
    'Reminders',
    'Last reminded',
    'Status',
    'Converted at',
    'Unsubscribed at',
  ]
  const lines = rows.map((lead) =>
    [
      new Date(lead.created_at).toISOString(),
      lead.email,
      lead.name,
      lead.program ? coreProgramName(lead.program) : '',
      new Date(lead.last_seen_at).toISOString(),
      lead.reminder_count,
      lead.last_reminded_at ? new Date(lead.last_reminded_at).toISOString() : '',
      leadStatus(lead),
      lead.converted_at ? new Date(lead.converted_at).toISOString() : '',
      lead.unsubscribed_at ? new Date(lead.unsubscribed_at).toISOString() : '',
    ]
      .map(csvEscape)
      .join(',')
  )
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `trfc-finder-leads-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function AdminFinderLeads() {
  const [leads, setLeads] = useState<AdminFinderLead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState<AdminFinderLeadFilters>({ status: 'open' })

  useEffect(() => {
    void fetchLeads()
  }, [filters])

  const fetchLeads = async () => {
    try {
      setLoading(true)
      setError('')
      const data = await getAdminFinderLeads(filters)
      setLeads(Array.isArray(data) ? data : [])
    } catch (err) {
      setError('Failed to load finder leads')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const setFilter = (key: keyof AdminFinderLeadFilters, value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value || undefined }))

  return (
    <div>
      <AdminPageHeader
        title="Finder leads"
        actions={
          <div className="flex items-center gap-3">
            <button
              onClick={() => exportCsv(leads)}
              disabled={leads.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition"
            >
              <Download size={16} /> Export CSV
            </button>
            <Mail size={28} className="text-primary dark:text-primary-dark hidden sm:block" />
          </div>
        }
      />

      <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
        People who finished Find My Program and left an email, but have not paid yet. Reminder emails go out at 24h and
        72h.
      </p>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 flex gap-3 mb-6">
          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0" />
          <div>
            <p className="text-red-700 dark:text-red-400 mb-4">{error}</p>
            <button
              onClick={() => void fetchLeads()}
              className="bg-red-600 text-white px-4 py-2 min-h-[44px] rounded hover:bg-red-700 transition"
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          value={filters.status ?? 'all'}
          onChange={(e) => setFilter('status', e.target.value)}
          className={selectClass}
        >
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="converted">Converted</option>
          <option value="unsubscribed">Unsubscribed</option>
        </select>
        <input
          type="search"
          placeholder="Search email or name"
          aria-label="Search email or name"
          value={filters.q ?? ''}
          onChange={(e) => setFilter('q', e.target.value)}
          className={selectClass}
        />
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
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      ) : (
        <AdminResponsiveData
          isEmpty={leads.length === 0}
          empty={
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-12 text-center">
              <p className="text-gray-600 dark:text-gray-400 text-lg">No finder leads yet</p>
            </div>
          }
          desktop={
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-100 dark:bg-gray-700 border-b border-gray-200 dark:border-gray-600">
                <tr>
                  {['Contact', 'Program', 'Reminders', 'Status', 'Created', 'Last seen'].map((h) => (
                    <th key={h} className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const status = leadStatus(lead)
                  return (
                    <tr
                      key={lead.id}
                      className="border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 text-gray-900 dark:text-gray-100"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold">{lead.name || '—'}</div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">{lead.email}</div>
                      </td>
                      <td className="px-6 py-4">{lead.program ? coreProgramName(lead.program) : '—'}</td>
                      <td className="px-6 py-4">
                        {lead.reminder_count}
                        {lead.last_reminded_at && (
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            Last {new Date(lead.last_reminded_at).toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className={`px-6 py-4 capitalize font-medium ${statusColor(status)}`}>{status}</td>
                      <td className="px-6 py-4 text-sm">{new Date(lead.created_at).toLocaleString()}</td>
                      <td className="px-6 py-4 text-sm">{new Date(lead.last_seen_at).toLocaleString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          }
          mobile={leads.map((lead) => {
            const status = leadStatus(lead)
            return (
              <AdminMobileCard key={lead.id}>
                <p className="font-semibold text-gray-900 dark:text-white">{lead.name || '—'}</p>
                <AdminMobileCardRow label="Email" value={lead.email} />
                <AdminMobileCardRow
                  label="Program"
                  value={lead.program ? coreProgramName(lead.program) : '—'}
                />
                <AdminMobileCardRow label="Reminders" value={String(lead.reminder_count)} />
                <AdminMobileCardRow
                  label="Status"
                  value={<span className={`capitalize font-medium ${statusColor(status)}`}>{status}</span>}
                />
                <AdminMobileCardRow label="Created" value={new Date(lead.created_at).toLocaleString()} />
                <AdminMobileCardRow label="Last seen" value={new Date(lead.last_seen_at).toLocaleString()} />
              </AdminMobileCard>
            )
          })}
        />
      )}
    </div>
  )
}
