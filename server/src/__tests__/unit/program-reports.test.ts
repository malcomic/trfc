import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/db.js', () => ({
  query: vi.fn(),
}))

vi.mock('../../utils/emailService.js', () => ({
  sendEmail: vi.fn(),
}))

import { query } from '../../config/db.js'
import { sendEmail } from '../../utils/emailService.js'
import {
  normalizeReportNote,
  notifyAdminsOfProgramReport,
  ProgramReportError,
} from '../../utils/programReports.js'

describe('program reports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires a non-empty report note', () => {
    expect(() => normalizeReportNote('')).toThrow(ProgramReportError)
    expect(normalizeReportNote('  Zoom keeps failing  ')).toBe('Zoom keeps failing')
  })

  it('emails every admin and stamps email_sent_at', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce({ rows: [{ email: 'a@trfc.test' }, { email: 'b@trfc.test' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
    vi.mocked(sendEmail).mockResolvedValue({ success: true } as never)

    const sent = await notifyAdminsOfProgramReport({
      id: 'r1',
      coachName: 'Maurice',
      programName: 'Foundations',
    })

    expect(sent).toBe(2)
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(vi.mocked(query).mock.calls[1][0]).toMatch(/email_sent_at/)
  })
})
