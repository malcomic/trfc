import { describe, it, expect } from 'vitest'
import {
  isMpesaSuccessCode,
  isMpesaTerminalFailureCode,
  toNonSuccessStatusResponse,
} from '../../utils/paymentValidation.js'

describe('M-Pesa status code helpers', () => {
  it('recognizes success codes', () => {
    expect(isMpesaSuccessCode(0)).toBe(true)
    expect(isMpesaSuccessCode('0')).toBe(true)
    expect(isMpesaSuccessCode('1032')).toBe(false)
  })

  it('recognizes terminal failure codes', () => {
    expect(isMpesaTerminalFailureCode(1)).toBe(true)
    expect(isMpesaTerminalFailureCode('-1')).toBe(true)
    expect(isMpesaTerminalFailureCode('1032')).toBe(true)
    expect(isMpesaTerminalFailureCode('1037')).toBe(true)
    expect(isMpesaTerminalFailureCode('2001')).toBe(true)
    expect(isMpesaTerminalFailureCode('4999')).toBe(false)
    expect(isMpesaTerminalFailureCode(undefined)).toBe(false)
  })
})

describe('toNonSuccessStatusResponse', () => {
  it('maps terminal failures to payment_status failed without relying on ResponseCode', () => {
    expect(toNonSuccessStatusResponse('chk-1', '1032', 'Request cancelled by user')).toEqual({
      ResultCode: '1032',
      ResultDesc: 'Request cancelled by user',
      payment_status: 'failed',
      CheckoutRequestID: 'chk-1',
    })
  })

  it('maps unknown / still-processing codes to pending', () => {
    expect(toNonSuccessStatusResponse('chk-2', '4999')).toEqual({
      ResultCode: '1032',
      ResultDesc: 'Payment still pending. Complete the M-Pesa prompt on your phone.',
      payment_status: 'pending',
      CheckoutRequestID: 'chk-2',
    })
  })
})
