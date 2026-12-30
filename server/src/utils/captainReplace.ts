import { getClient } from '../config/db.js'
import { toKenyanMsisdn } from './phone.js'

export class CaptainReplaceError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

type Queryable = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>
}

async function referralCodeTaken(client: Queryable, code: string): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM captains WHERE referral_code = $1
     UNION ALL
     SELECT 1 FROM regions WHERE referral_code = $1
     LIMIT 1`,
    [code]
  )
  return result.rows.length > 0
}

async function generateReferralCode(client: Queryable, regionCode: string, name: string): Promise<string> {
  const first =
    (name.trim().split(/\s+/)[0] || 'CAPT').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'CAPT'
  for (let attempt = 0; attempt < 25; attempt++) {
    const digits = String(Math.floor(Math.random() * 90) + 10)
    const code = `${regionCode}-${first}${digits}`
    if (!(await referralCodeTaken(client, code))) return code
  }
  throw new CaptainReplaceError('Could not generate a unique referral code', 500)
}

export async function replaceCaptain(input: {
  outgoingCaptainId: string
  replacementUserId: string
}): Promise<{
  outgoingCaptainId: string
  replacementUserId: string
  regionId: string
  movedMembers: number
  movedIssues: number
  leadMoved: boolean
  promoted: boolean
}> {
  const { outgoingCaptainId, replacementUserId } = input
  if (outgoingCaptainId === replacementUserId) {
    throw new CaptainReplaceError('Choose a different person as the replacement')
  }

  const client = await getClient()
  try {
    await client.query('BEGIN')

    const outgoingResult = await client.query(
      `SELECT c.user_id, c.region_id, c.status, r.code AS region_code, r.lead_captain_id
       FROM captains c
       JOIN regions r ON r.id = c.region_id
       WHERE c.user_id = $1
       FOR UPDATE OF c`,
      [outgoingCaptainId]
    )
    const outgoing = outgoingResult.rows[0]
    if (!outgoing) {
      throw new CaptainReplaceError('Captain not found', 404)
    }

    const userResult = await client.query(
      `SELECT id, name, role, phone FROM users WHERE id = $1 FOR UPDATE`,
      [replacementUserId]
    )
    const user = userResult.rows[0]
    if (!user) throw new CaptainReplaceError('Replacement user not found', 404)
    if (user.role === 'admin' || user.role === 'scanner') {
      throw new CaptainReplaceError(
        `This user is a${user.role === 'admin' ? 'n' : ''} ${user.role} and cannot become a captain`
      )
    }

    const replacementCaptain = await client.query(
      `SELECT user_id, region_id, status FROM captains WHERE user_id = $1 FOR UPDATE`,
      [replacementUserId]
    )
    const existing = replacementCaptain.rows[0]
    let promoted = false

    if (existing) {
      if (existing.status !== 'active') {
        throw new CaptainReplaceError('A suspended captain cannot take over this zone')
      }
      if (existing.region_id !== outgoing.region_id) {
        throw new CaptainReplaceError('The replacement must be an active captain in the same zone')
      }
    } else {
      if (user.role !== 'member') {
        throw new CaptainReplaceError('The replacement must be a member or an active captain in this zone')
      }
      const regionResult = await client.query(
        `SELECT code FROM regions WHERE id = $1 AND is_active = true`,
        [outgoing.region_id]
      )
      if (regionResult.rows.length === 0) {
        throw new CaptainReplaceError('Region not found or inactive')
      }
      const code = await generateReferralCode(
        client,
        String(regionResult.rows[0].code),
        String(user.name ?? '')
      )
      const payoutPhone = toKenyanMsisdn(user.phone as string | null)
      await client.query(
        `INSERT INTO captains (user_id, region_id, referral_code, payout_phone, status)
         VALUES ($1, $2, $3, $4, 'active')`,
        [replacementUserId, outgoing.region_id, code, payoutPhone]
      )
      await client.query(`UPDATE users SET role = 'captain' WHERE id = $1`, [replacementUserId])
      promoted = true
    }

    const movedMembers = await client.query(
      `UPDATE users
       SET captain_id = $1
       WHERE captain_id = $2 AND id <> $1
       RETURNING id`,
      [replacementUserId, outgoingCaptainId]
    )
    const movedIssues = await client.query(
      `UPDATE member_issues
       SET captain_id = $1
       WHERE captain_id = $2 AND status = 'open'
       RETURNING id`,
      [replacementUserId, outgoingCaptainId]
    )

    const leadMoved = outgoing.lead_captain_id === outgoingCaptainId
    if (leadMoved) {
      await client.query(`UPDATE regions SET lead_captain_id = $1 WHERE id = $2`, [
        replacementUserId,
        outgoing.region_id,
      ])
    }

    await client.query(`UPDATE captains SET status = 'suspended' WHERE user_id = $1`, [outgoingCaptainId])
    await client.query(`UPDATE users SET role = 'member' WHERE id = $1`, [outgoingCaptainId])
    if (!leadMoved) {
      await client.query(`UPDATE regions SET lead_captain_id = NULL WHERE lead_captain_id = $1`, [
        outgoingCaptainId,
      ])
    }

    await client.query('COMMIT')
    return {
      outgoingCaptainId,
      replacementUserId,
      regionId: String(outgoing.region_id),
      movedMembers: movedMembers.rows.length,
      movedIssues: movedIssues.rows.length,
      leadMoved,
      promoted,
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
