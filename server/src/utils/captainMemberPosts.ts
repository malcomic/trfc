import { query } from '../config/db.js'
import {
  appendCaptainPoints,
  getCaptainPointsSettings,
  nairobiMonthKey,
} from './captainPoints.js'

export class CaptainMemberPostError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
    this.name = 'CaptainMemberPostError'
  }
}

const TITLE_MIN = 3
const TITLE_MAX = 150
const BODY_MAX = 5000

async function awardedPostCount(captainId: string, month: string) {
  const result = await query(
    `SELECT COUNT(*)::int AS n FROM captain_points_ledger
     WHERE captain_id = $1 AND month = $2 AND kind = 'captain_post' AND points > 0`,
    [captainId, month]
  )
  return Number(result.rows[0]?.n ?? 0)
}

export async function publishCaptainMemberPost(input: {
  captainId: string
  kind: 'announcement' | 'motivation'
  title: string
  body: string
}) {
  if (input.kind !== 'announcement' && input.kind !== 'motivation') {
    throw new CaptainMemberPostError('Choose announcement or motivation', 400)
  }
  const title = input.title.trim()
  const body = input.body.trim()
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
    throw new CaptainMemberPostError(`The title must be between ${TITLE_MIN} and ${TITLE_MAX} characters`, 400)
  }
  if (!body) throw new CaptainMemberPostError('Write a message', 400)
  if (body.length > BODY_MAX) {
    throw new CaptainMemberPostError(`The message must be ${BODY_MAX} characters or fewer`, 400)
  }

  const inserted = await query(
    `INSERT INTO captain_member_posts (captain_id, kind, title, body)
     VALUES ($1, $2, $3, $4)
     RETURNING id, kind, title, body, published_at`,
    [input.captainId, input.kind, title, body]
  )
  const post = inserted.rows[0]
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const awarded = await awardedPostCount(input.captainId, month)
  let pointsAwarded = 0
  if (settings.captainPostPoints > 0 && awarded < settings.captainPostCap) {
    const row = await appendCaptainPoints({
      captainId: input.captainId,
      points: settings.captainPostPoints,
      kind: 'captain_post',
      sourceType: 'captain_member_post',
      sourceId: post.id,
      note: input.kind === 'motivation' ? 'Motivation post to members' : 'Announcement to members',
    })
    if (row) pointsAwarded = settings.captainPostPoints
  }
  return {
    post,
    pointsAwarded,
    awardedThisMonth: awarded + (pointsAwarded > 0 ? 1 : 0),
    cap: settings.captainPostCap,
  }
}

export async function listCaptainMemberPosts(captainId: string) {
  const settings = await getCaptainPointsSettings()
  const month = nairobiMonthKey()
  const [posts, awarded] = await Promise.all([
    query(
      `SELECT id, kind, title, body, published_at
       FROM captain_member_posts
       WHERE captain_id = $1
       ORDER BY published_at DESC
       LIMIT 40`,
      [captainId]
    ),
    awardedPostCount(captainId, month),
  ])
  return {
    posts: posts.rows,
    awardedThisMonth: awarded,
    cap: settings.captainPostCap,
    points: settings.captainPostPoints,
  }
}
