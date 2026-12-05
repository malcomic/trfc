import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
}))
vi.mock('../../utils/cloudinary.js', () => ({
  uploadPrivatePdf: vi.fn(),
  signedPdfUrl: vi.fn(),
  deletePrivateRaw: vi.fn(),
}))

import { query } from '../../config/db.js'
import { deletePrivateRaw, signedPdfUrl, uploadPrivatePdf } from '../../utils/cloudinary.js'
import {
  downloadDecemberBonus,
  listMyDecemberBonuses,
  BONUS_NOT_GRANTED_ERROR,
  BONUS_NOT_READY_ERROR,
} from '../../controllers/memberDecemberBonusesController.js'
import {
  deleteDecemberBonusGuide,
  upsertDecemberBonusGuide,
} from '../../controllers/adminDecemberBonusGuidesController.js'
import {
  DEFAULT_BONUS_TITLES,
  adminBonusSlotFromRow,
  memberBonusFromGrant,
  parseBonusGuideUpdate,
  parseBonusNumber,
  resolveBonusTitle,
} from '../../utils/decemberBonusGuides.js'

const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj')
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

const guideRow = {
  bonus_number: 1,
  title: 'No-Nerves Busy Members First-Week Guide',
  description: 'Start strong',
  public_id: 'trfc/december-bonus-guides/one.pdf',
  file_name: 'First-Week Guide.pdf',
  bytes: 4096,
  is_published: true,
  created_at: '2026-12-05T00:00:00Z',
  updated_at: '2026-12-05T00:00:00Z',
}

function mockRes() {
  const res: any = {}
  res.status = vi.fn(() => res)
  res.json = vi.fn(() => res)
  return res
}

beforeEach(() => {
  vi.mocked(query).mockReset()
  vi.mocked(uploadPrivatePdf).mockReset()
  vi.mocked(signedPdfUrl).mockReset()
  vi.mocked(deletePrivateRaw).mockReset().mockResolvedValue(undefined)
})

describe('december bonus helpers', () => {
  it('parses bonus numbers 1–6 only', () => {
    expect(parseBonusNumber('3')).toBe(3)
    expect(parseBonusNumber(6)).toBe(6)
    expect(parseBonusNumber(0)).toBeNull()
    expect(parseBonusNumber(7)).toBeNull()
    expect(parseBonusNumber('x')).toBeNull()
  })

  it('parses publish updates from multipart strings', () => {
    expect(parseBonusGuideUpdate({ isPublished: 'true' })).toEqual({
      ok: true,
      value: { isPublished: true },
    })
    expect(parseBonusGuideUpdate({ title: '  Hello  ' }).ok).toBe(true)
  })

  it('falls back to default titles', () => {
    expect(resolveBonusTitle(6, undefined, null)).toEqual({
      ok: true,
      value: DEFAULT_BONUS_TITLES[6],
    })
  })

  it('maps empty admin slots and member grant rows', () => {
    expect(adminBonusSlotFromRow(null, 2).uploaded).toBe(false)
    expect(adminBonusSlotFromRow(guideRow, 1).uploaded).toBe(true)
    expect(memberBonusFromGrant(1, guideRow, DEFAULT_BONUS_TITLES[1]).downloadable).toBe(true)
    expect(memberBonusFromGrant(1, { ...guideRow, is_published: false }, DEFAULT_BONUS_TITLES[1]).downloadable).toBe(
      false
    )
  })
})

describe('listMyDecemberBonuses', () => {
  it('returns only granted bonuses with downloadable flags', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({
        rows: [{ bonuses_granted: { grantedAt: 'x', bonusNumbers: [1, 6], offerEndsAt: '2027-01-01' } }],
      } as any)
      .mockResolvedValueOnce({ rows: [guideRow] } as any)

    const res = mockRes()
    await listMyDecemberBonuses({ user: { id: USER } } as any, res)
    expect(res.json).toHaveBeenCalledWith([
      expect.objectContaining({ bonusNumber: 1, downloadable: true }),
      expect.objectContaining({ bonusNumber: 6, downloadable: false, title: DEFAULT_BONUS_TITLES[6] }),
    ])
  })

  it('returns an empty list when nothing was granted', async () => {
    vi.mocked(query).mockResolvedValueOnce({ rows: [{ bonuses_granted: null }] } as any)
    const res = mockRes()
    await listMyDecemberBonuses({ user: { id: USER } } as any, res)
    expect(res.json).toHaveBeenCalledWith([])
  })
})

describe('downloadDecemberBonus', () => {
  it('returns a signed URL when granted and published', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({
        rows: [{ bonuses_granted: { bonusNumbers: [1, 2, 3], offerEndsAt: '2027-01-01', grantedAt: 'x' } }],
      } as any)
      .mockResolvedValueOnce({ rows: [guideRow] } as any)
    vi.mocked(signedPdfUrl).mockReturnValue('https://signed.example/one.pdf')

    const res = mockRes()
    await downloadDecemberBonus({ user: { id: USER }, params: { n: '1' } } as any, res)
    expect(res.json).toHaveBeenCalledWith({ url: 'https://signed.example/one.pdf' })
  })

  it('forbids download when the bonus was not granted', async () => {
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ bonuses_granted: { bonusNumbers: [2], offerEndsAt: '2027-01-01', grantedAt: 'x' } }],
    } as any)

    const res = mockRes()
    await downloadDecemberBonus({ user: { id: USER }, params: { n: '1' } } as any, res)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ error: BONUS_NOT_GRANTED_ERROR })
  })

  it('returns 404 when the PDF is missing or unpublished', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({
        rows: [{ bonuses_granted: { bonusNumbers: [1], offerEndsAt: '2027-01-01', grantedAt: 'x' } }],
      } as any)
      .mockResolvedValueOnce({ rows: [] } as any)

    const res = mockRes()
    await downloadDecemberBonus({ user: { id: USER }, params: { n: '1' } } as any, res)
    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({ error: BONUS_NOT_READY_ERROR })
  })
})

describe('admin upsertDecemberBonusGuide', () => {
  it('requires a PDF on first upload', async () => {
    vi.mocked(query).mockResolvedValueOnce({ rows: [] } as any)
    const res = mockRes()
    await upsertDecemberBonusGuide(
      { user: { id: USER }, params: { n: '1' }, body: { title: 'Guide' }, file: undefined } as any,
      res
    )
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'Choose a PDF to upload' })
  })

  it('upserts a new published bonus PDF', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [] } as any)
      .mockResolvedValueOnce({ rows: [{ ...guideRow, is_published: false }] } as any)
    vi.mocked(uploadPrivatePdf).mockResolvedValue({ publicId: 'trfc/december-bonus-guides/new.pdf', bytes: 100 })

    const res = mockRes()
    await upsertDecemberBonusGuide(
      {
        user: { id: USER },
        params: { n: '1' },
        body: { title: 'First-Week Guide', isPublished: 'false' },
        file: { buffer: PDF, originalname: 'week1.pdf' },
      } as any,
      res
    )

    expect(uploadPrivatePdf).toHaveBeenCalled()
    expect(String(vi.mocked(query).mock.calls[1][0])).toContain('INSERT INTO december_bonus_guides')
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ bonusNumber: 1, uploaded: true }))
  })

  it('deletes Cloudinary asset when removing a slot', async () => {
    vi.mocked(query).mockResolvedValueOnce({
      rows: [{ public_id: 'trfc/december-bonus-guides/one.pdf' }],
    } as any)
    const res = mockRes()
    await deleteDecemberBonusGuide({ params: { n: '1' } } as any, res)
    expect(deletePrivateRaw).toHaveBeenCalledWith('trfc/december-bonus-guides/one.pdf')
    expect(res.json).toHaveBeenCalledWith({ ok: true })
  })
})
