import { Request, Response } from 'express'
import { query } from '../config/db.js'
import {
  normalizeShortCode,
  parseScanPayload,
  shortMedalCode,
  shortOrderCode,
  shortTicketCode,
  verifyReceiptSignature,
} from '../utils/qrCodeGenerator.js'
import { searchTicketsForGate } from '../utils/ticketLookup.js'

type TicketStatus =
  | 'valid'
  | 'already_checked_in'
  | 'unpaid'
  | 'not_found'
  | 'wrong_event'
  | 'ambiguous'

type MedalStatus =
  | 'valid'
  | 'already_redeemed'
  | 'unpaid'
  | 'not_found'
  | 'ambiguous'

async function findTicketById(ticketId: string) {
  const result = await query(
    `SELECT t.*, e.title AS event_title, e.event_date
     FROM tickets t
     LEFT JOIN events e ON t.event_id = e.id
     WHERE t.id = $1`,
    [ticketId]
  )
  return result.rows[0] || null
}

async function findMedalById(purchaseId: string) {
  const result = await query(
    `SELECT p.*,
            t.name AS tier_name,
            t.slug AS tier_slug,
            o.distance_km
     FROM medal_purchases p
     JOIN medal_options o ON p.medal_option_id = o.id
     JOIN medal_tiers t ON o.tier_id = t.id
     WHERE p.id = $1`,
    [purchaseId]
  )
  return result.rows[0] || null
}

type OrderStatus = 'valid' | 'already_collected' | 'unpaid' | 'not_found' | 'invalid_signature'

async function findOrderById(orderId: string) {
  const result = await query(
    `SELECT o.id, o.email, o.phone, o.delivery_address, o.total_amount, o.payment_status,
            o.mpesa_receipt, o.created_at, o.collected_at, o.collected_by,
            to_char(o.delivery_date, 'YYYY-MM-DD') AS delivery_date,
            u.name AS buyer_name
     FROM orders o
     LEFT JOIN users u ON o.user_id = u.id
     WHERE o.id = $1`,
    [orderId]
  )
  const order = result.rows[0]
  if (!order) return null
  const items = await query(
    `SELECT COALESCE(p.name, 'Product') AS name, oi.quantity, oi.unit_price, oi.size, oi.distance
     FROM order_items oi
     LEFT JOIN products p ON oi.product_id = p.id
     WHERE oi.order_id = $1`,
    [orderId]
  )
  return { ...order, items: items.rows }
}

function orderResponse(row: any, status: OrderStatus) {
  return {
    kind: 'order' as const,
    status,
    order: {
      id: row.id,
      shortCode: shortOrderCode(row.id),
      buyerName: row.buyer_name || null,
      email: row.email || null,
      phone: row.phone || null,
      deliveryAddress: row.delivery_address || null,
      deliveryDate: row.delivery_date || null,
      totalAmount: Number(row.total_amount),
      paymentStatus: row.payment_status,
      mpesaReceipt: row.mpesa_receipt || null,
      createdAt: row.created_at,
      collectedAt: row.collected_at || null,
      items: (row.items || []).map((item: any) => ({
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price),
        size: item.size || null,
        distance: item.distance || null,
      })),
    },
  }
}

function deriveOrderStatus(row: any): OrderStatus {
  if (row.payment_status !== 'paid') return 'unpaid'
  if (row.collected_at) return 'already_collected'
  return 'valid'
}

async function findByShortCode(table: 'tickets' | 'medal_purchases', shortCode: string) {
  const result = await query(
    `SELECT id FROM ${table}
     WHERE REPLACE(id::text, '-', '') ILIKE $1
     LIMIT 5`,
    [`${shortCode}%`]
  )
  return result.rows
}

function ticketResponse(row: any, status: TicketStatus) {
  return {
    kind: 'ticket' as const,
    status,
    ticket: {
      id: row.id,
      shortCode: shortTicketCode(row.id),
      attendeeName: row.attendee_name || null,
      email: row.email || null,
      phone: row.phone || null,
      eventId: row.event_id,
      eventTitle: row.event_title || null,
      eventDate: row.event_date || null,
      paymentStatus: row.payment_status,
      checkedInAt: row.checked_in_at || null,
    },
  }
}

function medalResponse(row: any, status: MedalStatus) {
  return {
    kind: 'medal' as const,
    status,
    purchase: {
      id: row.id,
      shortCode: shortMedalCode(row.id),
      buyerName: row.buyer_name || null,
      email: row.email || null,
      phone: row.phone || null,
      tierName: row.tier_name || null,
      tierSlug: row.tier_slug || null,
      distanceKm: row.distance_km,
      paymentStatus: row.payment_status,
      redeemedAt: row.redeemed_at || null,
    },
  }
}

function deriveTicketStatus(row: any, eventFilterId?: string): TicketStatus {
  if (eventFilterId && row.event_id && row.event_id !== eventFilterId) {
    return 'wrong_event'
  }
  if (row.payment_status !== 'paid') return 'unpaid'
  if (row.checked_in_at) return 'already_checked_in'
  return 'valid'
}

function deriveMedalStatus(row: any): MedalStatus {
  if (row.payment_status !== 'paid') return 'unpaid'
  if (row.redeemed_at) return 'already_redeemed'
  return 'valid'
}

export async function listScanEvents(_req: Request, res: Response) {
  try {
    const result = await query(
      `SELECT id, title, event_date
       FROM events
       WHERE is_active = true
       ORDER BY event_date DESC`
    )
    res.json(result.rows)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Failed to fetch events' })
  }
}

export async function lookupScan(req: Request, res: Response) {
  try {
    const { payload, shortCode, eventId, search } = req.body as {
      payload?: string
      shortCode?: string
      eventId?: string
      search?: string
    }
    const eventFilter = typeof eventId === 'string' && eventId.trim() ? eventId.trim() : undefined

    if (typeof search === 'string' && search.trim()) {
      const rows = await searchTicketsForGate(search, eventFilter)
      if (rows.length === 0) {
        return res.json({ kind: null, status: 'not_found' })
      }
      return res.json({
        kind: 'ticket',
        status: 'matches',
        tickets: rows.map((row) => {
          const { ticket, status } = ticketResponse(row, deriveTicketStatus(row, eventFilter))
          return { ...ticket, status }
        }),
      })
    }

    let kind: 'ticket' | 'medal' | null = null
    let entityId: string | null = null

    if (payload && typeof payload === 'string') {
      const parsed = parseScanPayload(payload)
      if (!parsed) {
        const asShort = normalizeShortCode(payload)
        if (asShort) {
          const ticketHits = await findByShortCode('tickets', asShort)
          const medalHits = await findByShortCode('medal_purchases', asShort)
          const total = ticketHits.length + medalHits.length
          if (total === 0) {
            return res.json({ kind: null, status: 'not_found' })
          }
          if (total > 1 || (ticketHits.length === 1 && medalHits.length === 1)) {
            return res.json({ kind: null, status: 'ambiguous' })
          }
          if (ticketHits.length === 1) {
            kind = 'ticket'
            entityId = ticketHits[0].id
          } else {
            kind = 'medal'
            entityId = medalHits[0].id
          }
        } else {
          return res.json({ kind: null, status: 'not_found' })
        }
      } else if (parsed.kind === 'member' || parsed.kind === 'memberpass') {
        // Member passes are checked in through /checkins, which needs an event.
        return res.json({ kind: null, status: 'not_found' })
      } else if (parsed.kind === 'order') {
        const row = await findOrderById(parsed.orderId)
        if (!row) return res.json({ kind: 'order', status: 'not_found' })
        if (parsed.sig !== undefined && !verifyReceiptSignature(parsed.orderId, parsed.sig)) {
          return res.json(orderResponse(row, 'invalid_signature'))
        }
        return res.json(orderResponse(row, deriveOrderStatus(row)))
      } else {
        kind = parsed.kind
        entityId = parsed.kind === 'ticket' ? parsed.ticketId : parsed.purchaseId
      }
    } else if (shortCode && typeof shortCode === 'string') {
      const normalized = normalizeShortCode(shortCode)
      if (!normalized) {
        return res.status(400).json({ error: 'Invalid short code' })
      }

      const typeHint = (req.body as { type?: string }).type
      if (typeHint === 'medal') {
        const hits = await findByShortCode('medal_purchases', normalized)
        if (hits.length === 0) return res.json({ kind: 'medal', status: 'not_found' })
        if (hits.length > 1) return res.json({ kind: 'medal', status: 'ambiguous' })
        kind = 'medal'
        entityId = hits[0].id
      } else if (typeHint === 'ticket') {
        const hits = await findByShortCode('tickets', normalized)
        if (hits.length === 0) return res.json({ kind: 'ticket', status: 'not_found' })
        if (hits.length > 1) return res.json({ kind: 'ticket', status: 'ambiguous' })
        kind = 'ticket'
        entityId = hits[0].id
      } else {
        const ticketHits = await findByShortCode('tickets', normalized)
        const medalHits = await findByShortCode('medal_purchases', normalized)
        const total = ticketHits.length + medalHits.length
        if (total === 0) return res.json({ kind: null, status: 'not_found' })
        if (total > 1) return res.json({ kind: null, status: 'ambiguous' })
        if (ticketHits.length === 1) {
          kind = 'ticket'
          entityId = ticketHits[0].id
        } else {
          kind = 'medal'
          entityId = medalHits[0].id
        }
      }
    } else {
      return res.status(400).json({ error: 'payload or shortCode is required' })
    }

    if (!kind || !entityId) {
      return res.json({ kind: null, status: 'not_found' })
    }

    if (kind === 'ticket') {
      const row = await findTicketById(entityId)
      if (!row) return res.json({ kind: 'ticket', status: 'not_found' })
      const status = deriveTicketStatus(row, eventFilter)
      return res.json(ticketResponse(row, status))
    }

    const row = await findMedalById(entityId)
    if (!row) return res.json({ kind: 'medal', status: 'not_found' })
    return res.json(medalResponse(row, deriveMedalStatus(row)))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Lookup failed' })
  }
}

export async function admitScan(req: Request, res: Response) {
  try {
    const staffId = req.user?.id
    if (!staffId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const { kind, id, eventId } = req.body as {
      kind?: string
      id?: string
      eventId?: string
    }

    if (!kind || !id || (kind !== 'ticket' && kind !== 'medal' && kind !== 'order')) {
      return res.status(400).json({ error: 'kind and id are required' })
    }

    if (kind === 'order') {
      const existing = await findOrderById(id)
      if (!existing) {
        return res.status(404).json({ kind: 'order', status: 'not_found' })
      }
      const orderStatus = deriveOrderStatus(existing)
      if (orderStatus === 'unpaid') {
        return res.status(400).json(orderResponse(existing, 'unpaid'))
      }
      if (orderStatus === 'already_collected') {
        return res.status(409).json(orderResponse(existing, 'already_collected'))
      }

      const result = await query(
        `UPDATE orders
         SET collected_at = NOW(), collected_by = $1
         WHERE id = $2
           AND payment_status = 'paid'
           AND collected_at IS NULL
         RETURNING id`,
        [staffId, id]
      )
      const updated = await findOrderById(id)
      if (result.rows.length === 0) {
        return res.status(409).json(orderResponse(updated ?? existing, 'already_collected'))
      }
      return res.json(orderResponse(updated, 'already_collected'))
    }

    const eventFilter = typeof eventId === 'string' && eventId.trim() ? eventId.trim() : undefined

    if (kind === 'ticket') {
      const existing = await findTicketById(id)
      if (!existing) {
        return res.status(404).json({ kind: 'ticket', status: 'not_found' })
      }

      const status = deriveTicketStatus(existing, eventFilter)
      if (status === 'wrong_event') {
        return res.status(400).json(ticketResponse(existing, 'wrong_event'))
      }
      if (status === 'unpaid') {
        return res.status(400).json(ticketResponse(existing, 'unpaid'))
      }
      if (status === 'already_checked_in') {
        return res.status(409).json(ticketResponse(existing, 'already_checked_in'))
      }
      if (existing.user_id) {
        const { isCommunityRemoved } = await import('../utils/memberCare.js')
        if (await isCommunityRemoved(existing.user_id)) {
          return res.status(403).json({
            kind: 'ticket',
            status: 'removed',
            error: 'This member was removed from the community until they buy membership',
          })
        }
      }

      const result = await query(
        `UPDATE tickets
         SET checked_in_at = NOW(), checked_in_by = $1
         WHERE id = $2
           AND payment_status = 'paid'
           AND checked_in_at IS NULL
         RETURNING id, checked_in_at, checked_in_by`,
        [staffId, id]
      )

      if (result.rows.length === 0) {
        const again = await findTicketById(id)
        if (!again) return res.status(404).json({ kind: 'ticket', status: 'not_found' })
        const againStatus = deriveTicketStatus(again, eventFilter)
        return res.status(409).json(ticketResponse(again, againStatus === 'valid' ? 'already_checked_in' : againStatus))
      }

      const updated = await findTicketById(id)
      if (updated?.user_id) {
        const { clearCareOnScan } = await import('../utils/memberCare.js')
        await clearCareOnScan(updated.user_id).catch((err: Error) =>
          console.error('Member care reset failed:', err?.message || err)
        )
        const { maybeAwardFriendReferral } = await import('../utils/captainPoints.js')
        await maybeAwardFriendReferral(updated.user_id).catch((err: Error) =>
          console.error('Captain friend referral points failed:', err?.message || err)
        )
      }
      return res.json(ticketResponse(updated, 'already_checked_in'))
    }

    const existing = await findMedalById(id)
    if (!existing) {
      return res.status(404).json({ kind: 'medal', status: 'not_found' })
    }

    const medalStatus = deriveMedalStatus(existing)
    if (medalStatus === 'unpaid') {
      return res.status(400).json(medalResponse(existing, 'unpaid'))
    }
    if (medalStatus === 'already_redeemed') {
      return res.status(409).json(medalResponse(existing, 'already_redeemed'))
    }

    const result = await query(
      `UPDATE medal_purchases
       SET redeemed_at = NOW(), redeemed_by = $1
       WHERE id = $2
         AND payment_status = 'paid'
         AND redeemed_at IS NULL
       RETURNING id, redeemed_at, redeemed_by`,
      [staffId, id]
    )

    if (result.rows.length === 0) {
      const again = await findMedalById(id)
      if (!again) return res.status(404).json({ kind: 'medal', status: 'not_found' })
      return res.status(409).json(medalResponse(again, 'already_redeemed'))
    }

    const updated = await findMedalById(id)
    return res.json(medalResponse(updated, 'already_redeemed'))
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Admit failed' })
  }
}
