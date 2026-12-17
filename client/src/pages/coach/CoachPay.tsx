import { useEffect, useMemo, useState } from 'react'
import { Loader } from 'lucide-react'
import { getCoachPay, type CoachPaySummary } from '../../api/coaches'
import {
  COMMISSION_STATUS_LABEL,
  defaultCommissionMonth,
  filterCommissionsByMonth,
  formatCommissionMonthLabel,
  kes,
  listCommissionMonths,
  sumByStatus,
} from '../../components/coach/pay/payHelpers'
import {
  CoachCard,
  CoachCommissionRow,
  CoachIntroHeader,
  coachCardBorder,
  coachEyebrow,
  coachMuted,
  coachSectionGap,
} from '../../components/coach/ui'

export default function CoachPay() {
  const [data, setData] = useState<CoachPaySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [month, setMonth] = useState('all')

  useEffect(() => {
    let cancelled = false
    getCoachPay()
      .then((row) => {
        if (cancelled) return
        setData(row)
        setMonth(defaultCommissionMonth(row.commissions))
      })
      .catch(() => !cancelled && setError('Could not load your pay.'))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const months = useMemo(() => (data ? listCommissionMonths(data.commissions) : []), [data])
  const filtered = useMemo(
    () => (data ? filterCommissionsByMonth(data.commissions, month) : []),
    [data, month]
  )
  const sums = useMemo(() => sumByStatus(filtered), [filtered])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fog light:text-fog-light font-barlow">
        <Loader className="animate-spin" size={18} /> Loading commissions…
      </div>
    )
  }

  if (error || !data) {
    return <p className="m-0 text-red-500 font-barlow">{error || 'Could not load commissions.'}</p>
  }

  return (
    <div className={coachSectionGap}>
      <CoachIntroHeader
        eyebrow="Your work, recognized"
        title="Coach with purpose."
        subline="A clear view of your commission earnings."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="sr-only" htmlFor="commission-period">
          Commission period
        </label>
        <select
          id="commission-period"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 px-3 min-h-[44px] font-barlow text-sm text-chalk light:text-chalk-light outline-none`}
        >
          <option value="all">All time</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {formatCommissionMonthLabel(m)}
            </option>
          ))}
        </select>
        <span className={`text-sm ${coachMuted}`}>{formatCommissionMonthLabel(month)}</span>
      </div>

      <section className={`${coachCardBorder} bg-ash/50 light:bg-ash-light p-5 space-y-2`}>
        <p className={coachEyebrow}>Total commission</p>
        <p className="m-0 font-bebas text-5xl leading-none text-chalk light:text-chalk-light tabular-nums">
          {kes(sums.total)}
        </p>
        <p className={`m-0 ${coachMuted}`}>
          {month === 'all' ? 'Commission earned across all periods' : 'Commission earned this period'}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        <div className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4`}>
          <p className={`m-0 text-sm ${coachMuted}`}>Paid</p>
          <p className="m-0 mt-1 font-bebas text-3xl leading-none text-chalk light:text-chalk-light tabular-nums">
            {kes(sums.paid)}
          </p>
        </div>
        <div className={`${coachCardBorder} bg-ash/40 light:bg-ash-light/60 p-4`}>
          <p className={`m-0 text-sm ${coachMuted}`}>Pending</p>
          <p className="m-0 mt-1 font-bebas text-3xl leading-none text-chalk light:text-chalk-light tabular-nums">
            {kes(sums.pending)}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="m-0 font-bebas text-2xl text-chalk light:text-chalk-light">Earnings breakdown</h2>
        {filtered.length === 0 ? (
          <p className={`m-0 ${coachMuted}`}>No program commissions in this period.</p>
        ) : (
          <div className="space-y-2">
            {filtered.map((c) => (
              <CoachCommissionRow
                key={c.id}
                name={c.memberFirstName}
                meta={`${new Date(c.createdAt).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                })} · ${c.programName}`}
                amount={kes(c.amount)}
                status={COMMISSION_STATUS_LABEL[c.status] || c.status}
              />
            ))}
          </div>
        )}
      </section>

      <CoachCard title="Payouts">
        {data.payouts.length === 0 ? (
          <p className={`m-0 text-sm ${coachMuted}`}>No payouts recorded yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none">
            {data.payouts.map((p) => (
              <li
                key={p.id}
                className="py-3 border-t border-white/8 light:border-black/8 first:border-t-0"
              >
                <div className="font-barlow text-sm text-chalk light:text-chalk-light">{kes(p.amount)}</div>
                <div className={`text-xs mt-1 ${coachMuted}`}>
                  {p.mpesaReceipt}
                  {p.payoutPhone ? ` · ${p.payoutPhone}` : ''} · {new Date(p.paidAt).toLocaleDateString()}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CoachCard>

      <p className={`m-0 text-xs ${coachMuted}`}>
        You earn 30% of each paid program purchase for programs assigned to you. Admin approves, then pays by
        M-Pesa. Amounts follow your existing commission rules.
      </p>
    </div>
  )
}
