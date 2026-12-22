import { useEffect, useState } from 'react'
import CaptainsSectionTabs from '../../components/admin/CaptainsSectionTabs'
import {
  getCaptainPointsSettings,
  listCaptainPointsLedger,
  updateCaptainPointsSettings,
  type CaptainPointsSettings,
} from '../../api/admin/captainPoints'

const SETTING_FIELDS: Array<[keyof CaptainPointsSettings, string]> = [
  ['leadSaturdayPoints', 'Lead Saturday'],
  ['leadMidweekPoints', 'Lead midweek'],
  ['presentCommunityPoints', 'Present community'],
  ['hostCommunityPoints', 'Host community'],
  ['presentPaidPoints', 'Present paid'],
  ['meetingPoints', 'Meeting'],
  ['reportOnTimePoints', 'Report on time'],
  ['scanSaturdayPoints', 'Scan Saturday'],
  ['scanCommunityPoints', 'Scan community'],
  ['scanPaidPoints', 'Scan paid'],
  ['signupActivityPoints', 'Signup activity'],
  ['signupActivityCap', 'Signup activity monthly cap'],
  ['welcomePoints', 'Welcome'],
  ['friendReferralPoints', 'Friend referral'],
  ['membershipPoints', 'Membership sale'],
  ['programPoints', 'Program sale'],
  ['merchPoints', 'Merch sale'],
  ['followUpPoints', 'Follow-up'],
  ['followUpCap', 'Follow-up monthly cap'],
  ['whatsappShareGoalPoints', 'WhatsApp share goal'],
  ['saturdayAttendanceBonusPoints', 'Saturday attendance bonus'],
  ['missPaidPenalty', 'Miss paid penalty'],
  ['missHostCommunityPenalty', 'Miss host community penalty'],
  ['missLeadSaturdayPenalty', 'Miss lead Saturday penalty'],
  ['missCommunityPenalty', 'Miss community penalty'],
  ['missMeetingPenalty', 'Miss meeting penalty'],
  ['reportLatePenalty', 'Report late/missing penalty'],
  ['ruleBreakPenalty', 'Rule break'],
  ['seriousBreachPenalty', 'Serious breach'],
  ['monthlySafeLine', 'Monthly safe line'],
]

export default function AdminCaptainPoints() {
  const [settings, setSettings] = useState<CaptainPointsSettings | null>(null)
  const [ledger, setLedger] = useState<Array<Record<string, unknown>>>([])
  const [month, setMonth] = useState('')
  const [message, setMessage] = useState('')

  const reload = () => {
    getCaptainPointsSettings().then(setSettings).catch(() => undefined)
    listCaptainPointsLedger(month ? { month } : undefined)
      .then(setLedger)
      .catch(() => setLedger([]))
  }

  useEffect(() => {
    reload()
  }, [month])

  if (!settings) return <p className="p-6 text-gray-500">Loading captain points…</p>

  return (
    <div className="space-y-8 p-6 max-w-5xl">
      <CaptainsSectionTabs />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Captain points</h1>
        <p className="text-sm text-gray-500 mt-1">
          Action points settings and ledger. Separate from season member points and CotY zone scores.
        </p>
        {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
      </div>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <h2 className="font-semibold">Point values &amp; penalties</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          {SETTING_FIELDS.map(([key, label]) => (
            <label key={key} className="text-sm">
              <span className="text-gray-500">{label}</span>
              <input
                type="number"
                className="mt-1 w-full rounded border px-3 py-2 dark:bg-gray-900"
                value={Number(settings[key] ?? 0)}
                onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
          <label className="text-sm">
            <span className="text-gray-500">Points start month</span>
            <input
              type="text"
              className="mt-1 w-full rounded border px-3 py-2 dark:bg-gray-900"
              value={settings.pointsStartMonth}
              onChange={(e) => setSettings({ ...settings, pointsStartMonth: e.target.value })}
              placeholder="YYYY-MM"
            />
          </label>
        </div>
        <button
          type="button"
          className="rounded bg-gray-900 text-white px-4 py-2 text-sm"
          onClick={async () => {
            try {
              const next = await updateCaptainPointsSettings(settings)
              setSettings(next)
              setMessage('Settings saved')
            } catch {
              setMessage('Could not save settings')
            }
          }}
        >
          Save settings
        </button>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3 justify-between">
          <h2 className="font-semibold">Ledger</h2>
          <label className="text-sm">
            <span className="text-gray-500 mr-2">Month</span>
            <input
              type="month"
              className="rounded border px-3 py-1.5 dark:bg-gray-900"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
        </div>
        <ul className="space-y-2 text-sm max-h-96 overflow-y-auto">
          {ledger.length === 0 && <li className="text-gray-500">No ledger rows yet.</li>}
          {ledger.map((row) => (
            <li
              key={String(row.id)}
              className="flex justify-between gap-3 border-b border-gray-100 dark:border-gray-800 py-2"
            >
              <span>
                <strong>{String(row.captain_name)}</strong> · {String(row.kind)} · {String(row.month)}
                {row.note ? ` — ${String(row.note)}` : ''}
              </span>
              <span className={Number(row.points) < 0 ? 'text-red-600' : 'text-emerald-600'}>
                {Number(row.points) > 0 ? '+' : ''}
                {Number(row.points)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
