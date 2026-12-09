import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Download, Loader, Users } from 'lucide-react'
import {
  listAdminProgramMembers,
  type AdminProgramMember,
} from '../../api/admin/programs'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import AdminMobileCard, { AdminMobileCardRow } from '../../components/admin/AdminMobileCard'
import AdminResponsiveData from '../../components/admin/AdminResponsiveData'
import { formatKsh } from '../../content/programs'

function csvEscape(value: unknown) {
  const text = value == null ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function exportCsv(programName: string, rows: AdminProgramMember[]) {
  const header = ['Name', 'Email', 'Phone', 'WhatsApp', 'Amount', 'Batch', 'Enrolled', 'Finder']
  const lines = rows.map((m) =>
    [
      m.name,
      m.email,
      m.phone,
      m.whatsapp,
      m.amount,
      m.batchName || m.batchId,
      new Date(m.enrolledAt).toISOString(),
      m.finder.map((f) => `${f.label}: ${f.value}`).join('; '),
    ]
      .map(csvEscape)
      .join(',')
  )
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `trfc-${programName.replace(/\s+/g, '-').toLowerCase()}-members-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function finderPreview(member: AdminProgramMember) {
  if (!member.finder.length) return '—'
  return member.finder
    .slice(0, 3)
    .map((f) => `${f.label}: ${f.value}`)
    .join(' · ')
}

export default function AdminProgramMembers() {
  const { id = '' } = useParams()
  const [searchParams] = useSearchParams()
  const batchFilter = searchParams.get('batch') || undefined
  const [programName, setProgramName] = useState('')
  const [members, setMembers] = useState<AdminProgramMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    setError('')
    listAdminProgramMembers(id, { batch: batchFilter })
      .then((data) => {
        if (cancelled) return
        setProgramName(data.program.name)
        setMembers(Array.isArray(data.members) ? data.members : [])
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.response?.data?.error || 'Failed to load members')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id, batchFilter])

  return (
    <div>
      <AdminPageHeader
        title={programName ? `${programName} members` : 'Program members'}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/admin/programs/${id}`}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              <ArrowLeft size={16} /> Program
            </Link>
            <button
              type="button"
              onClick={() => exportCsv(programName || 'program', members)}
              disabled={members.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
            >
              <Download size={16} /> Export CSV
            </button>
            <Users size={28} className="text-primary dark:text-primary-dark hidden sm:block" />
          </div>
        }
      />

      <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
        Active enrollments for this program
        {batchFilter ? ' (filtered to one batch)' : ''}. Finder lines come from answers stored when they paid or
        joined.
      </p>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 flex gap-3 mb-6">
          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0" />
          <p className="text-red-700 dark:text-red-400">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      ) : (
        <AdminResponsiveData
          isEmpty={members.length === 0}
          empty={
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-12 text-center">
              <p className="text-gray-600 dark:text-gray-400 text-lg">No active members yet</p>
            </div>
          }
          desktop={
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-100 dark:bg-gray-700 border-b border-gray-200 dark:border-gray-600">
                <tr>
                  {['Member', 'Contact', 'Amount', 'Batch', 'Finder', 'Enrolled'].map((h) => (
                    <th key={h} className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr
                    key={m.userId}
                    className="border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 text-gray-900 dark:text-gray-100"
                  >
                    <td className="px-6 py-4 font-semibold">{m.name || '—'}</td>
                    <td className="px-6 py-4 text-sm">
                      <div>{m.email || '—'}</div>
                      <div className="text-gray-500 dark:text-gray-400">{m.phone || '—'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {m.amount > 0 ? formatKsh(m.amount) : 'Free'}
                    </td>
                    <td className="px-6 py-4">{m.batchName || '—'}</td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-300 max-w-xs">
                      {finderPreview(m)}
                    </td>
                    <td className="px-6 py-4 text-sm whitespace-nowrap">
                      {new Date(m.enrolledAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
          mobile={members.map((m) => (
            <AdminMobileCard key={m.userId}>
              <p className="font-semibold text-gray-900 dark:text-white">{m.name || '—'}</p>
              <AdminMobileCardRow label="Email" value={m.email || '—'} />
              <AdminMobileCardRow label="Phone" value={m.phone || '—'} />
              <AdminMobileCardRow label="Amount" value={m.amount > 0 ? formatKsh(m.amount) : 'Free'} />
              <AdminMobileCardRow label="Batch" value={m.batchName || '—'} />
              <AdminMobileCardRow label="Finder" value={finderPreview(m)} />
              <AdminMobileCardRow label="Enrolled" value={new Date(m.enrolledAt).toLocaleString()} />
            </AdminMobileCard>
          ))}
        />
      )}
    </div>
  )
}
