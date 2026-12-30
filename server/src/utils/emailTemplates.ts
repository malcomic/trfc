import { config } from '../config/env.js'
import { formatEventDate, formatEventTime } from './eventDate.js'

export interface TicketEmailItem {
  ticketId: string
}

export interface TicketBatchEmailData {
  userEmail: string
  userName: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  pricePerTicket: number
  quantity: number
  totalPaid: number
  paymentReference: string
  tickets: TicketEmailItem[]
  confirmationUrl: string
  flashSalesUrl?: string
  /** Set only for guest purchases. */
  signupUrl?: string | null
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Register link for guest buyers (never includes PII in query parameters). */
export function buildGuestSignupUrl(_details?: {
  name?: string | null
  email?: string | null
  phone?: string | null
}): string {
  const params = new URLSearchParams({ redirect: '/dashboard' })
  return `${config.frontendUrl.replace(/\/$/, '')}/register?${params.toString()}`
}

function signupSectionHTML(url: string | null | undefined): string {
  if (!url) return ''
  return `
      <div style="background:#0a0a0a;color:#ffffff;border-radius:6px;padding:18px;margin:16px 0 0;text-align:center;">
        <p style="margin:0 0 4px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">Create your free account</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#d1d5db;">
          See all your tickets and orders in one place and check out faster next time.
          Use the same email and phone and this purchase will appear in your account.
        </p>
        <a href="${escapeHtml(url)}"
           style="display:inline-block;background:#f59e0b;color:#111827;padding:10px 22px;text-decoration:none;border-radius:6px;font-weight:700;font-size:14px;">
          Create my account
        </a>
      </div>`
}

function signupSectionText(url: string | null | undefined): string {
  if (!url) return ''
  return `
CREATE YOUR FREE ACCOUNT
See all your tickets and orders in one place. Use the same email and phone and this purchase will appear in your account.
${url}
`
}

/**
 * @deprecated Prefer buildTicketBatchEmailHTML for purchase confirmations.
 * Kept for single-ticket resend compatibility.
 */
export interface EmailTemplateData {
  userEmail: string
  userName: string
  ticketId: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  eventPrice: number
  qrCodeBase64?: string
  paymentReference?: string
  flashSalesUrl?: string
}

export function buildTicketEmailHTML(data: EmailTemplateData): string {
  return buildTicketBatchEmailHTML({
    userEmail: data.userEmail,
    userName: data.userName,
    eventTitle: data.eventTitle,
    eventDate: data.eventDate,
    eventLocation: data.eventLocation,
    pricePerTicket: data.eventPrice,
    quantity: 1,
    totalPaid: data.eventPrice,
    paymentReference: data.paymentReference || data.ticketId,
    tickets: [{ ticketId: data.ticketId }],
    confirmationUrl: `${config.frontendUrl}/ticket-confirmation/${encodeURIComponent(
      data.paymentReference || data.ticketId
    )}`,
    flashSalesUrl: data.flashSalesUrl,
  })
}

export function buildTicketEmailText(data: EmailTemplateData): string {
  return buildTicketBatchEmailText({
    userEmail: data.userEmail,
    userName: data.userName,
    eventTitle: data.eventTitle,
    eventDate: data.eventDate,
    eventLocation: data.eventLocation,
    pricePerTicket: data.eventPrice,
    quantity: 1,
    totalPaid: data.eventPrice,
    paymentReference: data.paymentReference || data.ticketId,
    tickets: [{ ticketId: data.ticketId }],
    confirmationUrl: `${config.frontendUrl}/ticket-confirmation/${encodeURIComponent(
      data.paymentReference || data.ticketId
    )}`,
    flashSalesUrl: data.flashSalesUrl,
  })
}

export function buildTicketBatchEmailHTML(data: TicketBatchEmailData): string {
  const formattedDate = formatEventDate(data.eventDate)
  const formattedTime = formatEventTime(data.eventDate)
  const ticketList = data.tickets
    .map(
      (t, i) =>
        `<li style="margin: 6px 0;">Ticket ${i + 1}: <code style="font-size:12px;">${escapeHtml(t.ticketId)}</code></li>`
    )
    .join('')
  const greetingName =
    data.userName && data.userName !== 'Guest'
      ? escapeHtml(data.userName)
      : escapeHtml(data.userEmail.split('@')[0] || 'there')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Ticket confirmation</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC</p>
      <h1 style="margin:0;font-size:24px;font-weight:700;">You're confirmed</h1>
      <p style="margin:8px 0 0;font-size:14px;color:#d1d5db;">Thika Road Fitness Community</p>
    </div>

    <div style="padding:28px 24px;">
      <p style="margin:0 0 16px;font-size:16px;">Hi <strong>${greetingName}</strong>,</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#374151;">
        Your ticket purchase was successful. Your entry QR codes are in the PDF attachment${data.quantity > 1 ? 's' : ''} —
        open ${data.quantity > 1 ? 'them' : 'it'} on your phone (or print) for event entry.
        You can also view, download, and print your tickets anytime from the confirmation page below.
      </p>

      <div style="background:#f9fafb;border-left:4px solid #f59e0b;padding:16px;margin:0 0 20px;border-radius:4px;">
        <h2 style="margin:0 0 12px;font-size:16px;">Purchase summary</h2>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Event:</span> <strong>${escapeHtml(data.eventTitle)}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Date:</span> <strong>${formattedDate}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Time:</span> <strong>${formattedTime}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Venue:</span> <strong>${escapeHtml(data.eventLocation)}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Tickets:</span> <strong>${data.quantity}</strong> × KES ${data.pricePerTicket.toLocaleString('en-KE')}</p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Total paid:</span> <strong>KES ${data.totalPaid.toLocaleString('en-KE')}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Payment ref:</span> <code style="font-size:12px;">${escapeHtml(data.paymentReference)}</code></p>
      </div>

      <div style="margin:0 0 20px;">
        <h2 style="margin:0 0 8px;font-size:16px;">Your tickets</h2>
        <ul style="margin:0;padding-left:20px;font-size:14px;color:#374151;">
          ${ticketList}
        </ul>
        <p style="margin:12px 0 0;font-size:13px;color:#6b7280;">
          PDF file${data.quantity > 1 ? 's are' : ' is'} attached to this email. Each PDF has a unique QR for entry.
        </p>
      </div>

      <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;padding:14px;margin:0 0 20px;font-size:14px;color:#065f46;">
        <strong>What to bring</strong>
        <ul style="margin:8px 0 0;padding-left:20px;">
          <li>This email’s PDF ticket(s) on your phone, or a printed copy</li>
          <li>Arrive about 15 minutes early</li>
          <li>A valid ID if requested at the gate</li>
        </ul>
      </div>

      <div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:14px;margin:0 0 24px;font-size:14px;color:#92400e;">
        <strong>See you there</strong>
        <p style="margin:8px 0 0;">
          ${escapeHtml(data.eventTitle)} — ${formattedDate} at ${formattedTime}, ${escapeHtml(data.eventLocation)}.
        </p>
      </div>

      <p style="text-align:center;margin:0 0 8px;">
        <a href="${escapeHtml(data.confirmationUrl)}"
           style="display:inline-block;background:#f59e0b;color:#111827;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:700;font-size:14px;">
          View your tickets
        </a>
      </p>
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:0 0 16px;">
        Reopen this page anytime with your payment reference and the email used at checkout.
      </p>
      ${signupSectionHTML(data.signupUrl)}
      ${data.flashSalesUrl ? `
      <div style="background:#0a0a0a;color:#ffffff;border-radius:6px;padding:18px;margin:8px 0 0;text-align:center;">
        <p style="margin:0 0 4px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">Ticket-holder exclusive</p>
        <p style="margin:0 0 14px;font-size:15px;">Flash deals on official TRFC merch — available for 24 hours.</p>
        <a href="${escapeHtml(data.flashSalesUrl)}"
           style="display:inline-block;background:#f59e0b;color:#111827;padding:10px 22px;text-decoration:none;border-radius:6px;font-weight:700;font-size:14px;">
          See your flash deals
        </a>
      </div>` : ''}
    </div>

    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;">
        Questions? Email <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
        or call <a href="tel:${escapeHtml(config.contact.phone.replace(/\s+/g, ''))}" style="color:#b45309;">${escapeHtml(config.contact.phone)}</a>
      </p>
      <p style="margin:0 0 8px;">
        <a href="${escapeHtml(config.frontendUrl)}" style="color:#b45309;">Visit the TRFC website</a>
      </p>
      <p style="margin:12px 0 0;color:#9ca3af;">This is an automated message — please do not reply to this email.</p>
      <p style="margin:8px 0 0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildTicketBatchEmailText(data: TicketBatchEmailData): string {
  const formattedDate = formatEventDate(data.eventDate)
  const formattedTime = formatEventTime(data.eventDate)
  const greetingName =
    data.userName && data.userName !== 'Guest'
      ? data.userName
      : data.userEmail.split('@')[0] || 'there'
  const ticketLines = data.tickets
    .map((t, i) => `  ${i + 1}. ${t.ticketId}`)
    .join('\n')

  return `
TRFC — You're confirmed
Thika Road Fitness Community

Hi ${greetingName},

Your ticket purchase was successful. Open the attached PDF ticket(s) for your entry QR code(s).
You can also view, download, and print your tickets from the confirmation page.

PURCHASE SUMMARY
Event: ${data.eventTitle}
Date: ${formattedDate}
Time: ${formattedTime}
Venue: ${data.eventLocation}
Tickets: ${data.quantity} x KES ${data.pricePerTicket.toLocaleString('en-KE')}
Total paid: KES ${data.totalPaid.toLocaleString('en-KE')}
Payment ref: ${data.paymentReference}

YOUR TICKETS
${ticketLines}

WHAT TO BRING
- The PDF ticket(s) on your phone, or a printed copy
- Arrive about 15 minutes early
- A valid ID if requested at the gate

SEE YOU THERE
${data.eventTitle} — ${formattedDate} at ${formattedTime}, ${data.eventLocation}

View your tickets: ${data.confirmationUrl}
${signupSectionText(data.signupUrl)}${data.flashSalesUrl ? `
TICKET-HOLDER FLASH DEALS (available for 24 hours)
${data.flashSalesUrl}
` : ''}
Support: ${config.contact.email} | ${config.contact.phone}
Website: ${config.frontendUrl}

This is an automated message — please do not reply.
© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community
  `.trim()
}

export interface MedalBatchEmailData {
  userEmail: string
  userName: string
  tierName: string
  distanceKm: number
  pricePerMedal: number
  quantity: number
  totalPaid: number
  paymentReference: string
  mpesaReceipt?: string | null
  purchases: { purchaseId: string; shortCode: string }[]
  confirmationUrl: string
  /** Set only for guest purchases. */
  signupUrl?: string | null
}

export function buildMedalBatchEmailHTML(data: MedalBatchEmailData): string {
  const purchaseList = data.purchases
    .map(
      (p, i) =>
        `<li style="margin: 6px 0;">Medal ${i + 1}: <code style="font-size:12px;">${escapeHtml(p.shortCode)}</code></li>`
    )
    .join('')
  const greetingName =
    data.userName && data.userName !== 'Guest'
      ? escapeHtml(data.userName)
      : escapeHtml(data.userEmail.split('@')[0] || 'there')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Medal confirmation</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC</p>
      <h1 style="margin:0;font-size:24px;font-weight:700;">Medal confirmed</h1>
      <p style="margin:8px 0 0;font-size:14px;color:#d1d5db;">Thika Road Fitness Community</p>
    </div>

    <div style="padding:28px 24px;">
      <p style="margin:0 0 16px;font-size:16px;">Hi <strong>${greetingName}</strong>,</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#374151;">
        Your medal challenge purchase was successful. Your certificate QR code${data.quantity > 1 ? 's are' : ' is'} in the PDF attachment${data.quantity > 1 ? 's' : ''} —
        keep ${data.quantity > 1 ? 'them' : 'it'} as proof of entitlement.
        You can also view and download your certificate${data.quantity > 1 ? 's' : ''} anytime from the confirmation page below.
      </p>

      <div style="background:#f9fafb;border-left:4px solid #f59e0b;padding:16px;margin:0 0 20px;border-radius:4px;">
        <h2 style="margin:0 0 12px;font-size:16px;">Purchase summary</h2>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Medal:</span> <strong>${escapeHtml(data.tierName)}</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Distance:</span> <strong>${data.distanceKm} km</strong></p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Quantity:</span> <strong>${data.quantity}</strong> × KES ${data.pricePerMedal.toLocaleString('en-KE')}</p>
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Total paid:</span> <strong>KES ${data.totalPaid.toLocaleString('en-KE')}</strong></p>
        ${
          data.mpesaReceipt
            ? `<p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">M-Pesa receipt:</span> <strong>${escapeHtml(data.mpesaReceipt)}</strong></p>`
            : ''
        }
        <p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Payment ref:</span> <code style="font-size:12px;">${escapeHtml(data.paymentReference)}</code></p>
      </div>

      <div style="margin:0 0 20px;">
        <h2 style="margin:0 0 8px;font-size:16px;">Your medals</h2>
        <ul style="margin:0;padding-left:20px;font-size:14px;color:#374151;">
          ${purchaseList}
        </ul>
        <p style="margin:12px 0 0;font-size:13px;color:#6b7280;">
          PDF certificate${data.quantity > 1 ? 's are' : ' is'} attached. Each PDF has a unique QR for verification.
        </p>
      </div>

      <p style="text-align:center;margin:0 0 8px;">
        <a href="${escapeHtml(data.confirmationUrl)}"
           style="display:inline-block;background:#f59e0b;color:#111827;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:700;font-size:14px;">
          View your medals
        </a>
      </p>
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:0 0 16px;">
        Reopen this page anytime with your payment reference and the email used at checkout.
      </p>
      ${signupSectionHTML(data.signupUrl)}
    </div>

    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;">
        Questions? Email <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
        or call <a href="tel:${escapeHtml(config.contact.phone.replace(/\s+/g, ''))}" style="color:#b45309;">${escapeHtml(config.contact.phone)}</a>
      </p>
      <p style="margin:0 0 8px;">
        <a href="${escapeHtml(config.frontendUrl)}" style="color:#b45309;">Visit the TRFC website</a>
      </p>
      <p style="margin:12px 0 0;color:#9ca3af;">This is an automated message — please do not reply to this email.</p>
      <p style="margin:8px 0 0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildMedalBatchEmailText(data: MedalBatchEmailData): string {
  const greetingName =
    data.userName && data.userName !== 'Guest'
      ? data.userName
      : data.userEmail.split('@')[0] || 'there'
  const purchaseLines = data.purchases
    .map((p, i) => `  ${i + 1}. ${p.shortCode}`)
    .join('\n')

  return `
TRFC — Medal confirmed
Thika Road Fitness Community

Hi ${greetingName},

Your medal challenge purchase was successful. Open the attached PDF certificate(s) for your QR code(s).
You can also view and download your certificates from the confirmation page.

PURCHASE SUMMARY
Medal: ${data.tierName}
Distance: ${data.distanceKm} km
Quantity: ${data.quantity} x KES ${data.pricePerMedal.toLocaleString('en-KE')}
Total paid: KES ${data.totalPaid.toLocaleString('en-KE')}
${data.mpesaReceipt ? `M-Pesa receipt: ${data.mpesaReceipt}\n` : ''}Payment ref: ${data.paymentReference}

YOUR MEDALS
${purchaseLines}

View your medals: ${data.confirmationUrl}
${signupSectionText(data.signupUrl)}
Support: ${config.contact.email} | ${config.contact.phone}
Website: ${config.frontendUrl}

This is an automated message — please do not reply.
© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community
  `.trim()
}

export interface OrderEmailItem {
  name: string
  quantity: number
  unitPrice: number
  isFlash: boolean
  size?: string | null
  distance?: string | null
}

function formatItemOptions(item: OrderEmailItem): string {
  return [item.size ? `Size: ${item.size}` : '', item.distance ? `Distance: ${item.distance}` : '']
    .filter(Boolean)
    .join(' · ')
}

export interface OrderEmailData {
  userEmail: string
  orderNumber: string
  orderDate: string
  items: OrderEmailItem[]
  totalPaid: number
  mpesaReceipt?: string | null
  phone?: string | null
  deliveryAddress?: string | null
  /** 'YYYY-MM-DD' Wednesday the order is delivered. */
  deliveryDate?: string | null
  confirmationUrl: string
  /** Set only for guest purchases. */
  signupUrl?: string | null
}

const DELIVERY_RULE =
  'We deliver on Wednesdays. Orders placed before 8:00 pm on Tuesday are delivered that Wednesday; orders placed after that are delivered the next Wednesday.'

function deliveryLine(data: OrderEmailData): string {
  if (!data.deliveryDate) return `It will be delivered on a Wednesday. ${DELIVERY_RULE}`
  const date = new Date(`${data.deliveryDate}T12:00:00+03:00`).toLocaleDateString('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Nairobi',
  })
  return `It will be delivered on ${date}. ${DELIVERY_RULE}`
}

function formatKes(value: number): string {
  return `KES ${Math.round(value).toLocaleString('en-KE')}`
}

export function buildOrderConfirmationEmailHTML(data: OrderEmailData): string {
  const subtotal = data.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const deliveryFee = Math.max(0, data.totalPaid - subtotal)
  const greetingName = escapeHtml(data.userEmail.split('@')[0] || 'there')
  const itemRows = data.items
    .map(
      (item) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;">
            ${escapeHtml(item.name)}
            ${item.isFlash ? '<span style="display:inline-block;margin-left:6px;padding:2px 6px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:700;border-radius:3px;">Flash price</span>' : ''}
            ${formatItemOptions(item) ? `<div style="font-size:12px;color:#374151;margin-top:2px;">${escapeHtml(formatItemOptions(item))}</div>` : ''}
            <div style="font-size:12px;color:#6b7280;margin-top:2px;">${item.quantity} × ${formatKes(item.unitPrice)}</div>
          </td>
          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px;text-align:right;white-space:nowrap;">
            ${formatKes(item.unitPrice * item.quantity)}
          </td>
        </tr>`
    )
    .join('')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Order confirmation</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC Shop</p>
      <h1 style="margin:0;font-size:24px;font-weight:700;">Order confirmed</h1>
      <p style="margin:8px 0 0;font-size:14px;color:#d1d5db;">Order #${escapeHtml(data.orderNumber)} · ${escapeHtml(data.orderDate)}</p>
    </div>

    <div style="padding:28px 24px;">
      <p style="margin:0 0 16px;font-size:16px;">Hi <strong>${greetingName}</strong>,</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#374151;">
        Thanks for your purchase — we've received your payment and your order is being prepared.
        ${escapeHtml(deliveryLine(data))}
      </p>

      <h2 style="margin:0 0 8px;font-size:16px;">Your items</h2>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px;">
        ${itemRows}
        ${
          deliveryFee > 0
            ? `<tr>
          <td style="padding:10px 0;font-size:14px;color:#6b7280;">Delivery</td>
          <td style="padding:10px 0;font-size:14px;text-align:right;color:#6b7280;">${formatKes(deliveryFee)}</td>
        </tr>`
            : ''
        }
        <tr>
          <td style="padding:12px 0 0;font-size:16px;font-weight:700;">Total paid</td>
          <td style="padding:12px 0 0;font-size:16px;font-weight:700;text-align:right;color:#b45309;">${formatKes(data.totalPaid)}</td>
        </tr>
      </table>

      <div style="background:#f9fafb;border-left:4px solid #f59e0b;padding:16px;margin:20px 0;border-radius:4px;">
        <h2 style="margin:0 0 12px;font-size:16px;">Payment &amp; delivery</h2>
        ${
          data.mpesaReceipt
            ? `<p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">M-Pesa receipt:</span> <strong>${escapeHtml(data.mpesaReceipt)}</strong></p>`
            : ''
        }
        ${
          data.phone
            ? `<p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Phone:</span> ${escapeHtml(data.phone)}</p>`
            : ''
        }
        ${
          data.deliveryAddress
            ? `<p style="margin:6px 0;font-size:14px;"><span style="color:#6b7280;">Deliver to:</span> ${escapeHtml(data.deliveryAddress)}</p>`
            : ''
        }
      </div>

      <p style="text-align:center;margin:0 0 8px;">
        <a href="${escapeHtml(data.confirmationUrl)}"
           style="display:inline-block;background:#f59e0b;color:#111827;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:700;font-size:14px;">
          View your order
        </a>
      </p>
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:0 0 16px;">
        You'll be asked for the phone number used at checkout.
      </p>
      ${signupSectionHTML(data.signupUrl)}
    </div>

    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;">
        Questions? Email <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
        or call <a href="tel:${escapeHtml(config.contact.phone.replace(/\s+/g, ''))}" style="color:#b45309;">${escapeHtml(config.contact.phone)}</a>
      </p>
      <p style="margin:0 0 8px;">
        <a href="${escapeHtml(config.frontendUrl)}" style="color:#b45309;">Visit the TRFC website</a>
      </p>
      <p style="margin:12px 0 0;color:#9ca3af;">This is an automated message — please do not reply to this email.</p>
      <p style="margin:8px 0 0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildOrderConfirmationEmailText(data: OrderEmailData): string {
  const subtotal = data.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const deliveryFee = Math.max(0, data.totalPaid - subtotal)
  const itemLines = data.items
    .map(
      (item) =>
        `  - ${item.name}${formatItemOptions(item) ? ` [${formatItemOptions(item)}]` : ''}${item.isFlash ? ' (flash price)' : ''}: ${item.quantity} x ${formatKes(item.unitPrice)} = ${formatKes(item.unitPrice * item.quantity)}`
    )
    .join('\n')

  return `
TRFC Shop — Order confirmed
Order #${data.orderNumber} · ${data.orderDate}

Hi ${data.userEmail.split('@')[0] || 'there'},

Thanks for your purchase — we've received your payment and your order is being prepared.
${deliveryLine(data)}

YOUR ITEMS
${itemLines}
${deliveryFee > 0 ? `Delivery: ${formatKes(deliveryFee)}\n` : ''}Total paid: ${formatKes(data.totalPaid)}

PAYMENT & DELIVERY
${data.mpesaReceipt ? `M-Pesa receipt: ${data.mpesaReceipt}\n` : ''}${data.phone ? `Phone: ${data.phone}\n` : ''}${data.deliveryAddress ? `Deliver to: ${data.deliveryAddress}\n` : ''}
View your order: ${data.confirmationUrl}
${signupSectionText(data.signupUrl)}
Support: ${config.contact.email} | ${config.contact.phone}
Website: ${config.frontendUrl}

This is an automated message — please do not reply.
© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community
  `.trim()
}

export type FlashReminderStage = 1 | 2 | 3

export interface FlashReminderEmailData {
  salePrice: number
  regularPrice: number
  flashUrl: string
  unsubscribeToken?: string | null
}

export const FLASH_REMINDER_SUBJECTS: Record<FlashReminderStage, string> = {
  1: '2nd Edition Jersey Flash Sale Goes Away After 24hrs',
  2: '12 HOURS LEFT - TRFC 2nd Edition Jersey Flash Sale',
  3: 'FEW HRS LEFT — Ends in 1 Hour',
}

const FLASH_REMINDER_BANNERS: Record<FlashReminderStage, string> = {
  1: '24-hour flash sale',
  2: '12 hours left',
  3: '1 hour left',
}

type FlashBlock =
  | { kind: 'p'; text: string; strong?: boolean }
  | { kind: 'heading'; text: string }
  | { kind: 'divider'; text: string }
  | { kind: 'price'; style: 'list' | 'instead' }
  | { kind: 'extras' }
  | { kind: 'cta' }

function formatKsh(value: number): string {
  return `Ksh ${Math.round(value).toLocaleString('en-KE')}`
}

function flashSaleStory(hoursLeft: number, data: FlashReminderEmailData): FlashBlock[] {
  return [
    { kind: 'p', text: "Heads up — in case you didn't notice, we've opened a 24-hour flash sale for the TRFC 2nd Edition Jersey." },
    { kind: 'p', text: "Because you're registered for our upcoming Community Run, you get first access before we open the jerseys to everyone else." },
    { kind: 'price', style: 'list' },
    { kind: 'p', text: "We've spent the last 4 months working on these designs, because we wanted to come back with something much better than the 1st Edition. And honestly, we think we nailed it." },
    { kind: 'p', text: 'Bad news: we only made 30 pieces of each colour.' },
    { kind: 'p', text: 'Your jersey also comes with:' },
    { kind: 'extras' },
    { kind: 'p', text: `Once the ${hoursLeft} hours are up, your ${formatKsh(data.salePrice)} price is gone.`, strong: true },
    { kind: 'cta' },
  ]
}

function flashReminderContent(
  stage: FlashReminderStage,
  data: FlashReminderEmailData
): { blocks: FlashBlock[]; ps: string } {
  const pickUpPs = 'Once you get your jersey you can pick it up on the community run day.'
  if (stage === 1) return { blocks: flashSaleStory(24, data), ps: pickUpPs }
  if (stage === 2) {
    return {
      blocks: [
        { kind: 'p', text: `12 hours left before the 2nd Edition Jersey price goes back to ${formatKsh(data.regularPrice)}.`, strong: true },
        { kind: 'cta' },
        { kind: 'divider', text: "Here's the email from our flash sale in case you missed it:" },
        { kind: 'heading', text: '12 HOURS LEFT' },
        ...flashSaleStory(12, data),
      ],
      ps: pickUpPs,
    }
  }
  return {
    blocks: [
      { kind: 'p', text: "There's only 1 hour left.", strong: true },
      { kind: 'p', text: 'In 1 hour, the TRFC 2nd Edition Jersey flash sale disappears for good.' },
      { kind: 'p', text: 'Right now, you can get the jersey for:' },
      { kind: 'price', style: 'instead' },
      { kind: 'p', text: 'And you also get:' },
      { kind: 'extras' },
      { kind: 'p', text: "You'll also be among the first people to wear the 2nd Edition before the official launch." },
      { kind: 'p', text: 'This is your last chance.', strong: true },
      { kind: 'cta' },
    ],
    ps: 'This is the last email, message, anything from us about the 2nd Edition Jersey sequence.',
  }
}

function flashBlockHtml(block: FlashBlock, data: FlashReminderEmailData): string {
  const url = escapeHtml(data.flashUrl)
  const sale = escapeHtml(formatKsh(data.salePrice))
  const regular = escapeHtml(formatKsh(data.regularPrice))
  switch (block.kind) {
    case 'p':
      return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${block.strong ? '#111827' : '#374151'};${block.strong ? 'font-weight:700;' : ''}">${escapeHtml(block.text)}</p>`
    case 'heading':
      return `<p style="margin:0 0 16px;font-size:20px;font-weight:800;letter-spacing:0.04em;color:#dc2626;">${escapeHtml(block.text)}</p>`
    case 'divider':
      return `<div style="border-top:1px dashed #d1d5db;margin:28px 0 20px;padding-top:16px;font-size:13px;font-style:italic;color:#6b7280;">${escapeHtml(block.text)}</div>`
    case 'price':
      return block.style === 'list'
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
          <tr><td style="padding:16px 20px;">
            <p style="margin:0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#92400e;">Your price</p>
            <p style="margin:2px 0 10px;font-size:30px;font-weight:800;color:#b45309;">${sale}</p>
            <p style="margin:0;font-size:14px;color:#6b7280;">Regular price: <span style="text-decoration:line-through;">${regular}</span></p>
          </td></tr>
        </table>`
        : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
          <tr><td style="padding:16px 20px;text-align:center;">
            <span style="font-size:30px;font-weight:800;color:#b45309;">${sale}</span>
            <span style="font-size:15px;color:#6b7280;"> instead of <span style="text-decoration:line-through;">${regular}</span></span>
          </td></tr>
        </table>`
    case 'extras':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">
          <tr>
            <td width="50%" style="padding:0 6px 0 0;"><div style="background:#0a0a0a;color:#ffffff;border-radius:6px;padding:12px;text-align:center;font-size:14px;font-weight:700;">FREE Medal</div></td>
            <td width="50%" style="padding:0 0 0 6px;"><div style="background:#0a0a0a;color:#ffffff;border-radius:6px;padding:12px;text-align:center;font-size:14px;font-weight:700;">FREE TRFC Gift Bag</div></td>
          </tr>
        </table>`
    case 'cta':
      return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:8px auto 24px;">
          <tr><td style="background:#f59e0b;border-radius:6px;">
            <a href="${url}" style="display:inline-block;padding:16px 36px;font-size:16px;font-weight:800;letter-spacing:0.08em;color:#111827;text-decoration:none;">GET MY JERSEY</a>
          </td></tr>
        </table>`
  }
}

function flashBlockText(block: FlashBlock, data: FlashReminderEmailData): string {
  switch (block.kind) {
    case 'p':
      return block.text
    case 'heading':
      return `**${block.text}**`
    case 'divider':
      return `---\n${block.text}`
    case 'price':
      return block.style === 'list'
        ? `Your price: ${formatKsh(data.salePrice)}\nRegular price: ${formatKsh(data.regularPrice)}`
        : `${formatKsh(data.salePrice)} instead of ${formatKsh(data.regularPrice)}`
    case 'extras':
      return 'FREE Medal + FREE TRFC Gift Bag'
    case 'cta':
      return `GET MY JERSEY: ${data.flashUrl}`
  }
}

export function buildFlashReminderEmailHTML(stage: FlashReminderStage, data: FlashReminderEmailData): string {
  const { blocks, ps } = flashReminderContent(stage, data)
  const body = blocks.map((block) => flashBlockHtml(block, data)).join('\n')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(FLASH_REMINDER_SUBJECTS[stage])}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC 2nd Edition Drop</p>
      <h1 style="margin:0;font-size:24px;font-weight:800;">2nd Edition Jersey</h1>
    </div>
    <div style="background:#dc2626;color:#ffffff;padding:10px 24px;text-align:center;font-size:13px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">
      ${escapeHtml(FLASH_REMINDER_BANNERS[stage])}
    </div>

    <div style="padding:28px 24px;">
      ${body}
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:-12px 0 24px;word-break:break-all;">
        Button not working? <a href="${escapeHtml(data.flashUrl)}" style="color:#b45309;">${escapeHtml(data.flashUrl)}</a>
      </p>

      <p style="margin:0 0 4px;font-size:15px;color:#374151;">See you at the run,</p>
      <p style="margin:0;font-size:15px;font-weight:700;">Coach Maurice</p>
      <p style="margin:0 0 20px;font-size:14px;color:#6b7280;">TRFC</p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#6b7280;"><strong>P.S.</strong> ${escapeHtml(ps)}</p>
    </div>

    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;">
        You're receiving this because you registered for a TRFC Community Run.
      </p>
      <p style="margin:0 0 8px;">
        Questions? Email <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
      </p>
      ${data.unsubscribeToken ? `<p style="margin:0 0 8px;"><a href="${escapeHtml(unsubscribeUrl(data.unsubscribeToken))}" style="color:#b45309;">Stop these emails</a></p>` : ''}
      <p style="margin:8px 0 0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildFlashReminderEmailText(stage: FlashReminderStage, data: FlashReminderEmailData): string {
  const { blocks, ps } = flashReminderContent(stage, data)
  return [
    ...blocks.map((block) => flashBlockText(block, data)),
    'See you at the run,\nCoach Maurice\nTRFC',
    `P.S. ${ps}`,
    data.unsubscribeToken ? `Stop these emails: ${unsubscribeUrl(data.unsubscribeToken)}` : null,
    `You're receiving this because you registered for a TRFC Community Run.\n© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface TicketEmailChangedData {
  eventTitle: string
  maskedNewEmail: string
}

export function buildTicketEmailChangedHTML(data: TicketEmailChangedData): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your ticket email was changed</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC</p>
      <h1 style="margin:0;font-size:24px;font-weight:700;">Ticket email changed</h1>
    </div>
    <div style="padding:28px 24px;">
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">
        The email address for your <strong>${escapeHtml(data.eventTitle)}</strong> tickets was changed to
        <strong>${escapeHtml(data.maskedNewEmail)}</strong>, and the tickets were sent there.
      </p>
      <p style="margin:0;font-size:15px;line-height:1.5;color:#374151;">
        If you didn't make this change, contact us right away at
        <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
        or ${escapeHtml(config.contact.phone)}.
      </p>
    </div>
    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildTicketEmailChangedText(data: TicketEmailChangedData): string {
  return [
    'Ticket email changed',
    `The email address for your ${data.eventTitle} tickets was changed to ${data.maskedNewEmail}, and the tickets were sent there.`,
    `If you didn't make this change, contact us right away at ${config.contact.email} or ${config.contact.phone}.`,
    `© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`,
  ].join('\n\n')
}

export interface FlashShareLinkEmailData {
  url: string
  hours: number
  maxUses: number
}

function peopleLabel(count: number): string {
  return count === 1 ? '1 person' : `${count} people`
}

export function buildFlashShareLinkEmailHTML(data: FlashShareLinkEmailData): string {
  const url = escapeHtml(data.url)
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your TRFC flash deal invite</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC Flash Deals</p>
      <h1 style="margin:0;font-size:24px;font-weight:800;">You're invited</h1>
    </div>
    <div style="padding:28px 24px;">
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">
        You've been given access to TRFC flash deals. Open the link below and enter your M-Pesa phone number and email to unlock them.
      </p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#374151;">
        The link works for <strong>${data.hours} hours</strong> and can be used by up to <strong>${peopleLabel(data.maxUses)}</strong>.
        Each person can place one flash deal order, paid with the phone number they entered.
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 24px;">
        <tr><td style="background:#f59e0b;border-radius:6px;">
          <a href="${url}" style="display:inline-block;padding:16px 36px;font-size:16px;font-weight:800;letter-spacing:0.08em;color:#111827;text-decoration:none;">UNLOCK FLASH DEALS</a>
        </td></tr>
      </table>
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:0 0 24px;word-break:break-all;">
        Button not working? <a href="${url}" style="color:#b45309;">${url}</a>
      </p>
      <p style="margin:0 0 4px;font-size:15px;color:#374151;">See you at the run,</p>
      <p style="margin:0;font-size:15px;font-weight:700;">Coach Maurice</p>
      <p style="margin:0;font-size:14px;color:#6b7280;">TRFC</p>
    </div>
    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0 0 8px;">
        Questions? Email <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
      </p>
      <p style="margin:0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildFlashShareLinkEmailText(data: FlashShareLinkEmailData): string {
  return [
    "You're invited to TRFC flash deals",
    'Open the link below and enter your M-Pesa phone number and email to unlock them.',
    `The link works for ${data.hours} hours and can be used by up to ${peopleLabel(data.maxUses)}. Each person can place one flash deal order, paid with the phone number they entered.`,
    `UNLOCK FLASH DEALS: ${data.url}`,
    'See you at the run,\nCoach Maurice\nTRFC',
    `© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`,
  ].join('\n\n')
}

export interface PasswordResetEmailData {
  name: string | null
  url: string
  expiresInMinutes: number
}

function greeting(name: string | null): string {
  const first = name?.trim().split(/\s+/)[0]
  return first ? `Hi ${first},` : 'Hi,'
}

function accountEmailShell(title: string, heading: string, body: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#0a0a0a;color:#ffffff;padding:28px 24px;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#f59e0b;">TRFC</p>
      <h1 style="margin:0;font-size:24px;font-weight:700;">${heading}</h1>
    </div>
    <div style="padding:28px 24px;">
${body}
    </div>
    <div style="background:#f9fafb;padding:20px 24px;text-align:center;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;">
      <p style="margin:0;">© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

export function buildPasswordResetEmailHTML(data: PasswordResetEmailData): string {
  const url = escapeHtml(data.url)
  return accountEmailShell(
    'Reset your TRFC password',
    'Reset your password',
    `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">${escapeHtml(greeting(data.name))}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#374151;">
        We received a request to reset the password for your TRFC account. Click the button below to choose a new one.
        This link expires in <strong>${data.expiresInMinutes} minutes</strong> and can only be used once.
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 24px;">
        <tr><td style="background:#f59e0b;border-radius:6px;">
          <a href="${url}" style="display:inline-block;padding:16px 36px;font-size:16px;font-weight:800;letter-spacing:0.08em;color:#111827;text-decoration:none;">RESET PASSWORD</a>
        </td></tr>
      </table>
      <p style="text-align:center;font-size:12px;color:#6b7280;margin:0 0 24px;word-break:break-all;">
        Button not working? <a href="${url}" style="color:#b45309;">${url}</a>
      </p>
      <p style="margin:0;font-size:14px;line-height:1.5;color:#6b7280;">
        If you didn't ask to reset your password, you can ignore this email. Your password won't change.
      </p>`
  )
}

export function buildPasswordResetEmailText(data: PasswordResetEmailData): string {
  return [
    greeting(data.name),
    `We received a request to reset the password for your TRFC account. Open the link below to choose a new one. It expires in ${data.expiresInMinutes} minutes and can only be used once.`,
    `RESET PASSWORD: ${data.url}`,
    "If you didn't ask to reset your password, you can ignore this email. Your password won't change.",
    `© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`,
  ].join('\n\n')
}

export function buildPasswordChangedEmailHTML(data: { name: string | null }): string {
  return accountEmailShell(
    'Your TRFC password was changed',
    'Password changed',
    `
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">${escapeHtml(greeting(data.name))}</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">
        The password for your TRFC account was just changed, and any other devices you were signed in on have been signed out.
      </p>
      <p style="margin:0;font-size:15px;line-height:1.5;color:#374151;">
        If you didn't make this change, contact us right away at
        <a href="mailto:${escapeHtml(config.contact.email)}" style="color:#b45309;">${escapeHtml(config.contact.email)}</a>
        or ${escapeHtml(config.contact.phone)}.
      </p>`
  )
}

export function buildPasswordChangedEmailText(data: { name: string | null }): string {
  return [
    greeting(data.name),
    'The password for your TRFC account was just changed, and any other devices you were signed in on have been signed out.',
    `If you didn't make this change, contact us right away at ${config.contact.email} or ${config.contact.phone}.`,
    `© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`,
  ].join('\n\n')
}

export const FREE_ACCOUNT_WELCOME_SUBJECT = 'Welcome to TRFC, your free account is ready'

const FREE_ACCOUNT_PERKS = [
  'Every TRFC event for the whole year, in one place, so you can plan ahead',
  'Your event tickets, saved in your dashboard',
  'Lipa pole pole, so you can pay for an event in parts',
  'First access to updates before anyone else',
  'Couch to 5K, a free 8-week program, as our thank-you',
]

const COUCH_TO_5K_NOTE =
  'Couch to 5K opens in January 2027. Once it opens, you get one week at a time, and every workout can be done at home with no equipment.'

export interface FreeAccountWelcomeEmailData {
  name: string | null
}

function welcomeFirstName(name: string | null): string {
  return name?.trim().split(/\s+/)[0] || 'there'
}

export function buildFreeAccountWelcomeEmailHTML(data: FreeAccountWelcomeEmailData): string {
  const perks = FREE_ACCOUNT_PERKS.map((perk) => `<li style="margin:0 0 8px;">${escapeHtml(perk)}</li>`).join('')
  return accountEmailShell(
    FREE_ACCOUNT_WELCOME_SUBJECT,
    'Your free account is ready',
    `
      ${paragraph(`Hello ${escapeHtml(welcomeFirstName(data.name))},`)}
      ${paragraph('Welcome to Thika Road Fitness Community. Your free account is ready, and we are glad you are here.')}
      ${paragraph('Here is what you get right now:')}
      <ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5;color:#374151;">${perks}</ul>
      ${paragraph(escapeHtml(COUCH_TO_5K_NOTE))}
      ${paragraph('Your account stays free. You never have to upgrade to keep it.')}
      ${actionButton('GO TO MY DASHBOARD', siteUrl('/dashboard'))}
      <div style="height:16px;"></div>
      ${paragraph('If you need help with anything, reply to this email and we will get back to you.')}
      <p style="margin:0;font-size:15px;line-height:1.5;color:#374151;">See you on Thika Road,<br>TRFC</p>`
  )
}

export function buildFreeAccountWelcomeEmailText(data: FreeAccountWelcomeEmailData): string {
  return [
    `Hello ${welcomeFirstName(data.name)},`,
    'Welcome to Thika Road Fitness Community. Your free account is ready, and we are glad you are here.',
    ['Here is what you get right now:', ...FREE_ACCOUNT_PERKS.map((perk) => `•  ${perk}`)].join('\n'),
    COUCH_TO_5K_NOTE,
    'Your account stays free. You never have to upgrade to keep it.',
    `Go to my dashboard: ${siteUrl('/dashboard')}`,
    'If you need help with anything, reply to this email and we will get back to you.',
    'See you on Thika Road,\nTRFC',
  ].join('\n\n')
}

const kes = (value: number) => `KSh ${Number(value).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`
export const siteUrl = (path: string) => `${config.frontendUrl.replace(/\/$/, '')}${path}`
const dashboardWalletUrl = () => siteUrl('/dashboard/wallet')
const paragraph = (html: string) =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#374151;">${html}</p>`
const actionButton = (label: string, url: string) => `
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px auto 0;">
        <tr><td style="background:#f59e0b;border-radius:6px;">
          <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:800;letter-spacing:0.08em;color:#111827;text-decoration:none;">${label}</a>
        </td></tr>
      </table>`
const walletButton = (label: string) => actionButton(label, dashboardWalletUrl())
const footerText = () => `© ${new Date().getFullYear()} TRFC — Thika Road Fitness Community`
const longDate = (date: Date) =>
  date.toLocaleDateString('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Nairobi',
  })
const CREDIT_RULES_NOTE =
  'Ticket value works on event tickets, medals, and shop orders. It cannot be transferred or cashed out.'

export interface TicketCancelledEmailData {
  name: string | null
  eventTitle: string
  ticketCount: number
  credited: number
  availableFrom: Date | null
  expiresAt: Date | null
}

const CANCELLED_STATUS = 'Thanks for letting us know early. Your spot can now go to someone on the waiting list.'

function cancelledCreditLine(data: TicketCancelledEmailData, html: boolean): string {
  if (data.credited <= 0) return 'Nothing had been paid yet, so there is no ticket value to add.'
  const amount = html ? `<strong>${kes(data.credited)}</strong>` : kes(data.credited)
  const when =
    data.availableFrom && data.availableFrom.getTime() > Date.now()
      ? ` It appears on your dashboard on ${longDate(data.availableFrom)}`
      : ' You can use it now'
  const until = data.expiresAt ? ` and can be used until ${longDate(data.expiresAt)}` : ''
  return `${amount} has been kept as ticket value for a future TRFC event.${when}${until}.`
}

export function buildTicketCancelledEmailHTML(data: TicketCancelledEmailData): string {
  const what = data.ticketCount > 1 ? `${data.ticketCount} tickets` : 'ticket'
  return accountEmailShell(
    "We've noted you can't make it",
    "You can't make it",
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(`We've released your ${what} for <strong>${escapeHtml(data.eventTitle)}</strong>. ${CANCELLED_STATUS}`)}
      ${paragraph(cancelledCreditLine(data, true))}
      ${paragraph(`<span style="color:#6b7280;font-size:13px;">${CREDIT_RULES_NOTE}</span>`)}
      ${walletButton('VIEW MY TICKET VALUE')}`
  )
}

export function buildTicketCancelledEmailText(data: TicketCancelledEmailData): string {
  const what = data.ticketCount > 1 ? `${data.ticketCount} tickets` : 'ticket'
  return [
    greeting(data.name),
    `We've released your ${what} for ${data.eventTitle}. ${CANCELLED_STATUS}`,
    cancelledCreditLine(data, false),
    CREDIT_RULES_NOTE,
    `Your ticket value: ${dashboardWalletUrl()}`,
    footerText(),
  ].join('\n\n')
}

export interface TicketTransferEmailData {
  name: string | null
  otherName: string
  eventTitle: string
  eventDate: string
}

const ticketsUrl = () => siteUrl('/dashboard/tickets')

export function buildTicketTransferSentEmailHTML(data: TicketTransferEmailData): string {
  return accountEmailShell(
    'Your ticket was transferred',
    'Ticket transferred',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(`Your ticket for <strong>${escapeHtml(data.eventTitle)}</strong> (${escapeHtml(data.eventDate)}) now belongs to <strong>${escapeHtml(data.otherName)}</strong>. It no longer shows in your account.`)}
      ${paragraph('Free ticket transfer is a TRFC member perk. Each ticket can be transferred once.')}
      ${actionButton('VIEW MY TICKETS', ticketsUrl())}`
  )
}

export function buildTicketTransferSentEmailText(data: TicketTransferEmailData): string {
  return [
    greeting(data.name),
    `Your ticket for ${data.eventTitle} (${data.eventDate}) now belongs to ${data.otherName}. It no longer shows in your account.`,
    'Free ticket transfer is a TRFC member perk. Each ticket can be transferred once.',
    `Your tickets: ${ticketsUrl()}`,
    footerText(),
  ].join('\n\n')
}

export function buildTicketTransferReceivedEmailHTML(data: TicketTransferEmailData): string {
  return accountEmailShell(
    'You have a new ticket',
    'A ticket for you',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(`<strong>${escapeHtml(data.otherName)}</strong> gave you their ticket for <strong>${escapeHtml(data.eventTitle)}</strong> (${escapeHtml(data.eventDate)}).`)}
      ${paragraph('Find it under My Tickets and show its QR code at the event.')}
      ${actionButton('VIEW MY TICKETS', ticketsUrl())}`
  )
}

export function buildTicketTransferReceivedEmailText(data: TicketTransferEmailData): string {
  return [
    greeting(data.name),
    `${data.otherName} gave you their ticket for ${data.eventTitle} (${data.eventDate}).`,
    'Find it under My Tickets and show its QR code at the event.',
    `Your tickets: ${ticketsUrl()}`,
    footerText(),
  ].join('\n\n')
}

export const CREDIT_REASON_LABELS: Record<string, string> = {
  no_show: 'No-show',
  cancelled_early: 'Cancelled early',
  missed_deadline: 'Missed deadline',
  event_cancelled: 'Event cancelled',
  late_payment: 'Late payment',
  moved: 'Moved to another event',
  legacy: 'Moved from your earlier TRFC wallet',
  admin: 'Added by TRFC',
}

export interface CreditCreatedEmailData {
  name: string | null
  amount: number
  reason: string
  eventTitle: string | null
  availableFrom: Date
  expiresAt: Date
}

export function buildCreditCreatedEmailHTML(data: CreditCreatedEmailData): string {
  const from = data.eventTitle ? ` from <strong>${escapeHtml(data.eventTitle)}</strong>` : ''
  return accountEmailShell(
    'You have ticket value',
    'Ticket value added',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `<strong>${kes(data.amount)}</strong> ticket value${from} (${escapeHtml(CREDIT_REASON_LABELS[data.reason] ?? data.reason)}) has been added to your TRFC account.`
      )}
      ${paragraph(`Use it on any TRFC event ticket until <strong>${longDate(data.expiresAt)}</strong> (11:59 pm Nairobi time). After that date it expires.`)}
      ${paragraph(`<span style="color:#6b7280;font-size:13px;">${CREDIT_RULES_NOTE}</span>`)}
      ${actionButton('USE ON AN EVENT', siteUrl('/events'))}`
  )
}

export function buildCreditCreatedEmailText(data: CreditCreatedEmailData): string {
  const from = data.eventTitle ? ` from ${data.eventTitle}` : ''
  return [
    greeting(data.name),
    `${kes(data.amount)} ticket value${from} (${CREDIT_REASON_LABELS[data.reason] ?? data.reason}) has been added to your TRFC account.`,
    `Use it on any TRFC event ticket until ${longDate(data.expiresAt)} (11:59 pm Nairobi time). After that date it expires.`,
    CREDIT_RULES_NOTE,
    `Use on an event: ${siteUrl('/events')}`,
    footerText(),
  ].join('\n\n')
}

export interface CreditExpiringEmailData {
  name: string | null
  amount: number
  expiresAt: Date
  daysLeft: number
}

export function buildCreditExpiringEmailHTML(data: CreditExpiringEmailData): string {
  return accountEmailShell(
    'Your ticket value is ending soon',
    `${data.daysLeft} day${data.daysLeft === 1 ? '' : 's'} left`,
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `You have <strong>${kes(data.amount)}</strong> ticket value that ends on <strong>${longDate(data.expiresAt)}</strong> (11:59 pm Nairobi time).
        Use it on event tickets, medals, or shop orders before then. It cannot be extended.`
      )}
      ${actionButton('USE ON AN EVENT', siteUrl('/events'))}`
  )
}

export function buildCreditExpiringEmailText(data: CreditExpiringEmailData): string {
  return [
    greeting(data.name),
    `You have ${kes(data.amount)} ticket value that ends on ${longDate(data.expiresAt)} (11:59 pm Nairobi time). Use it on event tickets, medals, or shop orders before then. It cannot be extended.`,
    `Use on an event: ${siteUrl('/events')}`,
    footerText(),
  ].join('\n\n')
}

export interface PaymentReminderEmailData {
  name: string | null
  eventTitle: string
  leftToPay: number
  deadline: Date
  stage: '7d' | '3d' | '0d'
}

const reminderLead = (data: PaymentReminderEmailData) =>
  data.stage === '0d' ? 'Today is the last day to finish paying' : `Finish paying by ${longDate(data.deadline)}`

export function buildPaymentReminderEmailHTML(data: PaymentReminderEmailData): string {
  return accountEmailShell(
    'Ticket payment reminder',
    reminderLead(data),
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `You have <strong>${kes(data.leftToPay)}</strong> left to pay for <strong>${escapeHtml(data.eventTitle)}</strong>.
        The deadline is <strong>${longDate(data.deadline)}</strong> at 11:59 pm Nairobi time.`
      )}
      ${paragraph(
        'Your QR ticket is sent as soon as it is fully paid. If it is not paid by the deadline, the spot is released and what you paid becomes ticket value for a future event.'
      )}
      ${walletButton('PAY WITH M-PESA')}`
  )
}

export function buildPaymentReminderEmailText(data: PaymentReminderEmailData): string {
  return [
    greeting(data.name),
    `${reminderLead(data)}. You have ${kes(data.leftToPay)} left to pay for ${data.eventTitle}. The deadline is ${longDate(data.deadline)} at 11:59 pm Nairobi time.`,
    'Your QR ticket is sent as soon as it is fully paid. If it is not paid by the deadline, the spot is released and what you paid becomes ticket value for a future event.',
    `Pay with M-Pesa: ${dashboardWalletUrl()}`,
    footerText(),
  ].join('\n\n')
}

export interface PlanExpiredEmailData {
  name: string | null
  eventTitle: string
  credited: number
  expiresAt: Date | null
}

function planCreditLine(data: PlanExpiredEmailData, html: boolean) {
  if (data.credited <= 0) return 'No payments had been made, so there is no ticket value to add.'
  const amount = html ? `<strong>${kes(data.credited)}</strong>` : kes(data.credited)
  const until = data.expiresAt ? ` You can use it on any TRFC event ticket until ${longDate(data.expiresAt)}.` : ''
  return `The ${amount} you paid is now ticket value you can use straight away, with no penalty.${until}`
}

export function buildPlanExpiredEmailHTML(data: PlanExpiredEmailData): string {
  return accountEmailShell(
    'Your ticket was not fully paid in time',
    'Payment deadline passed',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `Your ticket for <strong>${escapeHtml(data.eventTitle)}</strong> wasn't fully paid by the deadline, so the spot has been released.`
      )}
      ${paragraph(planCreditLine(data, true))}
      ${actionButton('USE ON AN EVENT', siteUrl('/events'))}`
  )
}

export function buildPlanExpiredEmailText(data: PlanExpiredEmailData): string {
  return [
    greeting(data.name),
    `Your ticket for ${data.eventTitle} wasn't fully paid by the deadline, so the spot has been released.`,
    planCreditLine(data, false),
    `Use on an event: ${siteUrl('/events')}`,
    footerText(),
  ].join('\n\n')
}

export interface WaitlistSpotEmailData {
  name: string | null
  eventTitle: string
  eventId: string
}

export function buildWaitlistSpotEmailHTML(data: WaitlistSpotEmailData): string {
  return accountEmailShell(
    'A spot just opened',
    'A spot just opened',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `A spot has opened for <strong>${escapeHtml(data.eventTitle)}</strong>. Spots go to whoever books first, so book now if you'd like it.`
      )}
      ${actionButton('BOOK NOW', siteUrl(`/events/${data.eventId}`))}`
  )
}

export function buildWaitlistSpotEmailText(data: WaitlistSpotEmailData): string {
  return [
    greeting(data.name),
    `A spot has opened for ${data.eventTitle}. Spots go to whoever books first, so book now if you'd like it.`,
    `Book now: ${siteUrl(`/events/${data.eventId}`)}`,
    footerText(),
  ].join('\n\n')
}

export interface CaptainStatementEmailData {
  name: string | null
  zoneName: string
  eventTitle: string
  usedTickets: number
  /** Used referral tickets whose buyers chose this captain. */
  yourTickets: number
  perTicketValue: number
  amount: number
  /** Active captains in the zone when the statement was sent. */
  captainCount: number
  /** This captain's share of `amount`, by their members' used tickets. */
  yourShare: number
}

const statementPayLine = (data: CaptainStatementEmailData) =>
  data.captainCount > 1
    ? `Your members used ${data.yourTickets} of those tickets, so your share is about ${kes(data.yourShare)}. It will be paid to your M-Pesa within 7 days after the event.`
    : `It will be paid to your M-Pesa within 7 days after the event.`

export function buildCaptainStatementEmailHTML(data: CaptainStatementEmailData): string {
  return accountEmailShell(
    'Your event profit share',
    'Event profit share',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `<strong>${escapeHtml(data.eventTitle)}</strong>: ${data.usedTickets} of the ${escapeHtml(data.zoneName)} zone's referral tickets were used at the event.
        Each used ticket is worth ${kes(data.perTicketValue)} from the captains' share of the event's gross profit.`
      )}
      ${paragraph(
        `The ${escapeHtml(data.zoneName)} zone's share is <strong>${kes(data.amount)}</strong>. ${statementPayLine(data)}`
      )}`
  )
}

export function buildCaptainStatementEmailText(data: CaptainStatementEmailData): string {
  return [
    greeting(data.name),
    `${data.eventTitle}: ${data.usedTickets} of the ${data.zoneName} zone's referral tickets were used at the event. Each used ticket is worth ${kes(data.perTicketValue)} from the captains' share of the event's gross profit.`,
    `The ${data.zoneName} zone's share is ${kes(data.amount)}. ${statementPayLine(data)}`,
    footerText(),
  ].join('\n\n')
}

export interface CaptainMemberChangeEmailData {
  name: string | null
  memberName: string
}

const captainDashboardUrl = () => siteUrl('/dashboard/captain')

export function buildCaptainMemberJoinedEmailHTML(data: CaptainMemberChangeEmailData): string {
  return accountEmailShell(
    'A new member chose you',
    'A new member chose you',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `<strong>${escapeHtml(data.memberName)}</strong> chose you as their captain. Say hello this week and help them get started.`
      )}
      ${paragraph('From now on you earn commission on their shop purchases: products, medals and equipment hire.')}
      ${actionButton('SEE MY TEAM', captainDashboardUrl())}`
  )
}

export function buildCaptainMemberJoinedEmailText(data: CaptainMemberChangeEmailData): string {
  return [
    greeting(data.name),
    `${data.memberName} chose you as their captain. Say hello this week and help them get started.`,
    'From now on you earn commission on their shop purchases: products, medals and equipment hire.',
    `See your team: ${captainDashboardUrl()}`,
    footerText(),
  ].join('\n\n')
}

export function buildCaptainMemberLeftEmailHTML(data: CaptainMemberChangeEmailData): string {
  return accountEmailShell(
    'A member moved to another captain',
    'A member moved on',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `<strong>${escapeHtml(data.memberName)}</strong> has chosen another captain, so they are no longer on your team. Thank you for looking after them.`
      )}
      ${paragraph('Commission you already earned on their purchases stays yours; their new purchases earn for their new captain.')}
      ${actionButton('SEE MY TEAM', captainDashboardUrl())}`
  )
}

export function buildCaptainMemberLeftEmailText(data: CaptainMemberChangeEmailData): string {
  return [
    greeting(data.name),
    `${data.memberName} has chosen another captain, so they are no longer on your team. Thank you for looking after them.`,
    'Commission you already earned on their purchases stays yours; their new purchases earn for their new captain.',
    `See your team: ${captainDashboardUrl()}`,
    footerText(),
  ].join('\n\n')
}

export interface SettlementPayoutReminderData {
  eventTitle: string
  dueDate: Date
  unpaid: { zoneName: string; captainCount: number; amount: number }[]
}

const unpaidLabel = (line: SettlementPayoutReminderData['unpaid'][number]) =>
  `${line.zoneName} (${
    line.captainCount > 0
      ? `split by members' used tickets among ${line.captainCount} captain${line.captainCount === 1 ? '' : 's'}`
      : 'no active captains'
  })`

export function buildSettlementPayoutReminderEmailHTML(data: SettlementPayoutReminderData): string {
  const rows = data.unpaid
    .map((line) => `<li>${escapeHtml(unpaidLabel(line))}: <strong>${kes(line.amount)}</strong></li>`)
    .join('')
  return accountEmailShell(
    'Captain profit share to pay',
    'Captain payouts due',
    `
      ${paragraph(
        `The captains' profit share for <strong>${escapeHtml(data.eventTitle)}</strong> must be paid by M-Pesa by
        <strong>${longDate(data.dueDate)}</strong>. Still unpaid:`
      )}
      <ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.6;color:#374151;">${rows}</ul>
      ${actionButton('OPEN CAPTAIN PAYOUTS', siteUrl('/admin/captains'))}`
  )
}

export function buildSettlementPayoutReminderEmailText(data: SettlementPayoutReminderData): string {
  return [
    `The captains' profit share for ${data.eventTitle} must be paid by M-Pesa by ${longDate(data.dueDate)}. Still unpaid:`,
    data.unpaid.map((line) => `- ${unpaidLabel(line)}: ${kes(line.amount)}`).join('\n'),
    `Captain payouts: ${siteUrl('/admin/captains')}`,
    footerText(),
  ].join('\n\n')
}

export interface AnnouncementEmailData {
  title: string
  body: string
  linkUrl: string | null
  linkLabel: string | null
  kind: 'important' | 'news'
  /** Only news emails carry an unsubscribe link; important notices go to every account. */
  unsubscribeToken: string | null
}

const absoluteLink = (url: string) => (url.startsWith('/') ? siteUrl(url) : url)
const notificationsUrl = () => siteUrl('/dashboard/notifications')
const unsubscribeUrl = (token: string) => siteUrl(`/unsubscribe?token=${encodeURIComponent(token)}`)

export function buildAnnouncementEmailHTML(data: AnnouncementEmailData): string {
  const paragraphs = data.body
    .split(/\n{2,}/)
    .map((block) => paragraph(escapeHtml(block).replace(/\n/g, '<br>')))
    .join('')
  const unsubscribe = data.unsubscribeToken
    ? `<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b7280;">
        You get these because you opted in to TRFC news.
        <a href="${escapeHtml(unsubscribeUrl(data.unsubscribeToken))}" style="color:#b45309;">Stop these emails</a>
      </p>`
    : ''
  return accountEmailShell(
    escapeHtml(data.title),
    escapeHtml(data.title),
    `
      ${paragraphs}
      ${data.linkUrl && data.linkLabel ? actionButton(escapeHtml(data.linkLabel), absoluteLink(data.linkUrl)) : ''}
      <p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#374151;text-align:center;">
        <a href="${escapeHtml(notificationsUrl())}" style="color:#b45309;">View in your dashboard</a>
      </p>
      ${unsubscribe}`
  )
}

export function buildAnnouncementEmailText(data: AnnouncementEmailData): string {
  return [
    data.title,
    data.body,
    data.linkUrl && data.linkLabel ? `${data.linkLabel}: ${absoluteLink(data.linkUrl)}` : null,
    `View in your dashboard: ${notificationsUrl()}`,
    data.unsubscribeToken
      ? `You get these because you opted in to TRFC news. Stop these emails: ${unsubscribeUrl(data.unsubscribeToken)}`
      : null,
    footerText(),
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface CoachApplicationEmailData {
  id: string
  fullName: string
  phone: string
  email: string
  location: string
  socialUrl: string
  canGive3Hours: boolean
  hoursLabel: string
  videoUrl: string
}

export const COACH_APPLICATION_SUBJECT = 'We got your TRFC coach application'
export const COACH_APPLICATION_THANKS = 'Thank you. We read every application.'

const coachSummaryRows = (data: CoachApplicationEmailData) => [
  ['Name', data.fullName],
  ['WhatsApp', data.phone],
  ['Email', data.email],
  ['Based in', data.location],
  ['3 hours a day', data.canGive3Hours ? 'Yes' : 'No'],
  ['Hours', data.hoursLabel],
]

const summaryTable = (rows: string[][]) => `
      <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;margin:0 0 16px;border-collapse:collapse;font-size:14px;">
        ${rows
          .map(
            ([label, value]) => `<tr>
          <td style="padding:8px 0;border-top:1px solid #e5e7eb;color:#6b7280;width:40%;">${escapeHtml(label)}</td>
          <td style="padding:8px 0;border-top:1px solid #e5e7eb;color:#111827;font-weight:600;">${escapeHtml(value)}</td>
        </tr>`
          )
          .join('')}
      </table>`

export function buildCoachApplicationEmailHTML(data: CoachApplicationEmailData): string {
  return accountEmailShell(
    COACH_APPLICATION_SUBJECT,
    'Application received',
    `
      ${paragraph(escapeHtml(greeting(data.fullName)))}
      ${paragraph(`${COACH_APPLICATION_THANKS} We have your application to coach with TRFC, including your video.`)}
      ${paragraph('Here is what you sent us:')}
      ${summaryTable(coachSummaryRows(data))}
      ${paragraph('If anything here is wrong, reply to this email and let us know.')}`
  )
}

export function buildCoachApplicationEmailText(data: CoachApplicationEmailData): string {
  return [
    greeting(data.fullName),
    `${COACH_APPLICATION_THANKS} We have your application to coach with TRFC, including your video.`,
    coachSummaryRows(data)
      .map(([label, value]) => `${label}: ${value}`)
      .join('\n'),
    'If anything here is wrong, reply to this email and let us know.',
    footerText(),
  ].join('\n\n')
}

export const coachApplicationAdminUrl = (id: string) => siteUrl(`/admin/hiring?id=${encodeURIComponent(id)}`)

export function buildCoachApplicationNoticeHTML(data: CoachApplicationEmailData): string {
  return accountEmailShell(
    `New coach application: ${escapeHtml(data.fullName)}`,
    'New coach application',
    `
      ${paragraph(`<strong>${escapeHtml(data.fullName)}</strong> has applied to coach with TRFC.`)}
      ${summaryTable([...coachSummaryRows(data), ['Social', data.socialUrl], ['Video', data.videoUrl]])}
      ${actionButton('OPEN IN HIRING', coachApplicationAdminUrl(data.id))}`
  )
}

export function buildCoachApplicationNoticeText(data: CoachApplicationEmailData): string {
  return [
    `${data.fullName} has applied to coach with TRFC.`,
    [...coachSummaryRows(data), ['Social', data.socialUrl], ['Video', data.videoUrl]]
      .map(([label, value]) => `${label}: ${value}`)
      .join('\n'),
    `Open in Hiring: ${coachApplicationAdminUrl(data.id)}`,
  ].join('\n\n')
}

/** The notice names the member and program only. Health details stay inside the admin dashboard. */
export interface PainFlagNoticeData {
  memberName: string
  programName: string
}

export const PAIN_FLAG_NOTICE_SUBJECT = 'A coach flagged a member for pain or injury'

export const painFlagAdminUrl = () => siteUrl('/admin/pain-flags')

export function buildPainFlagNoticeHTML(data: PainFlagNoticeData): string {
  return accountEmailShell(
    PAIN_FLAG_NOTICE_SUBJECT,
    'Pain or injury flag',
    `
      ${paragraph(
        `A coach has flagged <strong>${escapeHtml(data.memberName)}</strong> in <strong>${escapeHtml(data.programName)}</strong>. Please follow up with them.`
      )}
      ${paragraph('Open the dashboard to see the coach note and mark it handled.')}
      ${actionButton('OPEN PAIN FLAGS', painFlagAdminUrl())}`
  )
}

export function buildPainFlagNoticeText(data: PainFlagNoticeData): string {
  return [
    `A coach has flagged ${data.memberName} in ${data.programName}. Please follow up with them.`,
    `Open the pain flags in the dashboard: ${painFlagAdminUrl()}`,
    footerText(),
  ].join('\n\n')
}

/** Report a problem: names coach and program only. The coach's note stays in the database. */
export interface ProgramReportNoticeData {
  coachName: string
  programName: string
}

export const PROGRAM_REPORT_NOTICE_SUBJECT = 'A coach reported a problem with a program'

export function buildProgramReportNoticeHTML(data: ProgramReportNoticeData): string {
  return accountEmailShell(
    PROGRAM_REPORT_NOTICE_SUBJECT,
    'Program problem report',
    `
      ${paragraph(
        `<strong>${escapeHtml(data.coachName)}</strong> reported a problem with <strong>${escapeHtml(data.programName)}</strong>. Please follow up with them.`
      )}
      ${paragraph('The coach note is saved on the server for admin follow-up.')}`
  )
}

export function buildProgramReportNoticeText(data: ProgramReportNoticeData): string {
  return [
    `${data.coachName} reported a problem with ${data.programName}. Please follow up with them.`,
    'The coach note is saved on the server for admin follow-up.',
    footerText(),
  ].join('\n\n')
}

export interface SundayCheckinReminderEmailData {
  memberName: string
  programName: string
  callWhen: string
  zoomLink: string
  programUrl: string
  stage: 'saturday_eve' | 'hour_before'
}

export function sundayCheckinReminderSubject(stage: 'saturday_eve' | 'hour_before'): string {
  return stage === 'saturday_eve'
    ? 'Sunday check-in tomorrow at 8 pm'
    : 'Sunday check-in starts in one hour'
}

export function buildSundayCheckinReminderHTML(data: SundayCheckinReminderEmailData): string {
  const lead =
    data.stage === 'saturday_eve'
      ? `Reminder: your <strong>${escapeHtml(data.programName)}</strong> Sunday check-in is tomorrow at ${escapeHtml(data.callWhen)}.`
      : `Your <strong>${escapeHtml(data.programName)}</strong> Sunday check-in starts in one hour (${escapeHtml(data.callWhen)}).`
  return accountEmailShell(
    sundayCheckinReminderSubject(data.stage),
    'Sunday check-in',
    `
      ${paragraph(escapeHtml(greeting(data.memberName)))}
      ${paragraph(lead)}
      ${paragraph('Join on Zoom with the button below, or open your program for the agenda.')}
      ${actionButton('JOIN ZOOM', data.zoomLink)}
      ${actionButton('OPEN PROGRAM', data.programUrl)}`
  )
}

export function buildSundayCheckinReminderText(data: SundayCheckinReminderEmailData): string {
  const lead =
    data.stage === 'saturday_eve'
      ? `Reminder: your ${data.programName} Sunday check-in is tomorrow at ${data.callWhen}.`
      : `Your ${data.programName} Sunday check-in starts in one hour (${data.callWhen}).`
  return [
    greeting(data.memberName),
    lead,
    `Join on Zoom: ${data.zoomLink}`,
    `Open program: ${data.programUrl}`,
    footerText(),
  ].join('\n\n')
}

export interface SundayRecapEmailData {
  memberName: string
  programName: string
  message: string
  recordingUrl: string | null
  programUrl: string
}

export const SUNDAY_RECAP_SUBJECT = 'Sunday check-in recap'

export function buildSundayRecapHTML(data: SundayRecapEmailData): string {
  return accountEmailShell(
    SUNDAY_RECAP_SUBJECT,
    'You missed the live call',
    `
      ${paragraph(escapeHtml(greeting(data.memberName)))}
      ${paragraph(
        `Here is a short recap from your <strong>${escapeHtml(data.programName)}</strong> Sunday check-in.`
      )}
      ${paragraph(escapeHtml(data.message))}
      ${
        data.recordingUrl
          ? `${paragraph('Watch the recording when you can.')}${actionButton('WATCH RECORDING', data.recordingUrl)}`
          : ''
      }
      ${actionButton('OPEN PROGRAM', data.programUrl)}`
  )
}

export function buildSundayRecapText(data: SundayRecapEmailData): string {
  return [
    greeting(data.memberName),
    `Here is a short recap from your ${data.programName} Sunday check-in.`,
    data.message,
    data.recordingUrl ? `Watch the recording: ${data.recordingUrl}` : '',
    `Open program: ${data.programUrl}`,
    footerText(),
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface CoachInvitationEmailData {
  fullName: string
  email: string
  activateUrl: string
  expiresInDays: number
}

export const COACH_INVITATION_SUBJECT = 'You are invited to coach with TRFC'

export function buildCoachInvitationEmailHTML(data: CoachInvitationEmailData): string {
  return accountEmailShell(
    COACH_INVITATION_SUBJECT,
    'Welcome to the coaching team',
    `
      ${paragraph(escapeHtml(greeting(data.fullName)))}
      ${paragraph('Your coach application with TRFC has been approved. Create your coach account with the link below.')}
      ${paragraph(`This link works for <strong>${data.expiresInDays} days</strong> and can only be used once.`)}
      ${actionButton('ACTIVATE COACH ACCOUNT', data.activateUrl)}
      ${paragraph('After you activate, sign in at the member login page to open your coach workspace.')}`
  )
}

export function buildCoachInvitationEmailText(data: CoachInvitationEmailData): string {
  return [
    greeting(data.fullName),
    'Your coach application with TRFC has been approved. Create your coach account with the link below.',
    `This link works for ${data.expiresInDays} days and can only be used once.`,
    `Activate coach account: ${data.activateUrl}`,
    'After you activate, sign in at the member login page to open your coach workspace.',
    footerText(),
  ].join('\n\n')
}

export interface MembershipWelcomeEmailData {
  name: string | null
  startsAt: Date
  endsAt: Date
  amount: number
  receipt: string | null
  isFounding: boolean
  isRenewal: boolean
}

export type MembershipReminderKind = 'd30' | 'd7' | 'expired' | 'grace_d25'

export interface MembershipReminderEmailData {
  name: string | null
  endsAt: Date
  renewalPrice: number
  renewalUntil: Date
}

const memberDate = (date: Date) =>
  date.toLocaleDateString('en-KE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' })
export const membershipPageUrl = () => siteUrl('/dashboard/membership')

export function membershipWelcomeSubject(data: Pick<MembershipWelcomeEmailData, 'isRenewal'>): string {
  return data.isRenewal ? 'Your TRFC membership is renewed' : "You're a TRFC member"
}

function membershipWelcomeLines(data: MembershipWelcomeEmailData): string[] {
  return [
    data.isRenewal
      ? `Thank you for renewing. Your new membership year runs from ${memberDate(data.startsAt)} to ${memberDate(data.endsAt)}.`
      : `Welcome to the member side of TRFC. Your membership runs from ${memberDate(data.startsAt)} to ${memberDate(data.endsAt)}.`,
    ...(data.isFounding
      ? ['You are one of our founding members. Your founding member badge is on your dashboard and your member pass.']
      : []),
    `You paid ${kes(data.amount)}${data.receipt ? ` (M-Pesa receipt ${data.receipt})` : ''}.`,
    'Your member perks, badge and past years are on your membership page.',
  ]
}

export function buildMembershipWelcomeEmailHTML(data: MembershipWelcomeEmailData): string {
  return accountEmailShell(
    membershipWelcomeSubject(data),
    data.isRenewal ? 'Membership renewed' : "You're a member",
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${membershipWelcomeLines(data).map((line) => paragraph(escapeHtml(line))).join('\n      ')}
      ${actionButton('MY MEMBERSHIP', membershipPageUrl())}`
  )
}

export function buildMembershipWelcomeEmailText(data: MembershipWelcomeEmailData): string {
  return [
    greeting(data.name),
    ...membershipWelcomeLines(data),
    `My membership: ${membershipPageUrl()}`,
    footerText(),
  ].join('\n\n')
}

export const MEMBERSHIP_REMINDER_SUBJECTS: Record<MembershipReminderKind, string> = {
  d30: 'Your TRFC membership ends in 30 days',
  d7: 'Your TRFC membership ends in 7 days',
  expired: 'Your TRFC membership has ended',
  grace_d25: '5 days left to renew at the member price',
}

function membershipReminderLines(kind: MembershipReminderKind, data: MembershipReminderEmailData): string[] {
  const price = kes(data.renewalPrice)
  switch (kind) {
    case 'd30':
    case 'd7':
      return [
        `Your TRFC membership ends on ${memberDate(data.endsAt)}.`,
        `Renew now for ${price}. Your new year starts the day your current one ends, so you lose no days.`,
      ]
    case 'expired':
      return [
        `Your TRFC membership ended on ${memberDate(data.endsAt)}. Your free account stays open.`,
        `You can still renew for ${price} until ${memberDate(data.renewalUntil)}. After that, membership is full price.`,
      ]
    case 'grace_d25':
      return [
        `You have 5 days left to renew your TRFC membership for ${price}.`,
        `The renewal price ends on ${memberDate(data.renewalUntil)}. After that, membership is full price.`,
      ]
  }
}

export function buildMembershipReminderEmailHTML(kind: MembershipReminderKind, data: MembershipReminderEmailData): string {
  return accountEmailShell(
    MEMBERSHIP_REMINDER_SUBJECTS[kind],
    kind === 'expired' ? 'Membership ended' : 'Time to renew',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${membershipReminderLines(kind, data).map((line) => paragraph(escapeHtml(line))).join('\n      ')}
      ${actionButton('RENEW MY MEMBERSHIP', membershipPageUrl())}`
  )
}

export function buildMembershipReminderEmailText(kind: MembershipReminderKind, data: MembershipReminderEmailData): string {
  return [
    greeting(data.name),
    ...membershipReminderLines(kind, data),
    `Renew my membership: ${membershipPageUrl()}`,
    footerText(),
  ].join('\n\n')
}

export interface PointsRankEmailData {
  name: string | null
  rank: number
  points: number
  eventTitle?: string | null
}

export function buildPointsRankEmailHTML(data: PointsRankEmailData): string {
  return accountEmailShell(
    'Your TRFC points rank',
    'You scored',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        data.eventTitle
          ? `After <strong>${escapeHtml(data.eventTitle)}</strong>, you are rank <strong>#${data.rank}</strong> with <strong>${data.points}</strong> season points.`
          : `You are rank <strong>#${data.rank}</strong> with <strong>${data.points}</strong> season points.`
      )}
      ${actionButton('VIEW MY POINTS', siteUrl('/dashboard/points'))}`
  )
}

export function buildPointsRankEmailText(data: PointsRankEmailData): string {
  return [
    greeting(data.name),
    data.eventTitle
      ? `After ${data.eventTitle}, you are rank #${data.rank} with ${data.points} season points.`
      : `You are rank #${data.rank} with ${data.points} season points.`,
    `View my points: ${siteUrl('/dashboard/points')}`,
    footerText(),
  ].join('\n\n')
}

export interface PointsWithin10EmailData {
  name: string | null
  rank: number
  gap: number
  pointsAbove: number
}

export function buildPointsWithin10EmailHTML(data: PointsWithin10EmailData): string {
  return accountEmailShell(
    'You are close on the TRFC board',
    'Almost there',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `You are rank <strong>#${data.rank}</strong> — only <strong>${data.gap}</strong> points behind the runner above you (${data.pointsAbove} pts).`
      )}
      ${actionButton('VIEW MY POINTS', siteUrl('/dashboard/points'))}`
  )
}

export function buildPointsWithin10EmailText(data: PointsWithin10EmailData): string {
  return [
    greeting(data.name),
    `You are rank #${data.rank} — only ${data.gap} points behind the runner above you (${data.pointsAbove} pts).`,
    `View my points: ${siteUrl('/dashboard/points')}`,
    footerText(),
  ].join('\n\n')
}

export interface PointsWeeklySummaryEmailData {
  name: string | null
  weekPoints: number
  streakProgress: number
  streakLength: number
  total: number
  rank: number | null
}

export function buildPointsWeeklySummaryEmailHTML(data: PointsWeeklySummaryEmailData): string {
  return accountEmailShell(
    'Your TRFC week in points',
    'Weekly summary',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${paragraph(
        `This week you earned <strong>${data.weekPoints}</strong> points. Season total: <strong>${data.total}</strong>${
          data.rank != null ? ` (rank #${data.rank})` : ''
        }.`
      )}
      ${paragraph(`Streak: ${data.streakProgress} of ${data.streakLength} Saturdays toward the next bonus.`)}
      ${actionButton('VIEW MY POINTS', siteUrl('/dashboard/points'))}`
  )
}

export function buildPointsWeeklySummaryEmailText(data: PointsWeeklySummaryEmailData): string {
  return [
    greeting(data.name),
    `This week you earned ${data.weekPoints} points. Season total: ${data.total}${
      data.rank != null ? ` (rank #${data.rank})` : ''
    }.`,
    `Streak: ${data.streakProgress} of ${data.streakLength} Saturdays toward the next bonus.`,
    `View my points: ${siteUrl('/dashboard/points')}`,
    footerText(),
  ].join('\n\n')
}

export interface PointsAdminDigestEmailData {
  openFlags: number
  scanGaps: string[]
  doubleScans: string[]
  hotCaptains: string[]
}

export function buildPointsAdminDigestEmailHTML(data: PointsAdminDigestEmailData): string {
  const list = (items: string[]) =>
    items.length
      ? `<ul style="margin:0 0 16px;padding-left:20px;color:#374151;font-size:14px;line-height:1.5;">${items
          .map((i) => `<li>${escapeHtml(i)}</li>`)
          .join('')}</ul>`
      : paragraph('None')
  return accountEmailShell(
    'TRFC points Monday digest',
    'Monday digest',
    `
      ${paragraph(`Open fairness flags: <strong>${data.openFlags}</strong>`)}
      ${paragraph('<strong>Scans vs headcount</strong>')}
      ${list(data.scanGaps)}
      ${paragraph('<strong>Members scanned at overlapping events</strong>')}
      ${list(data.doubleScans)}
      ${paragraph('<strong>Captains scanning &gt;2× their 4-week average</strong>')}
      ${list(data.hotCaptains)}
      ${actionButton('OPEN ADMIN POINTS', siteUrl('/admin/points'))}`
  )
}

export function buildPointsAdminDigestEmailText(data: PointsAdminDigestEmailData): string {
  return [
    'TRFC points Monday digest',
    `Open fairness flags: ${data.openFlags}`,
    'Scans vs headcount:',
    ...(data.scanGaps.length ? data.scanGaps : ['None']),
    'Overlapping scans:',
    ...(data.doubleScans.length ? data.doubleScans : ['None']),
    'Hot captains:',
    ...(data.hotCaptains.length ? data.hotCaptains : ['None']),
    `Admin: ${siteUrl('/admin/points')}`,
    footerText(),
  ].join('\n\n')
}

export type FinderLeadReminderStage = 1 | 2

export const FINDER_LEAD_REMINDER_SUBJECTS: Record<FinderLeadReminderStage, string> = {
  1: 'Your TRFC program plan is still ready',
  2: 'Last reminder: finish joining your TRFC program',
}

export interface FinderLeadReminderEmailData {
  name: string | null
  programName: string | null
  resumeUrl: string
  unsubscribeToken: string
}

function finderLeadUnsubscribeUrl(token: string): string {
  return siteUrl(`/unsubscribe?scope=finder-lead&token=${encodeURIComponent(token)}`)
}

function finderLeadReminderLines(
  stage: FinderLeadReminderStage,
  data: FinderLeadReminderEmailData
): string[] {
  const programBit = data.programName ? ` for ${data.programName}` : ''
  if (stage === 1) {
    return [
      `You finished Find My Program${programBit}, but you have not checked out yet.`,
      'Your answers are still on your device. Open the link below to pick up where you left off and join.',
    ]
  }
  return [
    `This is a last reminder about the TRFC program we matched you with${programBit}.`,
    'Spots and December bonuses do not wait forever. Resume your plan and finish checkout when you are ready.',
  ]
}

export function buildFinderLeadReminderEmailHTML(
  stage: FinderLeadReminderStage,
  data: FinderLeadReminderEmailData
): string {
  const unsub = finderLeadUnsubscribeUrl(data.unsubscribeToken)
  return accountEmailShell(
    FINDER_LEAD_REMINDER_SUBJECTS[stage],
    stage === 1 ? 'Your plan is ready' : 'Last reminder',
    `
      ${paragraph(escapeHtml(greeting(data.name)))}
      ${finderLeadReminderLines(stage, data).map((line) => paragraph(escapeHtml(line))).join('\n      ')}
      ${actionButton('SEE MY PROGRAM', data.resumeUrl)}
      <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b7280;">
        You get these because you asked where to send your TRFC plan.
        <a href="${escapeHtml(unsub)}" style="color:#b45309;">Stop these emails</a>
      </p>`
  )
}

export function buildFinderLeadReminderEmailText(
  stage: FinderLeadReminderStage,
  data: FinderLeadReminderEmailData
): string {
  return [
    greeting(data.name),
    ...finderLeadReminderLines(stage, data),
    `See my program: ${data.resumeUrl}`,
    `Stop these emails: ${finderLeadUnsubscribeUrl(data.unsubscribeToken)}`,
    footerText(),
  ].join('\n\n')
}

export function buildEventFeedbackEmailHTML(data: {
  name?: string | null
  eventTitle: string
  replyUrl: string
}): string {
  const hello = data.name ? `Hi ${escapeHtml(data.name)},` : 'Hi,'
  return `<p>${hello}</p>
<p>Thanks for coming to <strong>${escapeHtml(data.eventTitle)}</strong>. Please sign in and send a short testimonial or feedback about the event.</p>
<p><a href="${escapeHtml(data.replyUrl)}">Send your reply</a></p>`
}

export function buildEventFeedbackEmailText(data: {
  name?: string | null
  eventTitle: string
  replyUrl: string
}): string {
  const hello = data.name ? `Hi ${data.name},` : 'Hi,'
  return `${hello}\n\nThanks for coming to ${data.eventTitle}. Please sign in and send a short testimonial or feedback about the event.\n\n${data.replyUrl}`
}

export default {
  buildTicketEmailHTML,
  buildTicketEmailText,
  buildTicketBatchEmailHTML,
  buildTicketBatchEmailText,
  buildMedalBatchEmailHTML,
  buildMedalBatchEmailText,
  buildOrderConfirmationEmailHTML,
  buildOrderConfirmationEmailText,
  buildFlashReminderEmailHTML,
  buildFlashReminderEmailText,
  buildFinderLeadReminderEmailHTML,
  buildFinderLeadReminderEmailText,
}
