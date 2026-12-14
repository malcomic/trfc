import { describe, it, expect } from 'vitest'
import {
  classifyPaymentStatus,
  isPaymentFailed,
  isPaymentSuccess,
} from '../../utils/paymentPollStatus'

describe('classifyPaymentStatus', () => {
  it('does not treat ResponseCode 0 as success while ResultCode is still pending/cancel', () => {
    expect(
      classifyPaymentStatus({
        ResponseCode: '0',
        ResultCode: '1032',
      })
    ).toBe('failed')

    expect(
      isPaymentSuccess({
        ResponseCode: '0',
        ResultCode: '1032',
      })
    ).toBe(false)
  })

  it('succeeds when payment_status is paid', () => {
    expect(classifyPaymentStatus({ payment_status: 'paid', ResponseCode: '0' })).toBe('success')
  })

  it('succeeds when ResultCode is 0', () => {
    expect(classifyPaymentStatus({ ResultCode: 0 })).toBe('success')
    expect(classifyPaymentStatus({ ResultCode: '0' })).toBe('success')
  })

  it('keeps server pending shape (ResultCode 1032 + payment_status pending) as pending', () => {
    expect(
      classifyPaymentStatus({
        ResultCode: '1032',
        payment_status: 'pending',
        ResponseCode: '0',
      })
    ).toBe('pending')
    expect(
      isPaymentFailed({
        ResultCode: '1032',
        payment_status: 'pending',
      })
    ).toBe(false)
  })

  it('fails on bare cancel/fail codes without payment_status pending', () => {
    expect(classifyPaymentStatus({ ResultCode: '1032' })).toBe('failed')
    expect(classifyPaymentStatus({ ResultCode: 1 })).toBe('failed')
    expect(classifyPaymentStatus({ ResultCode: -1 })).toBe('failed')
    expect(classifyPaymentStatus({ ResultCode: '1037' })).toBe('failed')
    expect(classifyPaymentStatus({ payment_status: 'failed' })).toBe('failed')
  })

  it('stays pending for unknown non-terminal codes', () => {
    expect(classifyPaymentStatus({ ResultCode: '4999' })).toBe('pending')
    expect(classifyPaymentStatus({})).toBe('pending')
  })
})
