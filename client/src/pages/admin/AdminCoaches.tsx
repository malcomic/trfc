import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader, X } from 'lucide-react'
import {
  listAdminCoaches,
  setCoachPrograms,
  updateCoachStatus,
  updateCoachPayoutPhone,
  type AdminCoach,
} from '../../api/admin/coaches'
import { listAdminPrograms, type AdminProgramListItem } from '../../api/admin/programs'
import {
  approveAdminCoachCommissions,
  createAdminCoachPayout,
  listAdminCoachCommissions,
  listAdminCoachPayouts,
  reverseAdminCoachCommission,
  syncAdminCoachCommissions,
  type AdminCoachCommission,
  type AdminCoachPayout,
  type CoachCommissionStatus,
} from '../../api/admin/coachPay'
import { formatDate } from '../../components/admin/reachOut/memberDisplay'

type Tab = 'assignments' | 'commissions' | 'payouts'

function formatKes(n: number) {
  return `KES ${n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

function AssignProgramsModal({
  coach,
  coaches,
  programs,
  onClose,
  onSaved,
}: {
  coach: AdminCoach
  coaches: AdminCoach[]
  programs: AdminProgramListItem[]
  onClose: () => void
  onSaved: (coach: AdminCoach) => void
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(coach.programs.map((p) => p.id)))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const ownerByProgram = useMemo(() => {
    const map = new Map<string, { userId: string; name: string }>()
    for (const c of coaches) {
      for (const p of c.programs) {
        map.set(p.id, { userId: c.userId, name: c.name })
      }
    }
    return map
  }, [coaches])

  const conflicts = useMemo(() => {
    return [...selected]
      .map((id) => {
        const owner = ownerByProgram.get(id)
        if (!owner || owner.userId === coach.userId) return null
        const program = programs.find((p) => p.id === id)
        return { programId: id, programName: program?.name ?? id, ownerName: owner.name }
      })
      .filter(Boolean) as { programId: string; programName: string; ownerName: string }[]
  }, [selected, ownerByProgram, coach.userId, programs])

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const save = async () => {
    if (conflicts.length > 0) {
      const lines = conflicts.map((c) => `• ${c.programName} (from ${c.ownerName})`).join('\n')
      const ok = window.confirm(
        `One coach per program. Reassign these programs?\n\n${lines}\n\nThe previous coach will lose access.`
      )
      if (!ok) return
    }
    try {
      setSaving(true)
      setError('')
      const updated = await setCoachPrograms(coach.userId, [...selected])
      onSaved({ ...coach, programs: updated })
      onClose()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save assignments')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-gray-900 shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
          <div>
            <h2 className="text-lg font-semibold m-0">Assign programs</h2>
            <p className="text-sm text-gray-500 m-0 mt-0.5">
              {coach.name} · one coach per program
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 min-h-[44px] min-w-[44px]" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {programs.length === 0 ? (
            <p className="text-sm text-gray-500">No programs in the catalog yet.</p>
          ) : (
            programs.map((p) => {
              const owner = ownerByProgram.get(p.id)
              const ownedElsewhere = owner && owner.userId !== coach.userId
              return (
                <label
                  key={p.id}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer"
                >
                  <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                  <span className="text-sm font-medium">{p.name}</span>
                  <span className="ml-auto text-xs text-gray-500 text-right">
                    {ownedElsewhere ? `Assigned to ${owner.name}` : p.status}
                  </span>
                </label>
              )
            })
          )}
          {error && <p className="text-sm text-red-600 m-0">{error}</p>}
        </div>
        <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 min-h-[44px] rounded-lg border font-semibold">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="px-4 min-h-[44px] rounded-lg bg-primary text-white font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AssignmentsTab({
  coaches,
  programs,
  setCoaches,
  error,
  setError,
}: {
  coaches: AdminCoach[]
  programs: AdminProgramListItem[]
  setCoaches: React.Dispatch<React.SetStateAction<AdminCoach[]>>
  error: string
  setError: (v: string) => void
}) {
  const [assigning, setAssigning] = useState<AdminCoach | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [phoneDraft, setPhoneDraft] = useState<Record<string, string>>({})

  const toggleStatus = async (coach: AdminCoach) => {
    const next = coach.status === 'active' ? 'suspended' : 'active'
    try {
      setBusyId(coach.userId)
      setError('')
      const updated = await updateCoachStatus(coach.userId, next)
      setCoaches((rows) => rows.map((c) => (c.userId === coach.userId ? { ...c, status: updated.status } : c)))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not update status')
    } finally {
      setBusyId(null)
    }
  }

  const savePhone = async (coach: AdminCoach) => {
    const value = phoneDraft[coach.userId] ?? coach.payoutPhone ?? ''
    try {
      setBusyId(coach.userId)
      setError('')
      const updated = await updateCoachPayoutPhone(coach.userId, value)
      setCoaches((rows) =>
        rows.map((c) => (c.userId === coach.userId ? { ...c, payoutPhone: updated.payoutPhone } : c))
      )
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save payout phone')
    } finally {
      setBusyId(null)
    }
  }

  if (coaches.length === 0) {
    return (
      <p className="text-sm text-gray-600 dark:text-gray-400">
        No coaches yet. Accept an application in{' '}
        <Link to="/admin/hiring" className="font-semibold text-blue-600 dark:text-blue-400">
          Hiring
        </Link>{' '}
        and wait for them to activate.
      </p>
    )
  }

  return (
    <>
      {error && <p className="text-sm text-red-600 m-0 mb-3">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800/60 text-left">
            <tr>
              <th className="px-4 py-3 font-semibold">Coach</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Programs</th>
              <th className="px-4 py-3 font-semibold">Payout phone</th>
              <th className="px-4 py-3 font-semibold">Activated</th>
              <th className="px-4 py-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {coaches.map((coach) => (
              <tr key={coach.userId} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-3">
                  <div className="font-medium">{coach.name}</div>
                  <div className="text-gray-500">{coach.email}</div>
                </td>
                <td className="px-4 py-3 capitalize">{coach.status}</td>
                <td className="px-4 py-3">
                  {coach.programs.length === 0 ? 'None' : coach.programs.map((p) => p.name).join(', ')}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2 items-center">
                    <input
                      value={phoneDraft[coach.userId] ?? coach.payoutPhone ?? ''}
                      onChange={(e) => setPhoneDraft((d) => ({ ...d, [coach.userId]: e.target.value }))}
                      placeholder="07…"
                      className="min-h-[36px] w-32 px-2 border rounded-lg bg-transparent"
                    />
                    <button
                      type="button"
                      disabled={busyId === coach.userId}
                      onClick={() => void savePhone(coach)}
                      className="px-2 min-h-[36px] rounded-lg border text-xs font-semibold disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(coach.activatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAssigning(coach)}
                      className="px-3 min-h-[40px] rounded-lg border font-semibold"
                    >
                      Assign programs
                    </button>
                    <button
                      type="button"
                      disabled={busyId === coach.userId}
                      onClick={() => void toggleStatus(coach)}
                      className="px-3 min-h-[40px] rounded-lg border font-semibold disabled:opacity-50"
                    >
                      {coach.status === 'active' ? 'Suspend' : 'Reactivate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {assigning && (
        <AssignProgramsModal
          coach={assigning}
          coaches={coaches}
          programs={programs}
          onClose={() => setAssigning(null)}
          onSaved={(updated) => {
            setCoaches((rows) => {
              return rows.map((c) => {
                if (c.userId === updated.userId) return updated
                const kept = c.programs.filter((p) => !updated.programs.some((up) => up.id === p.id))
                return kept.length === c.programs.length ? c : { ...c, programs: kept }
              })
            })
          }}
        />
      )}
    </>
  )
}

function CommissionsTab() {
  const [rows, setRows] = useState<AdminCoachCommission[]>([])
  const [status, setStatus] = useState<CoachCommissionStatus | 'all'>('pending')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = () => {
    setLoading(true)
    listAdminCoachCommissions(status === 'all' ? undefined : { status })
      .then(setRows)
      .catch(() => setError('Could not load commissions'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const approve = async () => {
    if (selected.size === 0) return
    try {
      setBusy(true)
      setError('')
      const n = await approveAdminCoachCommissions([...selected])
      setMessage(`Approved ${n}`)
      setSelected(new Set())
      load()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Approve failed')
    } finally {
      setBusy(false)
    }
  }

  const sync = async () => {
    try {
      setBusy(true)
      const result = await syncAdminCoachCommissions(90)
      setMessage(`Synced · created ${result.created}`)
      load()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Sync failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-400 m-0">
        Coaches earn 30% of paid program purchases. Approve pending rows, then pay them on the Payouts tab.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as CoachCommissionStatus | 'all')}
          className="min-h-[40px] px-3 rounded-lg border bg-transparent"
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="paid">Paid</option>
          <option value="reversed">Reversed</option>
          <option value="all">All</option>
        </select>
        <button
          type="button"
          disabled={busy || selected.size === 0}
          onClick={() => void approve()}
          className="px-3 min-h-[40px] rounded-lg bg-primary text-white font-semibold disabled:opacity-50"
        >
          Approve ({selected.size})
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void sync()}
          className="px-3 min-h-[40px] rounded-lg border font-semibold disabled:opacity-50"
        >
          Sync missing
        </button>
      </div>
      {error && <p className="text-sm text-red-600 m-0">{error}</p>}
      {message && <p className="text-sm text-green-700 dark:text-green-400 m-0">{message}</p>}
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <Loader className="animate-spin" size={18} /> Loading…
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/60 text-left">
              <tr>
                <th className="px-3 py-2" />
                <th className="px-3 py-2 font-semibold">Coach</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="px-3 py-2 font-semibold">Program</th>
                <th className="px-3 py-2 font-semibold">Base</th>
                <th className="px-3 py-2 font-semibold">Commission</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold">When</th>
                <th className="px-3 py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="px-3 py-2">
                    {r.status === 'pending' && (
                      <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    )}
                  </td>
                  <td className="px-3 py-2">{r.coachName}</td>
                  <td className="px-3 py-2">{r.memberName || '—'}</td>
                  <td className="px-3 py-2">{r.programName}</td>
                  <td className="px-3 py-2">{formatKes(r.baseAmount)}</td>
                  <td className="px-3 py-2">{formatKes(r.amount)}</td>
                  <td className="px-3 py-2 capitalize">{r.status}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                  <td className="px-3 py-2">
                    {(r.status === 'pending' || r.status === 'approved') && (
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() =>
                          void reverseAdminCoachCommission(r.id)
                            .then(load)
                            .catch((err) => setError(err.response?.data?.error || 'Reverse failed'))
                        }
                      >
                        Reverse
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-4 text-gray-500">
                    No commissions in this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function PayoutsTab({ coaches }: { coaches: AdminCoach[] }) {
  const [approved, setApproved] = useState<AdminCoachCommission[]>([])
  const [payouts, setPayouts] = useState<AdminCoachPayout[]>([])
  const [coachId, setCoachId] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [receipt, setReceipt] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = () => {
    Promise.all([listAdminCoachCommissions({ status: 'approved' }), listAdminCoachPayouts()])
      .then(([comms, pays]) => {
        setApproved(comms)
        setPayouts(pays)
      })
      .catch(() => setError('Could not load payouts'))
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    setSelected(new Set())
    const coach = coaches.find((c) => c.userId === coachId)
    setPhone(coach?.payoutPhone || '')
  }, [coachId, coaches])

  const forCoach = approved.filter((r) => !coachId || r.coachId === coachId)
  const selectedTotal = forCoach.filter((r) => selected.has(r.id)).reduce((s, r) => s + r.amount, 0)

  const pay = async () => {
    if (!coachId || selected.size === 0 || !receipt.trim()) return
    try {
      setBusy(true)
      setError('')
      const result = await createAdminCoachPayout({
        coachId,
        commissionIds: [...selected],
        mpesaReceipt: receipt.trim(),
        payoutPhone: phone.trim() || undefined,
      })
      setMessage(`Paid ${formatKes(result.amount)} · ${result.paidCount} commissions`)
      setSelected(new Set())
      setReceipt('')
      load()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Payout failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="text-lg font-semibold m-0">Record a payout</h2>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm flex flex-col gap-1">
            Coach
            <select
              value={coachId}
              onChange={(e) => setCoachId(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border bg-transparent"
            >
              <option value="">Select coach</option>
              {coaches.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm flex flex-col gap-1">
            M-Pesa receipt
            <input
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border bg-transparent"
            />
          </label>
          <label className="text-sm flex flex-col gap-1">
            Payout phone
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border bg-transparent"
            />
          </label>
          <button
            type="button"
            disabled={busy || !coachId || selected.size === 0 || !receipt.trim()}
            onClick={() => void pay()}
            className="px-4 min-h-[40px] rounded-lg bg-primary text-white font-semibold disabled:opacity-50"
          >
            Pay {selected.size > 0 ? formatKes(selectedTotal) : ''}
          </button>
        </div>
        {error && <p className="text-sm text-red-600 m-0">{error}</p>}
        {message && <p className="text-sm text-green-700 dark:text-green-400 m-0">{message}</p>}
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/60 text-left">
              <tr>
                <th className="px-3 py-2" />
                <th className="px-3 py-2 font-semibold">Coach</th>
                <th className="px-3 py-2 font-semibold">Program</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="px-3 py-2 font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {forCoach.map((r) => (
                <tr key={r.id} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      disabled={!!coachId && r.coachId !== coachId}
                      checked={selected.has(r.id)}
                      onChange={() => {
                        if (!coachId) setCoachId(r.coachId)
                        setSelected((prev) => {
                          const next = new Set(prev)
                          if (next.has(r.id)) next.delete(r.id)
                          else next.add(r.id)
                          return next
                        })
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">{r.coachName}</td>
                  <td className="px-3 py-2">{r.programName}</td>
                  <td className="px-3 py-2">{r.memberName || '—'}</td>
                  <td className="px-3 py-2">{formatKes(r.amount)}</td>
                </tr>
              ))}
              {forCoach.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-gray-500">
                    No approved commissions waiting for payout.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold m-0">Payout history</h2>
        <ul className="m-0 p-0 list-none divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl">
          {payouts.map((p) => (
            <li key={p.id} className="px-4 py-3 text-sm">
              <div className="font-medium">
                {p.coachName} · {formatKes(p.amount)}
              </div>
              <div className="text-gray-500">
                {p.mpesaReceipt}
                {p.payoutPhone ? ` · ${p.payoutPhone}` : ''} · {formatDate(p.paidAt)}
              </div>
            </li>
          ))}
          {payouts.length === 0 && <li className="px-4 py-3 text-gray-500">No payouts yet.</li>}
        </ul>
      </div>
    </div>
  )
}

export default function AdminCoaches() {
  const [tab, setTab] = useState<Tab>('assignments')
  const [coaches, setCoaches] = useState<AdminCoach[]>([])
  const [programs, setPrograms] = useState<AdminProgramListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([listAdminCoaches(), listAdminPrograms()])
      .then(([coachRows, programRows]) => {
        if (cancelled) return
        setCoaches(coachRows)
        setPrograms(programRows)
      })
      .catch(() => !cancelled && setError('Could not load coaches.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'assignments', label: 'Assignments' },
    { id: 'commissions', label: 'Commissions' },
    { id: 'payouts', label: 'Payouts' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold m-0">Coaches</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 m-0 mt-1">
          Assign programs and approve 30% program commissions the same way as captain payouts.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 min-h-[40px] rounded-lg border font-semibold text-sm ${
              tab === t.id ? 'border-primary text-primary' : 'border-gray-200 dark:border-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <Loader className="animate-spin" size={18} /> Loading…
        </div>
      ) : (
        <>
          {tab === 'assignments' && (
            <AssignmentsTab
              coaches={coaches}
              programs={programs}
              setCoaches={setCoaches}
              error={error}
              setError={setError}
            />
          )}
          {tab === 'commissions' && <CommissionsTab />}
          {tab === 'payouts' && <PayoutsTab coaches={coaches} />}
        </>
      )}
    </div>
  )
}
