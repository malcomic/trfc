/** Mask a Kenyan MSISDN for waiting screens (e.g. 2547… → 07XX XXX XXX style). */
export function maskPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  let local = digits
  if (local.startsWith('254') && local.length >= 12) local = `0${local.slice(3)}`
  if (local.length < 4) return phone || 'your phone'
  const head = local.slice(0, 2)
  const tail = local.slice(-3)
  return `${head}XX XXX ${tail}`
}
