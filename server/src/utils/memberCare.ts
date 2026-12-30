import { query } from '../config/db.js'
import { appendCaptainPoints, getCaptainPointsSettings } from './captainPoints.js'
import { nairobiDateString } from './pointsStreak.js'

export class MemberCareError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'MemberCareError'
  }
}

export async function isCommunityRemoved(userId: string): Promise<boolean> {
  const result = await query(
    `SELECT 1 FROM member_care_state
     WHERE member_id = $1
       AND removed_at IS NOT NULL
       AND (restored_at IS NULL OR restored_at < removed_at)
     LIMIT 1`,
    [userId]
  )
  return !!result.rows[0]
}

export async function clearCareOnScan(memberId: string) {
  await query(
    `UPDATE member_care_state
     SET flagged_at = NULL, pending_removal_at = NULL
     WHERE member_id = $1
       AND (removed_at IS NULL OR (restored_at IS NOT NULL AND restored_at >= removed_at))`,
    [memberId]
  )
  await query(
    `UPDATE member_removal_requests
     SET status = 'rejected', decided_at = NOW(), note = COALESCE(note, 'Member returned before removal')
     WHERE member_id = $1 AND status = 'pending'`,
    [memberId]
  )
}

export async function syncCaptainCareState(captainId: string) {
  const { ZONE_ACTIVITY_CTES } = await import('./captainZone.js')
  const rows = await query(
    `WITH ${ZONE_ACTIVITY_CTES}
     SELECT m.id, m.status, m.captain_id, m.flagged_at
     FROM member_status m
     WHERE m.is_my_member = true`,
    [captainId]
  )

  for (const row of rows.rows) {
    if (row.status === 'flagged' || row.status === 'pending_removal') {
      await query(
        `INSERT INTO member_care_state (member_id, flagged_at)
         VALUES ($1, NOW())
         ON CONFLICT (member_id) DO UPDATE SET
           flagged_at = COALESCE(member_care_state.flagged_at, NOW())`,
        [row.id]
      )
    }
    if (row.status === 'pending_removal') {
      await query(
        `UPDATE member_care_state SET pending_removal_at = COALESCE(pending_removal_at, NOW())
         WHERE member_id = $1`,
        [row.id]
      )
      await query(
        `INSERT INTO member_removal_requests (member_id, captain_id, status)
         SELECT $1, $2, 'pending'
         WHERE NOT EXISTS (
           SELECT 1 FROM member_removal_requests WHERE member_id = $1 AND status = 'pending'
         )`,
        [row.id, captainId]
      )
    }
    if (row.status === 'active' || row.status === 'new' || row.status === 'at_risk') {
      await query(
        `UPDATE member_care_state
         SET flagged_at = NULL, pending_removal_at = NULL
         WHERE member_id = $1
           AND (removed_at IS NULL OR (restored_at IS NOT NULL AND restored_at >= removed_at))`,
        [row.id]
      )
    }
  }
}

export async function logExcuse(input: {
  captainId: string
  memberId: string
  reason: string
  startsOn?: string
  endsOn?: string
}) {
  const reason = input.reason.trim()
  if (reason.length < 3) throw new MemberCareError('Give a short reason', 400)

  const member = await query(
    `SELECT captain_id FROM users WHERE id = $1 AND captain_id = $2 AND deletion_requested_at IS NULL`,
    [input.memberId, input.captainId]
  )
  if (!member.rows[0]) throw new MemberCareError('That member is not registered under you', 403)
  if (await isCommunityRemoved(input.memberId)) {
    throw new MemberCareError('That member has been removed from the community', 400)
  }

  const today = nairobiDateString(new Date())
  const active = await query(
    `SELECT id FROM captain_member_excuses
     WHERE member_id = $1 AND ends_on >= $2::date
     LIMIT 1`,
    [input.memberId, today]
  )
  if (active.rows[0]) throw new MemberCareError('This member already has an active excuse', 400)

  const settings = await getCaptainPointsSettings()
  const startsOn = input.startsOn && /^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)
    ? input.startsOn
    : today
  let endsOn = input.endsOn && /^\d{4}-\d{2}-\d{2}$/.test(input.endsOn) ? input.endsOn : ''
  if (!endsOn) {
    const start = new Date(`${startsOn}T00:00:00Z`)
    start.setUTCDate(start.getUTCDate() + settings.excuseMaxDays - 1)
    endsOn = start.toISOString().slice(0, 10)
  }
  const startMs = Date.parse(`${startsOn}T00:00:00Z`)
  const endMs = Date.parse(`${endsOn}T00:00:00Z`)
  const days = Math.round((endMs - startMs) / 86_400_000) + 1
  if (days < 1 || days > settings.excuseMaxDays) {
    throw new MemberCareError(`Excuse can last at most ${settings.excuseMaxDays} days`, 400)
  }

  const inserted = await query(
    `INSERT INTO captain_member_excuses (captain_id, member_id, reason, starts_on, ends_on)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, starts_on, ends_on, reason`,
    [input.captainId, input.memberId, reason, startsOn, endsOn]
  )
  return inserted.rows[0]
}

export async function listFlaggedMembersAdmin() {
  const result = await query(
    `SELECT u.id, u.name, u.captain_id, cap.name AS captain_name,
            cs.flagged_at, cs.pending_removal_at, cs.removed_at, cs.restored_at
     FROM users u
     LEFT JOIN member_care_state cs ON cs.member_id = u.id
     LEFT JOIN users cap ON cap.id = u.captain_id
     WHERE u.role = 'member' AND u.deletion_requested_at IS NULL
       AND (
         cs.flagged_at IS NOT NULL
         OR cs.pending_removal_at IS NOT NULL
         OR (cs.removed_at IS NOT NULL AND (cs.restored_at IS NULL OR cs.restored_at < cs.removed_at))
       )
     ORDER BY cs.pending_removal_at DESC NULLS LAST, cs.flagged_at DESC NULLS LAST, u.name
     LIMIT 300`
  )
  return result.rows
}

export async function listPendingRemovals() {
  const result = await query(
    `SELECT r.*, u.name AS member_name, cap.name AS captain_name
     FROM member_removal_requests r
     JOIN users u ON u.id = r.member_id
     LEFT JOIN users cap ON cap.id = r.captain_id
     WHERE r.status = 'pending'
     ORDER BY r.created_at ASC`
  )
  return result.rows
}

export async function approveRemoval(requestId: string, adminId: string, note?: string) {
  const found = await query(
    `SELECT * FROM member_removal_requests WHERE id = $1 AND status = 'pending'`,
    [requestId]
  )
  if (!found.rows[0]) throw new MemberCareError('Pending removal not found', 404)
  const memberId = found.rows[0].member_id as string
  await query(
    `INSERT INTO member_care_state (member_id, removed_at, removed_by)
     VALUES ($1, NOW(), $2)
     ON CONFLICT (member_id) DO UPDATE SET
       removed_at = NOW(),
       removed_by = $2,
       restored_at = NULL`,
    [memberId, adminId]
  )
  const updated = await query(
    `UPDATE member_removal_requests
     SET status = 'approved', decided_by = $2, decided_at = NOW(), note = $3
     WHERE id = $1
     RETURNING *`,
    [requestId, adminId, note ?? null]
  )
  return updated.rows[0]
}

export async function rejectRemoval(requestId: string, adminId: string, note?: string) {
  const updated = await query(
    `UPDATE member_removal_requests
     SET status = 'rejected', decided_by = $2, decided_at = NOW(), note = $3
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [requestId, adminId, note ?? null]
  )
  if (!updated.rows[0]) throw new MemberCareError('Pending removal not found', 404)
  await query(
    `UPDATE member_care_state
     SET pending_removal_at = NULL, flagged_at = NOW()
     WHERE member_id = $1`,
    [updated.rows[0].member_id]
  )
  return updated.rows[0]
}

async function awardFlaggedReturn(userId: string, membershipId: string, note: string) {
  const captain = await query(`SELECT captain_id FROM users WHERE id = $1`, [userId])
  const captainId = captain.rows[0]?.captain_id as string | undefined
  if (!captainId) return false
  const settings = await getCaptainPointsSettings()
  const awarded = await appendCaptainPoints({
    captainId,
    points: settings.flaggedReturnPoints,
    kind: 'flagged_return',
    sourceType: 'membership',
    sourceId: membershipId,
    note,
  })
  return !!awarded
}

export async function restoreAfterMembership(userId: string, membershipId: string) {
  const state = await query(
    `SELECT removed_at, restored_at, flagged_at, pending_removal_at FROM member_care_state WHERE member_id = $1`,
    [userId]
  )
  const row = state.rows[0]
  if (!row) return null

  const currentlyRemoved =
    !!row.removed_at && !(row.restored_at && new Date(row.restored_at) >= new Date(row.removed_at))
  if (currentlyRemoved) {
    await query(
      `UPDATE member_care_state
       SET restored_at = NOW(), flagged_at = NULL, pending_removal_at = NULL
       WHERE member_id = $1`,
      [userId]
    )
    const awarded = await awardFlaggedReturn(userId, membershipId, 'Removed member returned with a membership')
    return { restored: true, awarded }
  }

  if (!row.flagged_at && !row.pending_removal_at) return null

  await query(
    `UPDATE member_care_state
     SET flagged_at = NULL, pending_removal_at = NULL
     WHERE member_id = $1`,
    [userId]
  )
  await query(
    `UPDATE member_removal_requests
     SET status = 'rejected', decided_at = NOW(), note = COALESCE(note, 'Member bought membership before removal')
     WHERE member_id = $1 AND status = 'pending'`,
    [userId]
  )
  const awarded = await awardFlaggedReturn(
    userId,
    membershipId,
    'Flagged member returned with a membership'
  )
  return { restored: false, awarded }
}
