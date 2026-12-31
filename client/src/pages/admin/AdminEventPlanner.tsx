import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Loader } from 'lucide-react'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import {
  closeEventPlanner,
  getEventPlanner,
  listPreviousPlannerEvents,
  previewEventPlanner,
  publishPlannerPrices,
  saveEventPlanner,
  updatePlannerSettings,
  verifyHostChecklist,
  type ComparisonFigures,
  type PlannerComparison,
  type PlannerCostLine,
  type PlannerEventType,
  type PlannerSavePayload,
  type PlannerView,
  type SalesFigures,
} from '../../api/admin/eventPlanner'

const kes = (value: number | null | undefined) =>
  value == null ? '—' : `KES ${Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`

const inputClass =
  'w-full px-3 py-2 min-h-[44px] border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white'

const TYPE_OPTIONS: Array<{ value: PlannerEventType; label: string }> = [
  { value: 'none', label: 'Not set' },
  { value: 'zone_run', label: 'Free zonal walk or run' },
  { value: 'common_run', label: 'Community run' },
  { value: 'hike', label: 'Hike' },
  { value: 'fit_fest', label: 'Fit Fest' },
  { value: 'marathon', label: 'Marathon' },
]

function payloadFromView(view: PlannerView, overrides?: Partial<PlannerSavePayload>): PlannerSavePayload {
  return {
    pointsKind: view.event.pointsKind,
    capacity: view.event.capacity,
    rewardFund: view.inputs.rewardFund,
    improvementPct: view.inputs.improvementPct,
    captainSharePct: view.inputs.captainSharePct,
    managerPct: view.inputs.managerPct,
    hostPct: view.inputs.hostPct,
    previousEventId: view.inputs.previousEventId,
    previousProfitManual: view.inputs.previousProfitManual,
    customTickets: view.inputs.customTickets,
    pointsQuarter: view.inputs.points.quarter,
    pointsHalf: view.inputs.points.half,
    pointsThreeQuarter: view.inputs.points.threeQuarter,
    pointsTarget: view.inputs.points.target,
    extraTicketPoints: view.inputs.points.extra,
    extraTicketCap: view.inputs.points.extraCap,
    hostRegionId: view.event.hostRegionId ?? view.host?.suggestedHostRegionId ?? null,
    costLines: view.inputs.costLines
      .map(({ kind, label, amount }) => ({ kind, label, amount }))
      .filter((line) => line.label.trim()),
    priceLevels: view.inputs.priceLevels.map((level) => ({
      id: level.id,
      basePrice: level.basePrice,
      capacity: level.limit,
    })),
    ...overrides,
  }
}

const COMPARISON_ROWS: Array<{ key: keyof ComparisonFigures; label: string; money: boolean }> = [
  { key: 'tickets', label: 'Tickets', money: false },
  { key: 'revenue', label: 'Revenue', money: true },
  { key: 'costsAndFund', label: 'Costs and reward fund', money: true },
  { key: 'grossProfit', label: 'Gross profit', money: true },
  { key: 'captainShare', label: "Captains' share", money: true },
  { key: 'managerShare', label: 'Manager share', money: true },
  { key: 'hostShare', label: 'Host share', money: true },
  { key: 'trfcKeeps', label: 'TRFC keeps', money: true },
  { key: 'profitPerHead', label: 'Profit per head', money: true },
]

function comparisonValue(value: number, money: boolean) {
  return money ? kes(value) : String(value)
}

function ComparisonTable({ comparison }: { comparison: PlannerComparison }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-700">
            <th className="px-3 py-2"> </th>
            <th className="px-3 py-2">Planned</th>
            <th className="px-3 py-2">Actual</th>
            <th className="px-3 py-2">Difference</th>
          </tr>
        </thead>
        <tbody>
          {COMPARISON_ROWS.map((row) => (
            <tr key={row.key} className="border-b border-gray-100 dark:border-gray-700">
              <td className="px-3 py-2 font-medium">{row.label}</td>
              <td className="px-3 py-2">{comparisonValue(comparison.planned[row.key], row.money)}</td>
              <td className="px-3 py-2">{comparisonValue(comparison.actual[row.key], row.money)}</td>
              <td className="px-3 py-2">{comparisonValue(comparison.difference[row.key], row.money)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FigureCells({ figures }: { figures: SalesFigures | null }) {
  if (!figures) {
    return (
      <>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
        <td className="px-3 py-2">—</td>
      </>
    )
  }
  return (
    <>
      <td className="px-3 py-2">{figures.tickets}</td>
      <td className="px-3 py-2">{kes(figures.revenue)}</td>
      <td className="px-3 py-2">{kes(figures.costsAndFund)}</td>
      <td className="px-3 py-2">{kes(figures.grossProfit)}</td>
      <td className="px-3 py-2">{kes(figures.captainShare)}</td>
      <td className="px-3 py-2">{kes(figures.managerShare)}</td>
      <td className="px-3 py-2">{kes(figures.hostShare)}</td>
      <td className="px-3 py-2">{kes(figures.trfcKeeps)}</td>
      <td className="px-3 py-2">{kes(figures.profitPerHead)}</td>
    </>
  )
}

export default function AdminEventPlanner() {
  const { id } = useParams()
  const eventId = id || ''
  const [view, setView] = useState<PlannerView | null>(null)
  const [draft, setDraft] = useState<PlannerSavePayload | null>(null)
  const [previous, setPrevious] = useState<Array<{ id: string; title: string; event_date: string }>>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [actualCosts, setActualCosts] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const applyView = (next: PlannerView) => {
    setView(next)
    setDraft(payloadFromView(next))
    if (next.actuals?.costs != null) setActualCosts(String(next.actuals.costs))
  }

  const load = useCallback(() => {
    if (!eventId) return
    getEventPlanner(eventId)
      .then(applyView)
      .catch((err: any) => setError(err.response?.data?.error || 'Failed to load the planner'))
    listPreviousPlannerEvents(eventId)
      .then(setPrevious)
      .catch(() => setPrevious([]))
  }, [eventId])

  useEffect(load, [load])

  useEffect(() => {
    if (!eventId || !draft || draft.pointsKind === 'none' || draft.pointsKind === 'zone_run') return
    const handle = window.setTimeout(() => {
      previewEventPlanner(eventId, {
        ...draft,
        costLines: draft.costLines.filter((line) => line.label.trim()),
      })
        .then((next) => {
          setView(next)
          setError('')
        })
        .catch((err: any) => setError(err.response?.data?.error || 'Could not preview the planner'))
    }, 350)
    return () => window.clearTimeout(handle)
  }, [draft, eventId])

  const updateDraft = (patch: Partial<PlannerSavePayload>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current))
  }

  const addCost = (kind: PlannerCostLine['kind']) => {
    if (!draft) return
    updateDraft({ costLines: [...draft.costLines, { kind, label: '', amount: 0 }] })
  }

  const save = async (confirmLiveChange = false) => {
    if (!draft) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = await saveEventPlanner(eventId, {
        ...draft,
        costLines: draft.costLines.filter((line) => line.label.trim()),
        confirmLiveChange,
      })
      applyView(saved)
      setNotice('Planner saved')
    } catch (err: any) {
      const message = err.response?.data?.error || 'Could not save the planner'
      if (err.response?.status === 409 && window.confirm(`${message}\n\nSave anyway? A captain seat already bought keeps its charged price.`)) {
        await save(true)
        return
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  const close = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      applyView(await closeEventPlanner(eventId, Number(actualCosts)))
      setNotice('Actuals saved. The next event of this type can use this profit.')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save actuals')
    } finally {
      setBusy(false)
    }
  }

  const publishPrices = async () => {
    if (!view) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      applyView(await publishPlannerPrices(eventId, false))
      setNotice('Public prices published. Checkout now charges base price plus the reward fund.')
    } catch (err: any) {
      const message = err.response?.data?.error || 'Could not publish prices'
      if (err.response?.status === 409 && window.confirm(`${message}\n\nPublish anyway? Tickets already sold keep their charged price.`)) {
        applyView(await publishPlannerPrices(eventId, true))
        setNotice('Public prices published. Checkout now charges base price plus the reward fund.')
        return
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  const toggleChecklist = async (item: 'venue' | 'route' | 'volunteers', confirmed: boolean) => {
    setBusy(true)
    setError('')
    try {
      applyView(await verifyHostChecklist(eventId, item, confirmed))
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not update the host checklist')
    } finally {
      setBusy(false)
    }
  }

  const saveSettings = async () => {
    if (!view) return
    setBusy(true)
    try {
      await updatePlannerSettings(view.settings)
      setNotice('Default planner settings saved')
      setSettingsOpen(false)
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save settings')
    } finally {
      setBusy(false)
    }
  }

  const paidDraft =
    draft?.pointsKind === 'common_run' ||
    draft?.pointsKind === 'hike' ||
    draft?.pointsKind === 'fit_fest' ||
    draft?.pointsKind === 'marathon'
  const calc = paidDraft ? view?.calc : null
  const progress = useMemo(() => {
    if (!view) return []
    return [
      { label: 'Break-even', target: view.live.breakEvenTickets },
      { label: 'Match previous', target: view.live.matchTickets },
      { label: 'Beat previous', target: view.live.beatTickets },
    ]
  }, [view])

  if (!view || !draft) {
    return (
      <div className="p-6 text-gray-600 dark:text-gray-300">
        {error || (
          <span className="inline-flex items-center gap-2">
            <Loader className="animate-spin" size={18} /> Loading planner
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Planner · ${view.event.title}`}
        subtitle="Admin only. Captains do not see costs or this planner."
        actions={
          <Link to="/admin/events" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
            <ArrowLeft size={16} /> Events
          </Link>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle size={18} /> {error}
        </div>
      )}
      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {view.priceWarning && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          Listed ticket prices do not match base price plus the reward fund. Publish prices before buyers pay the planner public price.
        </p>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Event setup</h2>
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setSettingsOpen((v) => !v)}>
            Default settings
          </button>
        </div>

        {settingsOpen && (
          <div className="mb-4 grid gap-3 rounded-lg bg-gray-50 p-3 dark:bg-gray-900 md:grid-cols-3">
            {(
              [
                ['rewardFund', 'Default reward fund'],
                ['improvementPct', 'Default improvement %'],
                ['captainSharePct', 'Captain share %'],
                ['paidManagerPct', 'Paid event manager %'],
                ['communityManagerPct', 'Community manager %'],
                ['communityHostPct', 'Community host %'],
                ['ticketPointsQuarter', 'Quarter points'],
                ['ticketPointsHalf', 'Half points'],
                ['ticketPointsThreeQuarter', 'Three-quarter points'],
                ['ticketPointsTarget', 'Target points'],
                ['extraTicketPoints', 'Extra ticket points'],
                ['extraTicketCap', 'Extra ticket cap'],
                ['captainShareRaisePct', 'Raised captain share %'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-sm">
                <span className="mb-1 block font-semibold">{label}</span>
                <input
                  className={inputClass}
                  type="number"
                  value={view.settings[key]}
                  onChange={(e) =>
                    setView({ ...view, settings: { ...view.settings, [key]: Number(e.target.value) } })
                  }
                />
              </label>
            ))}
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Captain share raise date</span>
              <input
                className={inputClass}
                type="date"
                value={view.settings.captainShareRaiseAt ?? ''}
                onChange={(e) =>
                  setView({
                    ...view,
                    settings: { ...view.settings, captainShareRaiseAt: e.target.value || null },
                  })
                }
              />
            </label>
            <button type="button" onClick={saveSettings} className="min-h-[44px] rounded-lg bg-primary px-4 font-semibold text-white">
              Save defaults
            </button>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Event type</span>
            <select
              className={inputClass}
              value={draft.pointsKind}
              onChange={(e) => {
                const pointsKind = e.target.value as PlannerEventType
                const paid = pointsKind === 'hike' || pointsKind === 'fit_fest' || pointsKind === 'marathon'
                const community = pointsKind === 'common_run'
                updateDraft({
                  pointsKind,
                  captainSharePct: paid || community ? view.settings.captainSharePct : 0,
                  managerPct: community ? view.settings.communityManagerPct : paid ? view.settings.paidManagerPct : 0,
                  hostPct: community ? view.settings.communityHostPct : 0,
                })
              }}
            >
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Capacity</span>
            <input
              className={inputClass}
              type="number"
              placeholder="No limit"
              value={draft.capacity ?? ''}
              onChange={(e) => updateDraft({ capacity: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Reward fund per ticket</span>
            <input
              className={inputClass}
              type="number"
              value={draft.rewardFund}
              onChange={(e) => updateDraft({ rewardFund: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Improvement target %</span>
            <input
              className={inputClass}
              type="number"
              value={draft.improvementPct}
              onChange={(e) => updateDraft({ improvementPct: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Captain share %</span>
            <input
              className={inputClass}
              type="number"
              value={draft.captainSharePct}
              onChange={(e) => updateDraft({ captainSharePct: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Manager share %</span>
            <input
              className={inputClass}
              type="number"
              value={draft.managerPct}
              onChange={(e) => updateDraft({ managerPct: Number(e.target.value) })}
            />
          </label>
          {draft.pointsKind === 'common_run' && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Host share %</span>
              <input
                className={inputClass}
                type="number"
                value={draft.hostPct}
                onChange={(e) => updateDraft({ hostPct: Number(e.target.value) })}
              />
            </label>
          )}
          {draft.pointsKind === 'common_run' && view.host && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Host zone</span>
              <select
                className={inputClass}
                value={draft.hostRegionId ?? ''}
                onChange={(e) => updateDraft({ hostRegionId: e.target.value || null })}
              >
                <option value="">Choose host zone</option>
                {view.host.zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                    {zone.id === view.host?.suggestedHostRegionId ? ' · next in rotation' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Previous event</span>
            <select
              className={inputClass}
              value={draft.previousEventId ?? ''}
              onChange={(e) => updateDraft({ previousEventId: e.target.value || null })}
            >
              <option value="">Enter previous profit by hand</option>
              {previous.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Previous profit, if typed by hand</span>
            <input
              className={inputClass}
              type="number"
              value={draft.previousProfitManual ?? ''}
              onChange={(e) =>
                updateDraft({ previousProfitManual: e.target.value === '' ? null : Number(e.target.value) })
              }
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">Custom ticket row</span>
            <input
              className={inputClass}
              type="number"
              value={draft.customTickets ?? ''}
              onChange={(e) => updateDraft({ customTickets: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </label>
        </div>

        {view.freeZonal || draft.pointsKind === 'zone_run' ? (
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
            Free zonal walks and runs have no ticket money, so there is no paid planner, reward ladder, or profit table.
          </p>
        ) : draft.pointsKind === 'none' ? (
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">Choose an event type to open the planner.</p>
        ) : (
          <>
            <h3 className="mt-6 mb-2 font-semibold">Price levels</h3>
            {draft.priceLevels.length === 0 && (
              <p className="text-sm text-gray-500">Add ticket types on the Events page first.</p>
            )}
            <div className="space-y-2">
              {view.inputs.priceLevels.map((level, index) => (
                <div key={level.id} className="grid gap-2 md:grid-cols-4">
                  <input className={inputClass} value={level.name} disabled />
                  <input
                    className={inputClass}
                    type="number"
                    value={draft.priceLevels[index]?.basePrice ?? level.basePrice}
                    onChange={(e) => {
                      const priceLevels = draft.priceLevels.map((row, i) =>
                        i === index ? { ...row, basePrice: Number(e.target.value) } : row
                      )
                      updateDraft({ priceLevels })
                    }}
                  />
                  <input
                    className={inputClass}
                    value={`Listed ${kes(level.listedPrice)} · public ${kes((draft.priceLevels[index]?.basePrice ?? level.basePrice) + draft.rewardFund)}`}
                    disabled
                  />
                  <input
                    className={inputClass}
                    type="number"
                    placeholder="No limit"
                    value={draft.priceLevels[index]?.capacity ?? ''}
                    onChange={(e) => {
                      const priceLevels = draft.priceLevels.map((row, i) =>
                        i === index ? { ...row, capacity: e.target.value === '' ? null : Number(e.target.value) } : row
                      )
                      updateDraft({ priceLevels })
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {(['fixed', 'per_head'] as const).map((kind) => (
                <div key={kind}>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-semibold">{kind === 'fixed' ? 'Fixed costs' : 'Costs per head'}</h3>
                    <button type="button" className="text-sm font-semibold text-primary" onClick={() => addCost(kind)}>
                      Add line
                    </button>
                  </div>
                  {draft.costLines.map((line, index) =>
                    line.kind === kind ? (
                      <div key={`${kind}-${index}`} className="mb-2 grid grid-cols-[1fr_120px_auto] gap-2">
                        <input
                          className={inputClass}
                          value={line.label}
                          onChange={(e) => {
                            const costLines = draft.costLines.map((row, i) =>
                              i === index ? { ...row, label: e.target.value } : row
                            )
                            updateDraft({ costLines })
                          }}
                        />
                        <input
                          className={inputClass}
                          type="number"
                          value={line.amount}
                          onChange={(e) => {
                            const costLines = draft.costLines.map((row, i) =>
                              i === index ? { ...row, amount: Number(e.target.value) } : row
                            )
                            updateDraft({ costLines })
                          }}
                        />
                        <button
                          type="button"
                          className="text-sm text-red-600"
                          onClick={() => updateDraft({ costLines: draft.costLines.filter((_, i) => i !== index) })}
                        >
                          Remove
                        </button>
                      </div>
                    ) : null
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => save(false)}
          className="mt-4 min-h-[44px] rounded-lg bg-primary px-4 font-semibold text-white disabled:opacity-60"
        >
          Save planner
        </button>
      </section>

      {calc && (
        <>
          <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
            <h2 className="mb-2 text-lg font-bold">Profit table</h2>
            <p className="mb-3 text-sm text-gray-500">
              Delivery cost per head {kes(calc.deliveryCostPerHead)}. Comparison uses TRFC keeps after captains, manager, and host.
            </p>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    <th className="px-3 py-2">Level</th>
                    <th className="px-3 py-2">Tickets</th>
                    <th className="px-3 py-2">Revenue</th>
                    <th className="px-3 py-2">Costs and fund</th>
                    <th className="px-3 py-2">Gross profit</th>
                    <th className="px-3 py-2">Captains</th>
                    <th className="px-3 py-2">Manager</th>
                    <th className="px-3 py-2">Host</th>
                    <th className="px-3 py-2">TRFC keeps</th>
                    <th className="px-3 py-2">Per head</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.table.map((row) => (
                    <tr key={row.key} className="border-b border-gray-100 dark:border-gray-700">
                      <td className="px-3 py-2 font-medium">
                        {row.label}
                        {!row.reachable && row.message ? ` · ${row.message}` : ''}
                        {row.figures?.levels?.length
                          ? ` · ${row.figures.levels.map((level) => `${level.tickets} ${level.name}`).join(', ')}`
                          : ''}
                      </td>
                      <FigureCells figures={row.figures} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
            <h2 className="mb-2 text-lg font-bold">Captain reward ladder</h2>
            <p className="mb-3 text-sm text-gray-500">
              After prices are published, each paid sale moves a captain along this ladder for their own seat on this event.
              {calc.freeTicketSales != null ? ` Free ticket after ${calc.freeTicketSales} sales.` : ' Set a reward fund to build the ladder.'}
            </p>
            <div className="mb-3 grid gap-3 md:grid-cols-4">
              {(
                [
                  ['pointsQuarter', 'Quarter points', draft.pointsQuarter],
                  ['pointsHalf', 'Half points', draft.pointsHalf],
                  ['pointsThreeQuarter', 'Three-quarter points', draft.pointsThreeQuarter],
                  ['pointsTarget', 'Target points', draft.pointsTarget],
                  ['extraTicketPoints', 'Extra ticket points', draft.extraTicketPoints],
                  ['extraTicketCap', 'Extra ticket cap', draft.extraTicketCap],
                ] as const
              ).map(([key, label, value]) => (
                <label key={key} className="text-sm">
                  <span className="mb-1 block font-semibold">{label}</span>
                  <input
                    className={inputClass}
                    type="number"
                    value={value}
                    onChange={(e) => updateDraft({ [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="px-3 py-2">Sales</th>
                    <th className="px-3 py-2">Percent off</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.ladder.map((step) => (
                    <tr key={step.sales} className="border-b border-gray-100 dark:border-gray-700">
                      <td className="px-3 py-2">{step.sales}</td>
                      <td className="px-3 py-2">{step.free ? 'Free' : `${step.percentOff}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {calc.pointsLevels.map((level) => (
                <li key={level.key}>
                  {level.label}: {level.salesNeeded} sales, {level.points} points, total {level.totalPoints}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="mb-2 text-lg font-bold">Live dashboard</h2>
        <p className="mb-3 text-sm">
          Paid tickets: {view.live.paidTickets}. Revenue {kes(view.live.paidRevenue)}. Feedback replies: {view.live.replyCount}.
        </p>
        <div className="mb-3 grid gap-2 md:grid-cols-3">
          {progress.map((item) => (
            <div key={item.label} className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-900">
              <div className="font-semibold">{item.label}</div>
              <div>
                {item.target == null
                  ? 'Not set'
                  : `${view.live.paidTickets} / ${item.target} · ${Math.max(0, item.target - view.live.paidTickets)} still needed`}
              </div>
            </div>
          ))}
        </div>
        <ul className="mb-3 text-sm">
          {view.live.salesByType.map((row) => (
            <li key={row.ticketTypeId || row.name}>
              {row.name}: {row.tickets} paid · {kes(row.revenue)}
            </li>
          ))}
        </ul>
        <h3 className="mb-1 font-semibold">Captain sales</h3>
        {view.live.captainSales.length === 0 ? (
          <p className="text-sm text-gray-500">No paid captain sales yet.</p>
        ) : (
          <ul className="text-sm">
            {view.live.captainSales.map((row) => (
              <li key={row.captainId}>
                {row.captainName} · {row.zoneName}: {row.tickets} sales
                {view.pricesPublishedAt
                  ? ` · ${row.percentOff}% off · ${row.salesStillNeeded} still needed`
                  : ' · publish prices to start the discount'}
              </li>
            ))}
          </ul>
        )}
      </section>

      {paidDraft && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-2 text-lg font-bold">Publish prices</h2>
          <p className="mb-3 text-sm text-gray-500">
            {view.pricesPublishedAt
              ? `Published ${new Date(view.pricesPublishedAt).toLocaleString()}. Checkout charges base plus the reward fund.`
              : 'Buyers still pay the current listed price until you publish.'}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={publishPrices}
            className="min-h-[44px] rounded-lg bg-primary px-4 font-semibold text-white"
          >
            Publish prices
          </button>
        </section>
      )}

      {draft.pointsKind === 'common_run' && view.host && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-2 text-lg font-bold">Host checklist</h2>
          <p className="mb-3 text-sm text-gray-500">Host share is paid only when all three items are verified.</p>
          {(
            [
              ['venue', 'Venue confirmed', view.host.checklist.venueConfirmed],
              ['route', 'Route confirmed', view.host.checklist.routeConfirmed],
              ['volunteers', 'Volunteers organized', view.host.checklist.volunteersOrganized],
            ] as const
          ).map(([item, label, checked]) => (
            <label key={item} className="mb-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onChange={(e) => toggleChecklist(item, e.target.checked)}
              />
              {label}
            </label>
          ))}
        </section>
      )}

      {paidDraft && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-2 text-lg font-bold">Past event actuals</h2>
          <form onSubmit={close} className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Actual costs</span>
              <input
                className={inputClass}
                type="number"
                value={actualCosts}
                onChange={(e) => setActualCosts(e.target.value)}
                required
              />
            </label>
            <button type="submit" disabled={busy} className="min-h-[44px] rounded-lg bg-primary px-4 font-semibold text-white">
              Save actuals
            </button>
          </form>
          {view.actuals?.comparison && <ComparisonTable comparison={view.actuals.comparison} />}
        </section>
      )}

      {view.changes.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-2 text-lg font-bold">Change log</h2>
          <ul className="space-y-1 text-sm">
            {view.changes.map((change, index) => (
              <li key={`${change.created_at}-${index}`}>
                {change.changed_by_name || 'Admin'} changed {change.field}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
