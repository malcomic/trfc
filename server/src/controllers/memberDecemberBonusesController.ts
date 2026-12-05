import { Request, Response } from 'express'
import { query } from '../config/db.js'
import { signedPdfUrl } from '../utils/cloudinary.js'
import {
  DEFAULT_BONUS_TITLES,
  type BonusNumber,
  loadGrantedBonusNumbers,
  loadPublishedBonusGuide,
  memberBonusFromGrant,
  parseBonusNumber,
} from '../utils/decemberBonusGuides.js'

export const BONUS_NOT_GRANTED_ERROR = 'This bonus is not on your account'
export const BONUS_NOT_READY_ERROR = 'This bonus guide is not available yet'

export async function listMyDecemberBonuses(req: Request, res: Response) {
  try {
    const granted = await loadGrantedBonusNumbers(req.user!.id)
    if (granted.length === 0) return res.json([])

    const result = await query(
      `SELECT * FROM december_bonus_guides WHERE bonus_number = ANY($1::smallint[])`,
      [granted]
    )
    const byNumber = new Map(result.rows.map((row: any) => [Number(row.bonus_number), row]))

    res.json(
      granted.map((n) =>
        memberBonusFromGrant(
          n,
          byNumber.get(n) ?? null,
          DEFAULT_BONUS_TITLES[n as BonusNumber] ?? `Bonus ${n}`
        )
      )
    )
  } catch (error) {
    console.error('Failed to load December bonuses:', error)
    res.status(500).json({ error: 'Failed to load your December bonuses' })
  }
}

export async function downloadDecemberBonus(req: Request, res: Response) {
  const bonusNumber = parseBonusNumber(req.params.n)
  if (!bonusNumber) return res.status(404).json({ error: BONUS_NOT_READY_ERROR })

  try {
    const granted = await loadGrantedBonusNumbers(req.user!.id)
    if (!granted.includes(bonusNumber)) {
      return res.status(403).json({ error: BONUS_NOT_GRANTED_ERROR })
    }

    const row = await loadPublishedBonusGuide(bonusNumber)
    if (!row) return res.status(404).json({ error: BONUS_NOT_READY_ERROR })

    res.json({ url: signedPdfUrl(row.public_id) })
  } catch (error) {
    console.error('Failed to sign December bonus download:', error)
    res.status(500).json({ error: 'Failed to prepare the download' })
  }
}
