import { Request, Response } from 'express'
import { getClient, query } from '../config/db.js'
import { config } from '../config/env.js'
import {
  generateQRCodeBuffer,
  generateQRCodeDataUrl,
  shortTicketCode,
} from '../utils/qrCodeGenerator.js'
import { generateTicketPDF } from '../utils/ticketPDFGenerator.js'
import { MPESA_PHONE_ERROR, phonesMatch, toKenyanMsisdn } from '../utils/phone.js'
import { findActiveZone } from '../utils/zones.js'
import {
  findPaidTicketsByReceipt,
  maskEmail,
  signTicketAccessToken,
  verifyTicketAccessToken,
} from '../utils/ticketLookup.js'
import {
  countGuestEmailChanges,
  MAX_GUEST_EMAIL_CHANGES,
  resendTicketBatch,
} from '../utils/ticketEmail.js'
import { annotateCancellation, cancelTicket, CancellationError } from '../utils/ticketCancellation.js'
import { annotateTransfer, transferTicket, TransferError } from '../utils/ticketTransfer.js'
import { allocateSeats, availableFor, isActiveMember, loadSeatState } from '../utils/seatPriority.js'
import { formatNairobiDate, getTicketRules } from '../utils/ticketRules.js'
import { getPerk, perkNumber } from '../utils/memberPerks.js'
import { DEFAULT_EARLY_HOURS, earlyUntil, earlyWindowOpen, formatNairobiTime } from '../utils/memberEarly.js'
import { randomUUID } from 'crypto'
import type { PoolClient } from 'pg'
import { priceCaptainOwnSeat } from '../utils/eventCaptainRewards.js'

class BookingError extends Error {
  constructor(message: string, public status = 400, public waitlist = false) {
    super(message)
  }
}

async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getClient()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

/** The active zone whose referral link this buyer signed up through, if any. */
async function resolveReferralRegion(
  client: PoolClient,
  userId: string | null,
  email: string
): Promise<string | null> {
  const result = await client.query(
    `SELECT r.id FROM users u JOIN regions r ON r.id = u.referred_by_region_id
     WHERE r.is_active = true AND ${userId ? 'u.id = $1' : 'LOWER(u.email) = $1'}
     LIMIT 1`,
    [userId ?? email]
  )
  return result.rows[0]?.id ?? null
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const FIND_TICKETS_NOT_FOUND = 'No paid tickets match that phone number and M-Pesa code'

function resolveAttendeeName(
  attendeeName: string | null | undefined,
  userName: string | null | undefined,
  email: string | null | undefined
): string {
  if (attendeeName && attendeeName.trim()) return attendeeName.trim()
  if (userName && userName.trim() && userName !== 'Guest') return userName.trim()
  if (email) {
    const local = email.split('@')[0]
    if (local) return local
  }
  return 'Guest'
}

export async function buyTicket(req: Request, res: Response) {
  try {
    const eventId = req.params.eventId || req.body.eventId
    const { quantity, phone, email, attendeeName, ticketTypeId, zoneId } = req.body
    let userId = req.user?.id ?? null

    if (userId) {
      const userCheck = await query('SELECT id FROM users WHERE id = $1', [userId])
      if (userCheck.rows.length === 0) {
        userId = null
      }
    }

    if (!eventId || !ticketTypeId || !quantity || !email || !phone || !attendeeName) {
      return res.status(400).json({
        error: 'eventId, ticketTypeId, quantity, email, phone, and attendeeName are required',
      })
    }

    const normalizedName = String(attendeeName).trim()
    if (normalizedName.length < 2 || normalizedName.length > 150) {
      return res.status(400).json({
        error: 'Attendee name must be between 2 and 150 characters',
      })
    }

    const normalizedEmail = String(email).trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'A valid email is required' })
    }

    const msisdn = toKenyanMsisdn(phone)
    if (!msisdn) {
      return res.status(400).json({ error: MPESA_PHONE_ERROR })
    }

    if (quantity <= 0 || quantity > 100) {
      return res
        .status(400)
        .json({ error: 'Quantity must be between 1 and 100' })
    }

    const zone = await findActiveZone(zoneId)
    if (!zone) {
      return res.status(400).json({ error: 'Please choose your zone' })
    }

    if (req.body.termsAccepted !== true) {
      return res.status(400).json({
        error:
          'Please accept the ticket terms (60-day ticket value, transfers only through member ticket transfer, payment deadline) to continue',
      })
    }

    const rules = await getTicketRules()
    const booked = await withTransaction(async (client) => {
      const eventResult = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId])
      if (eventResult.rows.length === 0) throw new BookingError('Event not found', 404)
      const event = eventResult.rows[0]
      if (event.cancelled_at) throw new BookingError('This event has been cancelled')

      const typeResult = await client.query(
        `SELECT * FROM event_ticket_types
         WHERE id = $1 AND event_id = $2 AND is_active = true`,
        [ticketTypeId, eventId]
      )
      if (typeResult.rows.length === 0) throw new BookingError('Ticket type not found or inactive', 404)
      const ticketType = typeResult.rows[0]

      if (ticketType.is_private) {
        const privateToken =
          typeof req.body.privateToken === 'string' ? req.body.privateToken.trim() : ''
        if (!privateToken || privateToken !== ticketType.private_token) {
          throw new BookingError(
            'This ticket is only available via its private link',
            403
          )
        }
      }

      const member = await isActiveMember(client, userId)
      if (ticketType.members_only && !member) {
        throw new BookingError('This ticket is for TRFC members. Become a member to book it.', 403)
      }
      if (!member && event.member_early_booking) {
        const perk = await getPerk(client, 'early_hikes')
        if (perk?.status === 'on') {
          const hours = perkNumber(perk, 'hours', DEFAULT_EARLY_HOURS)
          const until = earlyUntil(event, hours)
          if (until && earlyWindowOpen(event, hours)) {
            throw new BookingError(
              `Members book first. Booking opens to everyone on ${formatNairobiDate(until)}, ${formatNairobiTime(until)}.`,
              403
            )
          }
        }
      }

      if (ticketType.capacity != null) {
        const countResult = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM tickets
           WHERE ticket_type_id = $1 AND payment_status IN ('pending', 'paid', 'reserved')`,
          [ticketTypeId]
        )
        const remaining = Math.max(0, Number(ticketType.capacity) - countResult.rows[0].cnt)
        if (quantity > remaining) {
          throw new BookingError(
            remaining === 0 ? 'This ticket type is sold out' : `Only ${remaining} ticket(s) available for this type`
          )
        }
      }

      const seats = await loadSeatState(client, eventId)
      const pools = seats ? allocateSeats(seats, member, quantity) : null
      if (seats && !pools) {
        const available = availableFor(seats, member) ?? 0
        throw new BookingError(
          available === 0
            ? 'No seats are open right now. Join the waiting list and we will tell you when one opens.'
            : `Only ${available} seat(s) are open right now`,
          409,
          available === 0
        )
      }

      const referralRegionId = await resolveReferralRegion(client, userId, normalizedEmail)
      const purchaseBatchId = randomUUID()
      const ticketIds: string[] = []
      const unitPrices: number[] = []
      for (let i = 0; i < quantity; i++) {
        const priced = await priceCaptainOwnSeat({
          eventId,
          userId,
          listedPrice: Number(ticketType.price),
          basePrice: Number(ticketType.base_price ?? ticketType.price),
          seatIndex: i,
          db: client,
        })
        const ticketResult = await client.query(
          `INSERT INTO tickets
             (user_id, event_id, ticket_type_id, unit_price, purchase_batch_id, phone, email, attendee_name,
              payment_provider, payment_status, zone_id, seat_pool, referral_region_id, terms_version, terms_accepted_at,
              captain_discount_pct, captain_reward_fund)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'mpesa', 'pending', $9, $10, $11, $12, NOW(), $13, $14) RETURNING id`,
          [
            userId,
            eventId,
            ticketTypeId,
            priced.unitPrice,
            purchaseBatchId,
            msisdn,
            normalizedEmail,
            normalizedName,
            zone.id,
            pools?.[i] ?? 'open',
            referralRegionId,
            rules.termsVersion,
            priced.discountPct,
            priced.rewardFund,
          ]
        )
        ticketIds.push(ticketResult.rows[0].id)
        unitPrices.push(priced.unitPrice)
      }
      return { event, ticketType, purchaseBatchId, ticketIds, unitPrices }
    })
    const { event, ticketType, purchaseBatchId, ticketIds, unitPrices } = booked
    const unitPrice = unitPrices[0] ?? Number(ticketType.price)
    const totalPrice = unitPrices.reduce((sum, price) => sum + price, 0)

    res.status(201).json({
      purchaseBatchId,
      ticketIds,
      quantity,
      eventTitle: event.title,
      eventDate: event.event_date,
      ticketTypeId,
      ticketTypeName: ticketType.name,
      pricePerTicket: unitPrice,
      totalPrice,
      attendeeName: normalizedName,
      zoneId: zone.id,
      zoneName: zone.name,
    })
  } catch (error: unknown) {
    if (error instanceof BookingError) {
      return res.status(error.status).json({ error: error.message, waitlist: error.waitlist })
    }
    const pgError = error as { code?: string; message?: string }
    console.error('Error buying ticket:', pgError?.message ?? error)
    if (pgError?.code === '42703') {
      return res.status(500).json({
        error: 'Database schema is out of date. Restart the server to apply migrations.',
      })
    }
    res.status(500).json({ error: 'Failed to create tickets' })
  }
}

export async function getUserTickets(req: Request, res: Response) {
  try {
    const userId = req.user?.id

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const result = await query(
      `SELECT
        t.id, t.user_id, t.event_id, t.purchase_batch_id, t.payment_status, t.mpesa_receipt,
        t.checkout_request_id, t.attendee_name, t.phone, t.email, t.created_at,
        t.unit_price, t.ticket_type_id, t.attendance_status, t.checked_in_at,
        e.title as event_title, e.event_date, e.location, e.cancelled_at AS event_cancelled_at,
        COALESCE(t.unit_price, ett.price, e.price) as price,
        ett.name as ticket_type_name,
        t.zone_id, z.name as zone_name
       FROM tickets t
       JOIN events e ON t.event_id = e.id
       LEFT JOIN event_ticket_types ett ON t.ticket_type_id = ett.id
       LEFT JOIN regions z ON z.id = t.zone_id
       WHERE t.user_id = $1
       ORDER BY t.created_at DESC`,
      [userId]
    )

    res.json(await annotateTransfer(userId, await annotateCancellation(userId, result.rows)))
  } catch (error) {
    console.error('Error fetching user tickets:', error)
    res.status(500).json({ error: 'Failed to fetch tickets' })
  }
}

export async function transferMyTicket(req: Request, res: Response) {
  const userId = req.user?.id
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  try {
    res.json(await transferTicket(String(req.params.id), userId, req.body?.email))
  } catch (error) {
    if (error instanceof TransferError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error transferring ticket:', error)
    res.status(500).json({ error: 'Failed to transfer ticket' })
  }
}

export async function cancelMyTicket(req: Request, res: Response) {
  const userId = req.user?.id
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })
  try {
    const result = await cancelTicket(String(req.params.id), userId)
    res.json({
      credited: result.credited,
      noticeStatus: result.noticeStatus,
      availableFrom: result.availableFrom,
      expiresAt: result.expiresAt,
      cancelledTicketIds: result.cancelledTicketIds,
    })
  } catch (error) {
    if (error instanceof CancellationError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error cancelling ticket:', error)
    res.status(500).json({ error: 'Failed to cancel ticket' })
  }
}

export async function getTicketsByCheckoutRequestId(req: Request, res: Response) {
  try {
    const { checkoutRequestId } = req.params
    const phoneQuery = typeof req.query.phone === 'string' ? req.query.phone : undefined
    const emailQuery =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : undefined

    if (!checkoutRequestId) {
      return res.status(400).json({ error: 'checkoutRequestId is required' })
    }
    if (!phoneQuery && !emailQuery) {
      return res.status(400).json({ error: 'email or phone query parameter is required' })
    }

    const result = await query(
      `SELECT
        t.id, t.user_id, t.event_id, t.phone, t.email, t.attendee_name, t.payment_status,
        t.checkout_request_id, t.mpesa_receipt, t.unit_price, t.ticket_type_id,
        COALESCE(NULLIF(TRIM(u.name), ''), NULL) as user_name,
        e.title as event_title, e.event_date, e.location,
        COALESCE(t.unit_price, ett.price, e.price) as price,
        ett.name as ticket_type_name,
        z.name as zone_name
       FROM tickets t
       LEFT JOIN users u ON t.user_id = u.id
       JOIN events e ON t.event_id = e.id
       LEFT JOIN event_ticket_types ett ON t.ticket_type_id = ett.id
       LEFT JOIN regions z ON z.id = t.zone_id
       WHERE t.checkout_request_id = $1
       ORDER BY t.created_at ASC`,
      [checkoutRequestId]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tickets not found for this payment reference' })
    }

    const ticket = result.rows[0]
    const phoneOk = phoneQuery && ticket.phone && phonesMatch(phoneQuery, ticket.phone)
    const emailOk =
      emailQuery && ticket.email && ticket.email.toLowerCase() === emailQuery

    if (!phoneOk && !emailOk) {
      return res.status(403).json({ error: 'Email or phone does not match ticket purchase' })
    }

    const quantity = result.rows.length
    const unitPrice = Number(ticket.price)
    const totalPrice = Math.round(unitPrice * quantity)
    const attendeeName = resolveAttendeeName(
      ticket.attendee_name,
      ticket.user_name,
      ticket.email
    )

    const tickets = await Promise.all(
      result.rows.map(async (row) => {
        const name = resolveAttendeeName(row.attendee_name, row.user_name, row.email)
        let qr_data_url: string | null = null
        if (row.payment_status === 'paid') {
          qr_data_url = await generateQRCodeDataUrl({
            ticketId: row.id,
            eventId: row.event_id,
            userId: row.user_id,
          })
        }
        return {
          id: row.id,
          short_code: shortTicketCode(row.id),
          attendee_name: name,
          payment_status: row.payment_status,
          qr_data_url,
        }
      })
    )

    res.json({
      event_id: ticket.event_id,
      event_title: ticket.event_title,
      event_date: ticket.event_date,
      location: ticket.location,
      ticket_type_name: ticket.ticket_type_name || null,
      zone_name: ticket.zone_name || null,
      unit_price: unitPrice,
      quantity,
      total_price: totalPrice,
      payment_status: ticket.payment_status,
      phone: ticket.phone,
      email: ticket.email,
      attendee_name: attendeeName,
      mpesa_receipt: ticket.mpesa_receipt,
      checkout_request_id: ticket.checkout_request_id,
      tickets,
    })
  } catch (error) {
    console.error('Error fetching tickets by checkout:', error)
    res.status(500).json({ error: 'Failed to fetch ticket details' })
  }
}

export async function getTicketById(req: Request, res: Response) {
  try {
    const { id } = req.params
    const phoneQuery = typeof req.query.phone === 'string' ? req.query.phone : undefined
    const userId = req.user?.id
    const isAdmin = req.user?.role === 'admin'

    const result = await query(
      `SELECT
        t.id, t.user_id, t.event_id, t.purchase_batch_id, t.phone, t.email, t.attendee_name,
        t.payment_status, t.mpesa_receipt, t.checkout_request_id, t.created_at,
        t.unit_price, t.ticket_type_id,
        e.title as event_title, e.event_date, e.location, e.description,
        COALESCE(t.unit_price, ett.price, e.price) as price,
        ett.name as ticket_type_name,
        t.zone_id, z.name as zone_name
       FROM tickets t
       JOIN events e ON t.event_id = e.id
       LEFT JOIN event_ticket_types ett ON t.ticket_type_id = ett.id
       LEFT JOIN regions z ON z.id = t.zone_id
       WHERE t.id = $1`,
      [id]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' })
    }

    const ticket = result.rows[0]
    const isOwner = userId && ticket.user_id === userId
    const phoneVerified = phoneQuery && ticket.phone && phonesMatch(phoneQuery, ticket.phone)

    if (!isOwner && !isAdmin && !phoneVerified) {
      return res.json({
        id: ticket.id,
        status: ticket.payment_status,
        total: ticket.price,
        event_title: ticket.event_title,
        event_date: ticket.event_date,
        created_at: ticket.created_at,
      })
    }

    res.json(ticket)
  } catch (error) {
    console.error('Error fetching ticket:', error)
    res.status(500).json({ error: 'Failed to fetch ticket' })
  }
}

export async function updateTicketPaymentStatus(req: Request, res: Response) {
  try {
    const { ticketId } = req.params
    const { paymentStatus, mpesaReceipt } = req.body

    if (!paymentStatus) {
      return res.status(400).json({ error: 'paymentStatus is required' })
    }

    const result = await query(
      'UPDATE tickets SET payment_status = $1, mpesa_receipt = $2 WHERE id = $3 RETURNING *',
      [paymentStatus, mpesaReceipt || null, ticketId]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' })
    }

    res.json(result.rows[0])
  } catch (error) {
    console.error('Error updating ticket payment status:', error)
    res.status(500).json({ error: 'Failed to update ticket' })
  }
}

async function buildTicketPdfBuffer(ticketId: string) {
  const ticketResult = await query(
    `SELECT
      t.id, t.user_id, t.event_id, t.payment_status, t.phone, t.email,
      t.attendee_name, t.mpesa_receipt, t.unit_price,
      COALESCE(NULLIF(TRIM(u.name), ''), NULL) as user_name,
      e.title as event_title, e.event_date, e.location,
      COALESCE(t.unit_price, ett.price, e.price) as price,
      ett.name as ticket_type_name
     FROM tickets t
     LEFT JOIN users u ON t.user_id = u.id
     JOIN events e ON t.event_id = e.id
     LEFT JOIN event_ticket_types ett ON t.ticket_type_id = ett.id
     WHERE t.id = $1`,
    [ticketId]
  )

  if (ticketResult.rows.length === 0) {
    return null
  }

  const ticket = ticketResult.rows[0]
  if (ticket.payment_status !== 'paid') {
    return { unpaid: true as const, ticket }
  }

  const userName = resolveAttendeeName(
    ticket.attendee_name,
    ticket.user_name,
    ticket.email
  )

  const qrCodeBuffer = await generateQRCodeBuffer({
    ticketId: ticket.id,
    eventId: ticket.event_id,
    userId: ticket.user_id,
  })

  const pdfBuffer = await generateTicketPDF({
    ticketId: ticket.id,
    shortCode: shortTicketCode(ticket.id),
    eventTitle: ticket.event_title,
    eventDate: ticket.event_date,
    eventLocation: ticket.location,
    eventPrice: parseFloat(ticket.price),
    userName,
    userPhone: ticket.phone || '',
    mpesaReceipt: ticket.mpesa_receipt || null,
    supportEmail: config.contact.email,
    supportPhone: config.contact.phone,
    qrCodeBuffer,
  })

  return { unpaid: false as const, ticket, pdfBuffer, userName }
}

export async function downloadTicketPDF(req: Request, res: Response) {
  try {
    const { ticketId } = req.params
    const userId = req.user?.id
    const phoneQuery = typeof req.query.phone === 'string' ? req.query.phone : undefined
    const emailQuery =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : undefined

    if (!ticketId) {
      return res.status(400).json({ error: 'Ticket ID is required' })
    }

    const built = await buildTicketPdfBuffer(ticketId)
    if (!built) {
      return res.status(404).json({ error: 'Ticket not found' })
    }

    const ticket = built.ticket
    const isOwner = userId && ticket.user_id === userId
    const phoneOk = phoneQuery && ticket.phone && phonesMatch(phoneQuery, ticket.phone)
    const emailOk =
      emailQuery && ticket.email && ticket.email.toLowerCase() === emailQuery

    if (!isOwner && !phoneOk && !emailOk) {
      return res.status(403).json({
        error: 'Unauthorized. Sign in or verify with the email/phone used at checkout.',
      })
    }

    if (built.unpaid) {
      return res.status(403).json({
        error: 'Ticket is not yet paid. Please complete payment first.',
        status: ticket.payment_status,
      })
    }

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ticket-${shortTicketCode(ticketId)}.pdf"`
    )
    res.setHeader('Content-Length', built.pdfBuffer!.length)
    res.send(built.pdfBuffer)
  } catch (error) {
    console.error('Error downloading ticket PDF:', error)
    res.status(500).json({ error: 'Failed to generate ticket PDF' })
  }
}

export async function findTickets(req: Request, res: Response) {
  try {
    const { phone, mpesaReceipt } = (req.body || {}) as { phone?: unknown; mpesaReceipt?: unknown }
    const phoneValue = typeof phone === 'string' ? toKenyanMsisdn(phone) : null
    const receiptValue = typeof mpesaReceipt === 'string' ? mpesaReceipt.trim() : ''

    if (!phoneValue) {
      return res.status(400).json({ error: 'Enter a valid phone number, e.g. 0712 345 678' })
    }
    if (!receiptValue) {
      return res.status(400).json({ error: 'Enter the M-Pesa code from your payment SMS' })
    }

    const rows = await findPaidTicketsByReceipt(receiptValue, phoneValue)
    const ref = rows[0]?.checkout_request_id as string | undefined
    if (!ref) {
      return res.status(404).json({ error: FIND_TICKETS_NOT_FOUND })
    }

    const purchase = rows.filter((row) => row.checkout_request_id === ref)
    res.json({
      checkoutRequestId: ref,
      eventTitle: purchase[0].event_title,
      eventDate: purchase[0].event_date,
      quantity: purchase.length,
      maskedEmail: maskEmail(purchase[0].email),
      token: signTicketAccessToken(ref),
    })
  } catch (error) {
    console.error('Error finding tickets:', error)
    res.status(500).json({ error: 'Failed to look up tickets' })
  }
}

export async function updateTicketEmail(req: Request, res: Response) {
  try {
    const { token, email } = (req.body || {}) as { token?: unknown; email?: unknown }
    const ref = typeof token === 'string' ? verifyTicketAccessToken(token) : null
    if (!ref) {
      return res.status(401).json({ error: 'Your verification has expired. Look up your tickets again.' })
    }

    const newEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!EMAIL_PATTERN.test(newEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address' })
    }

    if ((await countGuestEmailChanges(ref)) >= MAX_GUEST_EMAIL_CHANGES) {
      return res.status(429).json({
        error: 'This purchase has reached the limit for email changes. Please contact support.',
      })
    }

    const result = await resendTicketBatch({ ref, newEmail, changedByType: 'guest' })
    if (!result.ok) {
      const status = result.reason === 'not_found' ? 404 : result.reason === 'cooldown' ? 429 : 502
      return res.status(status).json({ error: result.error })
    }

    res.json({ success: true, maskedEmail: maskEmail(result.email) })
  } catch (error) {
    console.error('Error updating ticket email:', error)
    res.status(500).json({ error: 'Failed to update ticket email' })
  }
}
