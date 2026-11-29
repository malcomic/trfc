import { describe, expect, it } from 'vitest'
import { maskPhoneDisplay } from '../../utils/phoneDisplay'

describe('maskPhoneDisplay', () => {
  it('masks 254 MSISDNs for waiting copy', () => {
    expect(maskPhoneDisplay('254712345678')).toBe('07XX XXX 678')
  })

  it('falls back when phone is short', () => {
    expect(maskPhoneDisplay('07')).toBe('07')
  })
})
