import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Trash2, Edit2, Plus, Ticket, ClipboardCheck, Coins, Ban, Copy, RefreshCw, Mail, Calculator } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getEventsForAdmin,
  createEvent,
  updateEvent,
  deleteEvent,
  createEventTicketType,
  updateEventTicketType,
  deleteEventTicketType,
  regeneratePrivateTicketLink,
  cancelEventByTrfc,
  AdminEvent,
  AdminTicketType,
} from '../../api/admin/events'
import { uploadImage } from '../../api/admin/upload'
import AdminConfirmDialog from '../../components/AdminConfirmDialog'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import AdminMobileCard, { AdminMobileCardRow } from '../../components/admin/AdminMobileCard'
import AdminResponsiveData from '../../components/admin/AdminResponsiveData'
import ZoneChips from '../../components/admin/ZoneChips'
import EventSettlementPanel from '../../components/admin/EventSettlementPanel'
import EventFeedbackPanel from '../../components/admin/EventFeedbackPanel'
import EventWaitlistPanel from '../../components/admin/EventWaitlistPanel'
import ScanListPanel from '../../components/attendance/ScanListPanel'
import { getZones, type Zone } from '../../api/zones'
import { formatEventDate, toDatetimeLocalValue } from '../../utils/eventDate'
import { earlyWindowEnd, memberDateTime } from '../../content/membership'

const optionalNumber = (value: unknown) =>
  value === '' || value === null || value === undefined ? null : Number(value)

function seatSummary(event: AdminEvent) {
  const b = event.seat_breakdown
  if (!b || b.total == null) return null
  const taken = b.memberTaken + b.openTaken
  if (!b.priorityPct) return `${taken}/${b.total} seats taken`
  return `${taken}/${b.total} taken · members ${b.memberTaken}/${b.memberSeats} (${b.priorityPct}%)${
    b.released ? ' · member seats opened to all' : ''
  }`
}

function statusLabel(event: AdminEvent) {
  if (event.cancelled_at) return { text: 'Cancelled', cls: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' }
  if (event.is_active) return { text: 'Active', cls: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' }
  return { text: 'Inactive', cls: 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300' }
}

function formatMinPrice(event: AdminEvent) {
  if (event.min_price == null) return 'No types'
  if (Number(event.min_price) === 0) return 'From FREE'
  return `From KES ${Number(event.min_price).toLocaleString()}`
}

export default function AdminEvents() {
  const [events, setEvents] = useState<AdminEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [filePreview, setFilePreview] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm()
  const fileInput = watch('file')

  const [typesEvent, setTypesEvent] = useState<AdminEvent | null>(null)
  const [editingType, setEditingType] = useState<AdminTicketType | null>(null)
  const [showTypeModal, setShowTypeModal] = useState(false)
  const [typeForm, setTypeForm] = useState({
    name: '',
    price: 0,
    capacity: '' as string | number,
    is_active: true,
    members_only: false,
    is_private: false,
  })
  const [savingType, setSavingType] = useState(false)
  const [deleteType, setDeleteType] = useState<{ eventId: string; typeId: string } | null>(null)
  const [regenerateType, setRegenerateType] = useState<{ eventId: string; typeId: string } | null>(null)
  const [copiedTypeId, setCopiedTypeId] = useState<string | null>(null)
  const [zones, setZones] = useState<Zone[]>([])
  const [zoneIds, setZoneIds] = useState<string[]>([])
  const [scanEventId, setScanEventId] = useState<string | null>(null)
  const [settlementEventId, setSettlementEventId] = useState<string | null>(null)
  const [feedbackEventId, setFeedbackEventId] = useState<string | null>(null)
  const [waitlistEvent, setWaitlistEvent] = useState<AdminEvent | null>(null)
  const [cancelTarget, setCancelTarget] = useState<AdminEvent | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    fetchEvents()
    getZones().then(setZones).catch(() => setZones([]))
  }, [])

  useEffect(() => {
    if (fileInput && fileInput.length > 0) {
      const file = fileInput[0]
      const reader = new FileReader()
      reader.onloadend = () => setFilePreview(reader.result as string)
      reader.readAsDataURL(file)
    } else {
      setFilePreview(null)
    }
  }, [fileInput])

  const fetchEvents = async () => {
    try {
      setLoading(true)
      const data = await getEventsForAdmin()
      const list = Array.isArray(data) ? data : []
      setEvents(list)
      if (typesEvent) {
        const refreshed = list.find((e) => e.id === typesEvent.id) || null
        setTypesEvent(refreshed)
      }
    } catch (err: any) {
      setError('Failed to fetch events')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = async (data: any) => {
    try {
      setUploading(true)
      setError('')

      let imageUrl = data.image_url || undefined
      if (data.file && data.file.length > 0) {
        const formData = new FormData()
        formData.append('file', data.file[0])
        formData.append('folder', 'trfc_events')
        const result = await uploadImage(formData)
        imageUrl = result.url
      }

      const payload = {
        title: data.title,
        description: data.description,
        event_date: data.event_date,
        location: data.location,
        image_url: imageUrl,
        installments_enabled: Boolean(data.installments_enabled),
        payment_deadline_days: optionalNumber(data.payment_deadline_days),
        member_priority_pct: optionalNumber(data.member_priority_pct),
        member_early_booking: Boolean(data.member_early_booking),
        capacity: optionalNumber(data.capacity),
        zone_ids: zoneIds,
        points_kind: data.points_kind || 'none',
      }

      if (editingId) {
        await updateEvent(editingId, {
          ...payload,
          is_active: Boolean(data.is_active),
        })
      } else {
        await createEvent(payload)
      }
      setShowModal(false)
      setEditingId(null)
      setFilePreview(null)
      reset()
      fetchEvents()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save event')
    } finally {
      setUploading(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteId) return
    try {
      await deleteEvent(deleteId)
      fetchEvents()
    } catch (err: any) {
      setError('Failed to delete event')
      console.error(err)
    } finally {
      setDeleteId(null)
    }
  }

  const handleEdit = (event: AdminEvent) => {
    setEditingId(event.id)
    setFilePreview(null)
    reset({
      ...event,
      event_date: toDatetimeLocalValue(event.event_date),
      installments_enabled: Number(event.installments_allowed ?? 0) > 0,
      payment_deadline_days: event.payment_deadline_days ?? '',
      member_priority_pct: event.member_priority_pct ?? '',
      member_early_booking: Boolean(event.member_early_booking),
      capacity: event.capacity ?? '',
      points_kind: event.points_kind || (event.is_community_run ? 'common_run' : 'none'),
    })
    setZoneIds((event.zones ?? []).map((z) => z.id))
    setShowModal(true)
  }

  const confirmCancelEvent = async () => {
    if (!cancelTarget) return
    try {
      setCancelling(true)
      setError('')
      const result = await cancelEventByTrfc(cancelTarget.id, cancelReason.trim())
      setNotice(
        `${cancelTarget.title} cancelled. ${result.ticketsCredited} ticket(s) became ticket value` +
          (result.guestTickets ? `; ${result.guestTickets} guest ticket(s) have no account and need follow-up.` : '.')
      )
      setCancelTarget(null)
      setCancelReason('')
      fetchEvents()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to cancel the event')
    } finally {
      setCancelling(false)
    }
  }

  const editingEvent = editingId ? events.find((e) => e.id === editingId) : undefined
  const earlyEnd = earlyWindowEnd(editingEvent?.created_at ?? new Date().toISOString())
  const earlyHint = !editingEvent
    ? `Only members can book until ${memberDateTime(earlyEnd)}. Then everyone can.`
    : earlyEnd.getTime() > Date.now()
      ? `Only members can book until ${memberDateTime(earlyEnd)}. Then everyone can.`
      : `The members-only window ended on ${memberDateTime(earlyEnd)}, 48 hours after this event was created.`

  const eventStarted = (event: AdminEvent) => new Date(event.event_date).getTime() <= Date.now()

  const openTypeModal = (event: AdminEvent, type?: AdminTicketType) => {
    setTypesEvent(event)
    setEditingType(type || null)
    setTypeForm({
      name: type?.name ?? '',
      price: type?.price ?? 0,
      capacity: type?.capacity ?? '',
      is_active: type?.is_active ?? true,
      members_only: type?.members_only ?? false,
      is_private: type?.is_private ?? false,
    })
    setShowTypeModal(true)
  }

  const copyPrivateLink = async (type: AdminTicketType) => {
    if (!type.private_url) return
    try {
      await navigator.clipboard.writeText(type.private_url)
      setCopiedTypeId(type.id)
      setNotice('Private ticket link copied')
      setTimeout(() => setCopiedTypeId((id) => (id === type.id ? null : id)), 2000)
    } catch {
      setError('Could not copy the private link')
    }
  }

  const saveType = async () => {
    if (!typesEvent) return
    const trimmedName = typeForm.name.trim()
    if (!trimmedName) {
      setError('Ticket type name is required')
      return
    }
    try {
      setSavingType(true)
      setError('')
      const payload = {
        name: trimmedName,
        price: Number(typeForm.price),
        capacity:
          typeForm.capacity === '' || typeForm.capacity === null
            ? null
            : Number(typeForm.capacity),
        is_active: typeForm.is_active,
        members_only: typeForm.members_only,
        is_private: typeForm.is_private,
      }
      const saved = editingType
        ? await updateEventTicketType(typesEvent.id, editingType.id, payload)
        : await createEventTicketType(typesEvent.id, payload)
      setShowTypeModal(false)
      setEditingType(null)
      await fetchEvents()
      if (saved.is_private && saved.private_url) {
        setNotice('Private ticket type saved — copy the link from the list to share it')
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save ticket type')
    } finally {
      setSavingType(false)
    }
  }

  const confirmDeleteType = async () => {
    if (!deleteType) return
    try {
      await deleteEventTicketType(deleteType.eventId, deleteType.typeId)
      await fetchEvents()
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete ticket type')
    } finally {
      setDeleteType(null)
    }
  }

  const confirmRegenerateLink = async () => {
    if (!regenerateType) return
    try {
      setError('')
      await regeneratePrivateTicketLink(regenerateType.eventId, regenerateType.typeId)
      await fetchEvents()
      setNotice('Private link regenerated — the old link no longer works')
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to regenerate private link')
    } finally {
      setRegenerateType(null)
    }
  }

  if (loading) {
    return <div className="text-lg text-gray-600 dark:text-gray-400">Loading events...</div>
  }

  return (
    <div>
      <AdminPageHeader
        title="Events"
        actions={
          <button
            onClick={() => {
              setEditingId(null)
              setFilePreview(null)
              reset()
              setZoneIds([])
              setShowModal(true)
            }}
            className="flex items-center justify-center gap-2 bg-primary dark:bg-primary-dark text-white dark:text-black px-6 py-2 rounded-lg hover:opacity-90 transition w-full sm:w-auto"
          >
            <Plus size={20} />
            New Event
          </button>
        }
      />

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 px-4 py-3 rounded-lg mb-6">
          {notice}
        </div>
      )}

      <AdminResponsiveData
        isEmpty={events.length === 0}
        empty={
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-8 text-center text-gray-600 dark:text-gray-400">
            No events yet
          </div>
        }
        desktop={
          <table className="w-full min-w-[600px]">
            <thead className="bg-gray-100 dark:bg-gray-700 border-b border-gray-200 dark:border-gray-600">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Title</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Date</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Location</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Tickets</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Status</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-gray-100">Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 text-gray-900 dark:text-gray-100">
                  <td className="px-6 py-4">
                    <div>{event.title}</div>
                    <div className="mt-1"><ZoneChips zones={event.zones} /></div>
                  </td>
                  <td className="px-6 py-4">{formatEventDate(event.event_date, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                  <td className="px-6 py-4">{event.location || '—'}</td>
                  <td className="px-6 py-4">
                    <div>{formatMinPrice(event)}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      {event.ticket_types?.length || 0} type(s)
                    </div>
                    {seatSummary(event) && (
                      <div className="text-xs text-gray-500 dark:text-gray-400">{seatSummary(event)}</div>
                    )}
                    {(event.waitlist_count ?? 0) > 0 && (
                      <button
                        onClick={() => setWaitlistEvent(event)}
                        className="text-xs text-primary dark:text-primary-dark hover:underline"
                      >
                        {event.waitlist_count} on the waiting list
                      </button>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${statusLabel(event).cls}`}>
                      {statusLabel(event).text}
                    </span>
                  </td>
                  <td className="px-6 py-4 flex gap-2 flex-wrap">
                    <button
                      onClick={() => setTypesEvent(event)}
                      className="flex items-center gap-1 text-primary dark:text-primary-dark hover:opacity-80 min-h-[44px]"
                      title="Manage tickets"
                    >
                      <Ticket size={18} />
                    </button>
                    <Link
                      to={`/admin/events/${event.id}/planner`}
                      className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:opacity-80 min-h-[44px]"
                      title="Event planner"
                    >
                      <Calculator size={18} />
                    </Link>
                    <button onClick={() => handleEdit(event)} className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 min-h-[44px]">
                      <Edit2 size={18} />
                    </button>
                    {eventStarted(event) && (
                      <button onClick={() => setScanEventId(event.id)} className="flex items-center gap-1 text-gray-700 dark:text-gray-300 hover:opacity-80 min-h-[44px]" title="Scan list">
                        <ClipboardCheck size={18} />
                      </button>
                    )}
                    {eventStarted(event) && !event.cancelled_at && (
                      <button onClick={() => setSettlementEventId(event.id)} className="flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:opacity-80 min-h-[44px]" title="Captains' profit share">
                        <Coins size={18} />
                      </button>
                    )}
                    {eventStarted(event) && !event.cancelled_at && (
                      <button onClick={() => setFeedbackEventId(event.id)} className="flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:opacity-80 min-h-[44px]" title="Send feedback email">
                        <Mail size={18} />
                      </button>
                    )}
                    {!event.cancelled_at && (
                      <button onClick={() => setCancelTarget(event)} className="flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:opacity-80 min-h-[44px]" title="Cancel event (TRFC)">
                        <Ban size={18} />
                      </button>
                    )}
                    <button onClick={() => setDeleteId(event.id)} className="flex items-center gap-1 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 min-h-[44px]">
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
        mobile={events.map((event) => (
          <AdminMobileCard
            key={event.id}
            footer={
              <>
                <button onClick={() => setTypesEvent(event)} className="flex items-center gap-1 text-primary dark:text-primary-dark min-h-[44px] px-3">
                  <Ticket size={18} /> Tickets
                </button>
                <Link to={`/admin/events/${event.id}/planner`} className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 min-h-[44px] px-3">
                  <Calculator size={18} /> Planner
                </Link>
                <button onClick={() => handleEdit(event)} className="flex items-center gap-1 text-blue-600 dark:text-blue-400 min-h-[44px] px-3">
                  <Edit2 size={18} /> Edit
                </button>
                {eventStarted(event) && (
                  <button onClick={() => setScanEventId(event.id)} className="flex items-center gap-1 text-gray-700 dark:text-gray-300 min-h-[44px] px-3">
                    <ClipboardCheck size={18} /> Scan list
                  </button>
                )}
                {eventStarted(event) && !event.cancelled_at && (
                  <button onClick={() => setSettlementEventId(event.id)} className="flex items-center gap-1 text-amber-600 dark:text-amber-400 min-h-[44px] px-3">
                    <Coins size={18} /> Share
                  </button>
                )}
                {eventStarted(event) && !event.cancelled_at && (
                  <button onClick={() => setFeedbackEventId(event.id)} className="flex items-center gap-1 text-sky-600 dark:text-sky-400 min-h-[44px] px-3">
                    <Mail size={18} /> Feedback
                  </button>
                )}
                {!event.cancelled_at && (
                  <button onClick={() => setCancelTarget(event)} className="flex items-center gap-1 text-orange-600 dark:text-orange-400 min-h-[44px] px-3">
                    <Ban size={18} /> Cancel
                  </button>
                )}
                <button onClick={() => setDeleteId(event.id)} className="flex items-center gap-1 text-red-600 dark:text-red-400 min-h-[44px] px-3">
                  <Trash2 size={18} /> Delete
                </button>
              </>
            }
          >
            <p className="font-semibold text-gray-900 dark:text-white">{event.title}</p>
            <AdminMobileCardRow label="Date" value={formatEventDate(event.event_date, { year: 'numeric', month: 'short', day: 'numeric' })} />
            <AdminMobileCardRow label="Location" value={event.location || '—'} />
            <AdminMobileCardRow label="Tickets" value={formatMinPrice(event)} />
            {seatSummary(event) && <AdminMobileCardRow label="Seats" value={seatSummary(event)} />}
            {(event.waitlist_count ?? 0) > 0 && (
              <AdminMobileCardRow
                label="Waiting list"
                value={
                  <button onClick={() => setWaitlistEvent(event)} className="text-primary dark:text-primary-dark underline">
                    {event.waitlist_count} waiting
                  </button>
                }
              />
            )}
            <AdminMobileCardRow label="Zones" value={<ZoneChips zones={event.zones} />} />
            <AdminMobileCardRow
              label="Status"
              value={
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusLabel(event).cls}`}>
                  {statusLabel(event).text}
                </span>
              }
            />
          </AdminMobileCard>
        ))}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full max-h-[85vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{editingId ? 'Edit Event' : 'New Event'}</h2>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Title *</label>
                <input
                  type="text"
                  {...register('title', { required: 'Title is required' })}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
                {errors.title && <span className="text-red-600 dark:text-red-400 text-sm">{errors.title.message as string}</span>}
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Description</label>
                <textarea
                  {...register('description')}
                  rows={6}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Event type</label>
                <select
                  {...register('points_kind')}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                >
                  <option value="none">Not set</option>
                  <option value="zone_run">Free zonal walk or run</option>
                  <option value="common_run">Community run</option>
                  <option value="hike">Hike</option>
                  <option value="fit_fest">Fit Fest</option>
                  <option value="marathon">Marathon</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Date *</label>
                <input
                  type="datetime-local"
                  {...register('event_date', { required: 'Date is required' })}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
                {errors.event_date && <span className="text-red-600 dark:text-red-400 text-sm">{errors.event_date.message as string}</span>}
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Location</label>
                <input
                  type="text"
                  {...register('location')}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="space-y-3 border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                <label className="flex items-center gap-2">
                  <input type="checkbox" {...register('installments_enabled')} className="w-4 h-4" />
                  <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Paying in parts allowed</span>
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Members pay 30% first (rounded up to KSh 10) and choose dates for the rest. Everything is due by the
                  deadline below; the QR ticket is issued once fully paid.
                </p>
                <div>
                  <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">
                    Full payment due (days before the event)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    {...register('payment_deadline_days')}
                    placeholder="Default from ticket rules (3)"
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Total seats</label>
                  <input type="number" min={0} {...register('capacity')} placeholder="No limit" className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Member priority %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    {...register('member_priority_pct')}
                    placeholder="0 = none"
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 -mt-2">
                For hikes, e.g. 40: that share of seats is held for active members until 7 days before the event, then
                opened to everyone. Needs a seat total.
              </p>

              <div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" {...register('member_early_booking')} className="w-4 h-4" />
                  <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Members book first (48 hours from creation)
                  </span>
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{earlyHint}</p>
              </div>

              <div>
                <span className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Zones</span>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                  Captains of these zones can confirm the scan list. Leave empty for admin only.
                </p>
                <div className="flex flex-wrap gap-2">
                  {zones.map((zone) => {
                    const on = zoneIds.includes(zone.id)
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setZoneIds(on ? zoneIds.filter((id) => id !== zone.id) : [...zoneIds, zone.id])}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                          on
                            ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border-emerald-300'
                            : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        {zone.name}
                      </button>
                    )
                  })}
                  {zones.length === 0 && <span className="text-xs text-gray-500">No zones set up yet.</span>}
                </div>
              </div>

              <p className="text-sm text-gray-500 dark:text-gray-400">
                After creating the event, use Manage tickets to add ticket types and prices.
              </p>

              <div className="space-y-2">
                <div>
                  <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Upload Image</label>
                  <input
                    type="file"
                    accept="image/*"
                    {...register('file')}
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                  {filePreview && (
                    <div className="mt-2 relative w-full h-32 bg-gray-100 dark:bg-gray-700 rounded-lg overflow-hidden">
                      <img src={filePreview} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                  {!filePreview && editingId && watch('image_url') && (
                    <div className="mt-2 relative w-full h-32 bg-gray-100 dark:bg-gray-700 rounded-lg overflow-hidden">
                      <img src={watch('image_url')} alt="Current" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>

                <div className="text-center text-gray-500 dark:text-gray-400 text-sm">OR</div>

                <div>
                  <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Image URL</label>
                  <input
                    type="url"
                    {...register('image_url')}
                    placeholder="https://example.com/image.jpg"
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              {editingId && (
                <div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      {...register('is_active')}
                      className="w-4 h-4"
                    />
                    <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Active</span>
                  </label>
                </div>
              )}

              <div className="flex gap-2 justify-end pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false)
                    setFilePreview(null)
                    reset()
                  }}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-2 bg-primary dark:bg-primary-dark text-white dark:text-black rounded-lg hover:opacity-90 disabled:opacity-50"
                >
                  {uploading ? 'Saving...' : editingId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {typesEvent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-lg w-full max-h-[85vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Ticket types</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">{typesEvent.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setTypesEvent(null)}
                className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 min-h-[44px] px-2"
              >
                Close
              </button>
            </div>

            <div className="p-6 space-y-4">
              <button
                type="button"
                onClick={() => openTypeModal(typesEvent)}
                className="flex items-center gap-2 bg-primary dark:bg-primary-dark text-white dark:text-black px-4 py-2 rounded-lg hover:opacity-90"
              >
                <Plus size={16} /> Add ticket type
              </button>

              {(typesEvent.ticket_types || []).length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  No ticket types yet. Add at least one so buyers can purchase tickets.
                </p>
              ) : (
                <ul className="space-y-3">
                  {(typesEvent.ticket_types || []).map((type) => (
                    <li
                      key={type.id}
                      className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {type.name}{' '}
                          {!type.is_active && (
                            <span className="text-xs font-normal text-gray-500">(inactive)</span>
                          )}
                          {type.is_private && (
                            <span className="ml-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
                              Private
                            </span>
                          )}
                          {type.members_only && (
                            <span className="ml-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                              Members only
                            </span>
                          )}
                          {type.is_sold_out && (
                            <span className="ml-2 text-xs font-semibold text-red-600 dark:text-red-400">
                              Sold out
                            </span>
                          )}
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          KES {Number(type.price).toLocaleString()}
                          {type.capacity != null
                            ? ` · Capacity ${type.capacity}${
                                type.remaining != null ? ` · ${type.remaining} left` : ''
                              }`
                            : ' · Unlimited'}
                        </p>
                        {type.is_private && type.private_url && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 break-all">
                            {type.private_url}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {type.is_private && type.private_url && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyPrivateLink(type)}
                              className="flex items-center gap-1 text-violet-700 dark:text-violet-300 min-h-[44px] px-2 text-sm"
                              title="Copy private link"
                            >
                              <Copy size={16} />
                              {copiedTypeId === type.id ? 'Copied' : 'Copy link'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRegenerateType({ eventId: typesEvent.id, typeId: type.id })
                              }
                              className="flex items-center gap-1 text-gray-600 dark:text-gray-300 min-h-[44px] px-2 text-sm"
                              title="Regenerate private link"
                            >
                              <RefreshCw size={16} />
                              Regenerate
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openTypeModal(typesEvent, type)}
                          className="text-blue-600 dark:text-blue-400 min-h-[44px] px-2"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteType({ eventId: typesEvent.id, typeId: type.id })}
                          className="text-red-600 dark:text-red-400 min-h-[44px] px-2"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {showTypeModal && typesEvent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingType ? 'Edit ticket type' : 'Add ticket type'}
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Name *</label>
                <input
                  type="text"
                  value={typeForm.name}
                  onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                  placeholder="General, VIP, Early bird…"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Price (KES) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={typeForm.price}
                  onChange={(e) => setTypeForm({ ...typeForm, price: Number(e.target.value) })}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1 text-gray-900 dark:text-gray-100">Capacity</label>
                <input
                  type="number"
                  min={0}
                  value={typeForm.capacity}
                  onChange={(e) => setTypeForm({ ...typeForm, capacity: e.target.value })}
                  placeholder="Leave blank for unlimited"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={typeForm.is_active}
                  onChange={(e) => setTypeForm({ ...typeForm, is_active: e.target.checked })}
                  className="w-4 h-4"
                />
                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Active</span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={typeForm.members_only}
                  onChange={(e) => setTypeForm({ ...typeForm, members_only: e.target.checked })}
                  className="w-4 h-4 mt-0.5"
                />
                <span>
                  <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Members only</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    Only paid members can buy it, e.g. a members' early bird. Others see it locked.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={typeForm.is_private}
                  onChange={(e) => setTypeForm({ ...typeForm, is_private: e.target.checked })}
                  className="w-4 h-4 mt-0.5"
                />
                <span>
                  <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Private</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    Hidden from the website. Only reachable via a private link you can copy after saving.
                    Can be combined with Members only.
                  </span>
                </span>
              </label>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTypeModal(false)
                    setEditingType(null)
                  }}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingType}
                  onClick={saveType}
                  className="px-4 py-2 bg-primary dark:bg-primary-dark text-white dark:text-black rounded-lg disabled:opacity-50"
                >
                  {savingType ? 'Saving…' : editingType ? 'Update' : 'Create'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {scanEventId && (
        <ScanListPanel eventId={scanEventId} onClose={() => setScanEventId(null)} onChanged={fetchEvents} />
      )}
      {settlementEventId && (
        <EventSettlementPanel eventId={settlementEventId} onClose={() => setSettlementEventId(null)} />
      )}
      {feedbackEventId && (
        <EventFeedbackPanel eventId={feedbackEventId} onClose={() => setFeedbackEventId(null)} />
      )}
      {waitlistEvent && (
        <EventWaitlistPanel eventId={waitlistEvent.id} title={waitlistEvent.title} onClose={() => setWaitlistEvent(null)} />
      )}

      {cancelTarget && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full p-6 space-y-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Cancel {cancelTarget.title}?</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Every paid or part-paid ticket becomes ticket value straight away, payments in progress close, and nobody is
              counted as a no-show. Members are notified. This can't be undone.
            </p>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              placeholder='Reason shown to members, e.g. "Heavy rain on the trail"'
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setCancelTarget(null)
                  setCancelReason('')
                }}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg"
              >
                Keep event
              </button>
              <button
                type="button"
                onClick={confirmCancelEvent}
                disabled={cancelling || cancelReason.trim().length < 3}
                className="px-4 py-2 bg-red-600 text-white rounded-lg disabled:opacity-50"
              >
                {cancelling ? 'Cancelling…' : 'Cancel event'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmDialog
        open={deleteId !== null}
        title="Delete event"
        message="Are you sure you want to delete this event? This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />

      <AdminConfirmDialog
        open={deleteType !== null}
        title="Delete ticket type"
        message="Delete this ticket type? If it has purchases it will be deactivated instead."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={confirmDeleteType}
        onCancel={() => setDeleteType(null)}
      />
      <AdminConfirmDialog
        open={regenerateType !== null}
        title="Regenerate private link"
        message="Create a new private link? The old link will stop working immediately."
        confirmLabel="Regenerate"
        variant="danger"
        onConfirm={confirmRegenerateLink}
        onCancel={() => setRegenerateType(null)}
      />
    </div>
  )
}
