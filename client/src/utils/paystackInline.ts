export type PaystackInlineResult =
  | { outcome: 'success'; reference: string }
  | { outcome: 'closed' }
  | { outcome: 'redirect' }

/**
 * Sends the member to Paystack hosted checkout.
 * Inline popup is skipped for now (redirect is more reliable on localhost).
 */
export async function openPaystackCheckout(opts: {
  publicKey: string
  accessCode: string
  authorizationUrl: string
  reference: string
}): Promise<PaystackInlineResult> {
  window.location.assign(opts.authorizationUrl)
  return { outcome: 'redirect' }
}
