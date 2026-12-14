import { useEffect, useState } from 'react'
import { Loader } from 'lucide-react'
import { getCoachPay, type CoachPaySummary } from '../../api/coaches'

function kes(n: number) {
  return `KES ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending admin',
  approved: 'Approved · awaiting payout',
  paid: 'Paid',
}

export default function CoachPay() {
  const [data, setData] = useState<CoachPaySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getCoachPay()
      .then((row) => !cancelled && setData(row))
      .catch(() => !cancelled && setError('Could not load your pay.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading pay…
      </div>
    )
  }

  if (error || !data) {
    return <p className="m-0 text-red-500 font-barlow">{error || 'Could not load pay.'}</p>
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="m-0 font-bebas text-4xl text-chalk light:text-chalk-light">My pay</h1>
        <p className="m-0 mt-2 font-barlow text-fog light:text-fog-light max-w-xl">
          You earn 30% of each paid program purchase for programs assigned to you. Admin approves, then pays by
          M-Pesa.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ['Pending', data.totals.pending],
            ['Approved', data.totals.approved],
            ['Paid', data.totals.paid],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="border border-white/10 light:border-black/10 px-4 py-4">
            <div className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-fog light:text-fog-light">
              {label}
            </div>
            <div className="mt-2 font-bebas text-3xl text-chalk light:text-chalk-light">{kes(value)}</div>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Earnings</h2>
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {data.commissions.map((c) => (
            <li key={c.id} className="px-4 py-3">
              <div className="font-barlow text-sm text-chalk light:text-chalk-light">
                {c.programName} · {c.memberFirstName}
              </div>
              <div className="font-barlow text-xs text-fog light:text-fog-light mt-1">
                30% of {kes(c.baseAmount)} = {kes(c.amount)} · {STATUS_LABEL[c.status] || c.status} ·{' '}
                {new Date(c.createdAt).toLocaleDateString()}
              </div>
            </li>
          ))}
          {data.commissions.length === 0 && (
            <li className="px-4 py-3 font-barlow text-sm text-fog light:text-fog-light">
              No program commissions yet.
            </li>
          )}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Payouts</h2>
        <ul className="m-0 p-0 list-none divide-y divide-white/10 light:divide-black/10 border border-white/10 light:border-black/10">
          {data.payouts.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <div className="font-barlow text-sm text-chalk light:text-chalk-light">{kes(p.amount)}</div>
              <div className="font-barlow text-xs text-fog light:text-fog-light mt-1">
                {p.mpesaReceipt}
                {p.payoutPhone ? ` · ${p.payoutPhone}` : ''} · {new Date(p.paidAt).toLocaleDateString()}
              </div>
            </li>
          ))}
          {data.payouts.length === 0 && (
            <li className="px-4 py-3 font-barlow text-sm text-fog light:text-fog-light">No payouts recorded yet.</li>
          )}
        </ul>
      </section>
    </div>
  )
}
