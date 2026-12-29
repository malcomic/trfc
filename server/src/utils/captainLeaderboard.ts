import { query } from '../config/db.js'
import {
  appendCaptainPoints,
  getCaptainPointsSettings,
  nairobiMonthKey,
} from './captainPoints.js'

export interface LeaderboardRow {
  captainId: string
  name: string
  zone: string | null
  share: number
  monthScore: number
  seasonTotal: number
  monthPlace: number
  seasonPlace: number
  cotmPlace: number | null
  cotmPoints: number | null
}

export interface RankedScore {
  captainId: string
  name: string
  score: number
}

function roundShare(rate: number): number {
  return Math.round(rate * 10000) / 10000
}

/** Competition ranking: ties share a place, the next place skips (1, 1, 3). */
export function competitionRanks<T extends RankedScore>(rows: T[]): Array<T & { place: number }> {
  const sorted = [...rows].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  let place = 0
  let seen = 0
  let lastScore: number | null = null
  return sorted.map((row) => {
    seen += 1
    if (lastScore === null || row.score !== lastScore) {
      place = seen
      lastScore = row.score
    }
    return { ...row, place }
  })
}

export function filterSameShare<T extends { share: number }>(rows: T[], rate: number): T[] {
  const share = roundShare(rate)
  return rows.filter((row) => roundShare(row.share) === share)
}

function bonusForPlace(place: number, settings: { cotmFirstPoints: number; cotmSecondPoints: number; cotmThirdPoints: number }) {
  if (place === 1) return settings.cotmFirstPoints
  if (place === 2) return settings.cotmSecondPoints
  if (place === 3) return settings.cotmThirdPoints
  return 0
}

async function monthIsClosed(month: string): Promise<boolean> {
  const result = await query(`SELECT status FROM captain_month_closes WHERE month = $1`, [month])
  return result.rows[0]?.status === 'closed'
}

async function loadActiveCaptainRows() {
  const result = await query(
    `SELECT c.user_id, u.name, c.commission_rate::float AS share, r.name AS zone
     FROM captains c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN regions r ON r.id = c.region_id
     WHERE c.status = 'active'
     ORDER BY u.name`
  )
  return result.rows as Array<{ user_id: string; name: string; share: number; zone: string | null }>
}

async function loadMonthScores(month: string, closed: boolean): Promise<Map<string, number>> {
  const scores = new Map<string, number>()
  if (closed) {
    const stored = await query(
      `SELECT captain_id, month_score FROM captain_month_results WHERE month = $1`,
      [month]
    )
    for (const row of stored.rows) scores.set(String(row.captain_id), Number(row.month_score))
    if (scores.size > 0) return scores
  }
  const live = await query(
    `SELECT c.user_id AS captain_id, COALESCE(SUM(l.points), 0)::int AS month_score
     FROM captains c
     LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month = $1
     WHERE c.status = 'active'
     GROUP BY c.user_id`,
    [month]
  )
  for (const row of live.rows) scores.set(String(row.captain_id), Number(row.month_score))
  return scores
}

async function loadSeasonTotals(startMonth: string): Promise<Map<string, number>> {
  const result = await query(
    `SELECT c.user_id AS captain_id, COALESCE(SUM(l.points), 0)::int AS season_total
     FROM captains c
     LEFT JOIN captain_points_ledger l ON l.captain_id = c.user_id AND l.month >= $1
     WHERE c.status = 'active'
     GROUP BY c.user_id`,
    [startMonth]
  )
  const totals = new Map<string, number>()
  for (const row of result.rows) totals.set(String(row.captain_id), Number(row.season_total))
  return totals
}

export async function listCotmAwards(month: string) {
  const result = await query(
    `SELECT a.*, u.name AS captain_name
     FROM captain_cotm_awards a
     JOIN users u ON u.id = a.captain_id
     WHERE a.month = $1
     ORDER BY a.place ASC, u.name`,
    [month]
  )
  return result.rows
}

async function lastClosedMonth(): Promise<string | null> {
  const result = await query(
    `SELECT month FROM captain_month_closes WHERE status = 'closed' ORDER BY month DESC LIMIT 1`
  )
  return result.rows[0]?.month ? String(result.rows[0].month).trim() : null
}

export async function loadLeaderboard(month: string) {
  const settings = await getCaptainPointsSettings()
  const closed = await monthIsClosed(month)
  const [captains, monthScores, seasonTotals, awards] = await Promise.all([
    loadActiveCaptainRows(),
    loadMonthScores(month, closed),
    loadSeasonTotals(settings.pointsStartMonth),
    listCotmAwards(month),
  ])
  const awardByCaptain = new Map(
    awards.map((row) => [String(row.captain_id), { place: Number(row.place), points: Number(row.points) }])
  )

  const monthRanked = competitionRanks(
    captains.map((c) => ({
      captainId: c.user_id,
      name: c.name,
      score: monthScores.get(c.user_id) ?? 0,
    }))
  )
  const seasonRanked = competitionRanks(
    captains.map((c) => ({
      captainId: c.user_id,
      name: c.name,
      score: seasonTotals.get(c.user_id) ?? 0,
    }))
  )
  const monthPlace = new Map(monthRanked.map((row) => [row.captainId, row.place]))
  const seasonPlace = new Map(seasonRanked.map((row) => [row.captainId, row.place]))

  const rows: LeaderboardRow[] = captains.map((c) => {
    const award = awardByCaptain.get(c.user_id)
    return {
      captainId: c.user_id,
      name: c.name,
      zone: c.zone,
      share: roundShare(Number(c.share)),
      monthScore: monthScores.get(c.user_id) ?? 0,
      seasonTotal: seasonTotals.get(c.user_id) ?? 0,
      monthPlace: monthPlace.get(c.user_id) ?? captains.length,
      seasonPlace: seasonPlace.get(c.user_id) ?? captains.length,
      cotmPlace: award?.place ?? null,
      cotmPoints: award?.points ?? null,
    }
  })

  rows.sort((a, b) => a.monthPlace - b.monthPlace || a.name.localeCompare(b.name))
  return {
    month,
    closed,
    practice: month < settings.cotmStartMonth,
    rows,
    awards,
  }
}

export async function getCaptainLeaderboard(captainId: string, month?: string) {
  const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : nairobiMonthKey()
  const rateRow = await query(
    `SELECT commission_rate::float AS share FROM captains WHERE user_id = $1`,
    [captainId]
  )
  const share = roundShare(Number(rateRow.rows[0]?.share ?? 0.1))
  const board = await loadLeaderboard(targetMonth)
  const sameShare = filterSameShare(board.rows, share)
  const monthPlaceById = new Map(
    competitionRanks(sameShare.map((row) => ({ captainId: row.captainId, name: row.name, score: row.monthScore }))).map(
      (row) => [row.captainId, row.place]
    )
  )
  const seasonPlaceById = new Map(
    competitionRanks(
      sameShare.map((row) => ({ captainId: row.captainId, name: row.name, score: row.seasonTotal }))
    ).map((row) => [row.captainId, row.place])
  )
  const rankedShare = sameShare.map((row) => ({
    ...row,
    monthPlace: monthPlaceById.get(row.captainId) ?? sameShare.length,
    seasonPlace: seasonPlaceById.get(row.captainId) ?? sameShare.length,
  }))
  const monthBoard = [...rankedShare].sort((a, b) => a.monthPlace - b.monthPlace || a.name.localeCompare(b.name))
  const seasonBoard = [...rankedShare].sort((a, b) => a.seasonPlace - b.seasonPlace || a.name.localeCompare(b.name))
  const me = rankedShare.find((row) => row.captainId === captainId) ?? null
  const closedMonth = await lastClosedMonth()
  const lastCotm = closedMonth ? await listCotmAwards(closedMonth) : []
  return {
    month: targetMonth,
    share,
    monthPlace: me?.monthPlace ?? null,
    seasonPlace: me?.seasonPlace ?? null,
    monthBoard,
    seasonBoard,
    lastClosedMonth: closedMonth,
    lastCotm,
    practice: board.practice,
  }
}

export async function awardCotm(month: string, adminId: string) {
  const settings = await getCaptainPointsSettings()
  if (month < settings.cotmStartMonth) return []

  const captains = await loadActiveCaptainRows()
  const stored = await query(
    `SELECT captain_id, month_score FROM captain_month_results WHERE month = $1`,
    [month]
  )
  const scores = new Map<string, number>()
  for (const row of stored.rows) scores.set(String(row.captain_id), Number(row.month_score))
  if (scores.size === 0) {
    const live = await loadMonthScores(month, false)
    for (const [id, score] of live) scores.set(id, score)
  }

  const ranked = competitionRanks(
    captains.map((c) => ({
      captainId: c.user_id,
      name: c.name,
      score: scores.get(c.user_id) ?? 0,
    }))
  )

  const awarded = []
  for (const row of ranked) {
    if (row.place > 3) continue
    const points = bonusForPlace(row.place, settings)
    if (points <= 0) continue

    const existing = await query(
      `SELECT * FROM captain_cotm_awards WHERE captain_id = $1 AND month = $2`,
      [row.captainId, month]
    )
    let award = existing.rows[0]
    if (!award) {
      const inserted = await query(
        `INSERT INTO captain_cotm_awards (captain_id, month, place, month_score, points)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (captain_id, month) DO NOTHING
         RETURNING *`,
        [row.captainId, month, row.place, row.score, points]
      )
      award = inserted.rows[0]
      if (!award) {
        const again = await query(
          `SELECT * FROM captain_cotm_awards WHERE captain_id = $1 AND month = $2`,
          [row.captainId, month]
        )
        award = again.rows[0]
      }
    }
    if (!award) continue

    await appendCaptainPoints({
      captainId: row.captainId,
      points: Number(award.points),
      kind: 'cotm_bonus',
      month,
      note: `Captain of the Month place ${award.place}`,
      sourceType: 'captain_cotm',
      sourceId: String(award.id),
      createdBy: adminId,
    })
    awarded.push(award)
  }
  return awarded
}
