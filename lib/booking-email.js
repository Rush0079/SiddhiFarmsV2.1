import { getPooledGmailTransporter } from './mailer.js'
import { normaliseBookingTerms } from './booking-terms.js'
import { getPublicAppUrl } from './whatsapp.js'
import { toIstExcelDate, formatIstIsoDate, getBookingCategory } from '../features/bookings/models/booking.model.js'
import { isWaterParkPassEligible } from '../features/waterpark-pass/models/waterpark-pass.model.js'
import { buildWaterParkPassUrl, generateWaterParkPassQrBuffer } from './waterpark-pass-crypto.js'
import { normalizeInstagramShowcase } from '../features/instagram/models/instagram.model.js'

const RESORT_NAME = 'Siddhi Farms Resort and Water Park'
const DEFAULT_CONTACT_PHONE = '9552265572'
const DEFAULT_MAP_URL = 'https://maps.app.goo.gl/iBiKXi45sJ99vrV69'
const DEFAULT_CHECK_IN_TIME = '11:00'
const DEFAULT_CHECK_OUT_TIME = '10:00'
const CURRENCY = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const DATE = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const DATE_TIME = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character])
}

function date(value, withTime = false) {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? String(value) : (withTime ? DATE_TIME : DATE).format(parsed)
}

function displayTime(value, fallback) {
  const [hours, minutes] = String(value || fallback).split(':').map(Number)
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour = hours % 12 || 12
  return `${hour}:${String(minutes || 0).padStart(2, '0')} ${suffix}`
}

function invoiceRows(booking, { partialPaidNow = 0 } = {}) {
  const pending = Number(booking.pending_amount || 0)
  const paidSoFar = Number(booking.paid_amount || (booking.paid ? booking.amount : 0))
  const total = Number(booking.total_amount || (Number(booking.amount || 0) + pending))
  const partialNow = Math.max(0, Math.round(Number(partialPaidNow || 0)))

  const isShortStay = booking.stay_type === 'short_stay' || Boolean(booking.is_short_stay)
  const isDayTour = ['One Day Tour', 'Water Park', 'Mini Water Park', 'One Day Tour + Mini Water Park', 'One Day Tour + Mini Adventure Park'].includes(booking.service)
  const isEvent = ['Engagement Ceremony', 'Birthday Party', 'Get Together', 'Wedding Ceremony'].includes(booking.service)
  const bookingTypeLabel = isEvent ? 'Event Reservation (1 Day)' : (isShortStay ? 'Day Use / Short Stay' : (isDayTour ? 'Day Tour & Water Park' : 'Overnight Stay'))

  return [
    ['Booking ID', booking.id],
    ['Guest', booking.name],
    ['Phone', booking.phone],
    ['Service / Occasion', booking.service],
    ['Reservation Type', bookingTypeLabel],
    ['Guests', `${booking.guests} Guest(s)`],
    ...(isEvent ? [
      ['Event Date', date(booking.check_in)],
      ['Event Timings', `${displayTime(booking.check_in_time, '09:00')} to ${displayTime(booking.check_out_time, '22:00')} (Single-Day Event)`],
      ['Duration', '1 Day Package'],
    ] : isShortStay ? [
      ['Stay Date', date(booking.check_in)],
      ['Short Stay Hours', `${displayTime(booking.check_in_time, '11:00')} to ${displayTime(booking.check_out_time, '15:00')} (Day Use)`],
      ['Duration', 'Day Use / Short Stay'],
    ] : isDayTour ? [
      ['Visit Date', date(booking.check_in)],
      ['Park / Tour Timings', `${displayTime(booking.check_in_time, '09:30')} to ${displayTime(booking.check_out_time, '18:00')}`],
      ['Duration', '1 Day Tour'],
    ] : [
      ['Check-in (from)', `${date(booking.check_in)} · ${displayTime(booking.check_in_time, DEFAULT_CHECK_IN_TIME)}`],
      ['Check-out (by)', `${date(booking.check_out)} · ${displayTime(booking.check_out_time, DEFAULT_CHECK_OUT_TIME)}`],
      ['Duration', `${booking.nights} Night(s)`],
    ]),
    ['Total Bill', CURRENCY.format(total)],
    ...(booking.discount > 0 ? [['Discount applied', `−${CURRENCY.format(Number(booking.discount))}`]] : []),
    ...(partialNow > 0 ? [['Payment received now', CURRENCY.format(partialNow)]] : []),
    ...(pending > 0 ? [
      ['Total paid so far', CURRENCY.format(paidSoFar)],
      ['Pending balance', `${CURRENCY.format(pending)} (Due at check-in)`],
    ] : [
      ['Amount paid', CURRENCY.format(paidSoFar || total)],
    ]),
    // Aadhaar info
    ...(booking.aadhaar_number ? [
      ['', ''], // spacer
      ['Govt ID (Aadhaar)', booking.aadhaar_number],
    ] : []),
  ]
}

function invoiceHtml(booking, { recipient = 'guest', paymentSource, waterParkPassUrl = '', partialPaidNow = 0, instagram = null } = {}) {
  const pending = Number(booking.pending_amount || 0)
  const partialNow = Math.max(0, Math.round(Number(partialPaidNow || 0)))
  const rows = invoiceRows(booking, { partialPaidNow: partialNow }).map(([label, value]) => `<tr><td style="padding:8px 12px;border-bottom:1px solid #e6ece8;color:#5b6a63">${safe(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e6ece8;font-weight:600;color:#173d35">${safe(value)}</td></tr>`).join('')
  const guestMessage = recipient === 'guest'
    ? partialNow > 0
      ? `<p style="margin:0 0 16px;color:#334b40">Hello ${safe(booking.name)}, we have received your ${pending > 0 ? 'partial ' : ''}payment of <strong>${CURRENCY.format(partialNow)}</strong>${paymentSource ? ` (${safe(paymentSource)})` : ''} for booking <strong>${safe(booking.id)}</strong>${pending > 0 ? `, with ${CURRENCY.format(pending)} balance remaining` : ' and your balance is now settled in full'}. Please keep this updated receipt for your records.</p>`
      : `<p style="margin:0 0 16px;color:#334b40">Hello ${safe(booking.name)}, your ${pending > 0 ? 'advance payment has been received and your booking is confirmed' : 'payment has been received in full and your booking is confirmed'}. Please keep this invoice for your records.</p>`
    : partialNow > 0
      ? `<p style="margin:0 0 16px;color:#334b40">A partial payment of <strong>${CURRENCY.format(partialNow)}</strong> has been approved${paymentSource ? ` via ${safe(paymentSource)}` : ''}${pending > 0 ? ` (${CURRENCY.format(pending)} pending remaining)` : ' (balance now cleared in full)'}. The latest 30-day booking report is attached.</p>`
      : `<p style="margin:0 0 16px;color:#334b40">A payment has been confirmed${paymentSource ? ` via ${safe(paymentSource)}` : ''}. The latest 30-day booking report is attached.</p>`
  
  const appUrl = getPublicAppUrl()
  const payBalanceUrl = `${appUrl}/pay/${encodeURIComponent(booking.id)}`
  
  const pendingBalanceCard = (recipient === 'guest' && pending > 0)
    ? `<div style="margin:20px 0;padding:20px;background:#fef9ee;border:1px solid #f6d892;border-radius:12px">
        <div style="color:#925f0a;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">⏳ Pending Balance Due</div>
        <div style="font-size:24px;font-weight:700;color:#173d35;margin:6px 0">${CURRENCY.format(pending)}</div>
        <p style="margin:0 0 16px;font-size:13px;color:#5a4918;line-height:1.5">
          Your advance booking is confirmed! You can clear your remaining balance of <strong>${CURRENCY.format(pending)}</strong> anytime online before your stay, or upon arrival at the resort.
        </p>
        <a href="${payBalanceUrl}" style="display:inline-block;padding:12px 24px;background:#173d35;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px;box-shadow:0 2px 4px rgba(0,0,0,0.1)">
          Pay Pending Balance Online (${CURRENCY.format(pending)}) &rarr;
        </a>
      </div>`
    : ''

  const contactPhone = process.env.OWNER_CONTACT_PHONE?.trim() || DEFAULT_CONTACT_PHONE
  const configuredMapUrl = process.env.RESORT_MAP_URL?.trim()
  const mapUrl = configuredMapUrl?.startsWith('https://') ? configuredMapUrl : DEFAULT_MAP_URL
  const insta = normalizeInstagramShowcase(instagram)
  const guestContact = recipient === 'guest'
    ? `<div style="margin-top:22px;padding:16px;border-radius:10px;background:#f3f5ef;color:#173d35"><strong style="font-size:15px">Need help with your booking?</strong><p style="margin:8px 0 0;font-size:14px">Call the resort owner at <a href="tel:${safe(contactPhone.replace(/[^+\d]/g, ''))}" style="color:#315d4c;font-weight:700;text-decoration:none">${safe(contactPhone)}</a>.</p><p style="margin:8px 0 0;font-size:14px"><a href="${safe(mapUrl)}" style="color:#315d4c;font-weight:700">Open ${RESORT_NAME} in Google Maps →</a></p></div><div style="margin-top:14px;padding:16px;border-radius:10px;background:#fcfbf7;border:1px solid #e3ebe0;color:#173d35"><strong style="font-size:14px">📸 ${safe(insta.tagPromptTitle)} (@${safe(insta.handle)})</strong><p style="margin:6px 0 0;font-size:13px;color:#4a5d54;line-height:1.5">${safe(insta.tagPromptText)}</p><p style="margin:8px 0 0;font-size:13px"><a href="${safe(insta.profileUrl)}" style="color:#c56c3b;font-weight:700;text-decoration:none">Follow &amp; Tag @${safe(insta.handle)} on Instagram &rarr;</a></p></div>`
    : ''

  // Terms and conditions summary
  const terms = normaliseBookingTerms({
    version: booking.terms_version,
    terms: booking.terms_content,
  })
  const termsList = (terms.terms || []).map(t => `<li style="margin:0 0 6px">${safe(t)}</li>`).join('')
  const termsSection = recipient === 'guest' && termsList
    ? `<div style="margin-top:24px;padding-top:20px;border-top:1px solid #dbe4d7">
        <h3 style="margin:0 0 10px;font-size:15px;color:#173d35">📜 Booking Terms & House Rules (v${safe(terms.version)})</h3>
        <ol style="padding-left:18px;margin:0;font-size:12px;color:#55665d;line-height:1.55">
          ${termsList}
        </ol>
      </div>`
    : ''

  const waterParkPassSection =
    recipient === 'guest' && waterParkPassUrl
      ? `<div style="margin:22px 0;padding:22px;background:#f3f8f4;border:1px solid #b9d7c0;border-radius:14px;text-align:center">
          <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#1b4332">🎫 Water Park Entry &amp; Lunch Digital QR Pass</div>
          <div style="margin:6px 0 4px;font-size:20px;font-weight:700;color:#173d35">Admits ${safe(Math.max(1, Number(booking.guests || 1)))} Guest(s)</div>
          <p style="margin:0 0 14px;font-size:13px;color:#334b40;line-height:1.5">
            Show this QR code at both the <strong>Water Park Entry Gate</strong> and the <strong>Canteen Lunch Counter</strong>. Staff will verify and count your group of ${safe(Math.max(1, Number(booking.guests || 1)))}.
          </p>
          <div style="display:inline-block;padding:10px;background:#ffffff;border:1px solid #dbe4d7;border-radius:12px">
            <img src="cid:waterpark-pass-qr" alt="Water Park Entry & Lunch QR Pass" width="210" height="210" style="display:block;border-radius:6px" />
          </div>
          <div style="margin-top:14px">
            <a href="${safe(waterParkPassUrl)}" style="display:inline-block;padding:11px 22px;background:#173d35;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px">
              Open Live Digital Pass &rarr;
            </a>
          </div>
        </div>`
      : ''

  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f5ef;font-family:Arial,sans-serif"><div style="max-width:640px;margin:auto;background:#ffffff;border:1px solid #dbe4d7;border-radius:14px;overflow:hidden"><div style="padding:22px 28px;background:#173d35;color:#fff"><div style="font-size:12px;letter-spacing:1.6px;text-transform:uppercase;color:#d5b36a">${pending > 0 ? 'Advance Booking Confirmed' : 'Booking Confirmed'}</div><h1 style="margin:8px 0 0;font-size:26px;font-weight:600">${RESORT_NAME}</h1></div><div style="padding:28px">${guestMessage}${waterParkPassSection}${pendingBalanceCard}<h2 style="margin:20px 0 10px;font-size:18px;color:#173d35">Booking invoice</h2><table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>${guestContact}${termsSection}<p style="margin:20px 0 0;color:#68756e;font-size:12px">Recorded on ${safe(date(new Date(), true))}. For help, reply to this email and quote booking ${safe(booking.id)}.</p></div></div></body></html>`
}

export async function createBookingsWorkbook(bookings) {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = RESORT_NAME
  workbook.created = new Date()
  const sheet = workbook.addWorksheet('Last 30 Days Bookings', { views: [{ state: 'frozen', ySplit: 2 }] })
  sheet.mergeCells('A1:Q1')
  const title = sheet.getCell('A1')
  title.value = `${RESORT_NAME} — Bookings created in the last 30 days`
  title.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } }
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173D35' } }
  title.alignment = { horizontal: 'center' }

  sheet.columns = [
    { key: 'id', width: 17 }, { key: 'name', width: 24 }, { key: 'phone', width: 16 },
    { key: 'service', width: 29 }, { key: 'guests', width: 10 }, { key: 'checkIn', width: 15 },
    { key: 'checkInTime', width: 16 }, { key: 'checkOut', width: 15 }, { key: 'checkOutTime', width: 16 },
    { key: 'nights', width: 9 }, { key: 'totalBill', width: 16 }, { key: 'paidAmount', width: 16 }, { key: 'pendingAmount', width: 16 },
    { key: 'paymentStatus', width: 16 }, { key: 'status', width: 15 }, { key: 'createdAt', width: 24 },
    { key: 'category', width: 16 },
  ]
  const header = sheet.addRow(['Booking ID', 'Customer name', 'Phone', 'Service', 'Guests', 'Check-in', 'Check-in time', 'Check-out', 'Check-out time', 'Nights', 'Total Bill (INR)', 'Paid (INR)', 'Pending (INR)', 'Payment Status', 'Booking Status', 'Booked at (IST)', 'Category'])
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315D4C' } }
  header.alignment = { vertical: 'middle', wrapText: true }

  for (const booking of bookings) {
    const pending = Number(booking.pending_amount || 0)
    const paidSoFar = Number(booking.paid_amount || (booking.paid ? booking.amount : 0))
    const total = Number(booking.total_amount || (Number(booking.amount || 0) + pending))
    const payStatus = pending > 0 ? (booking.paid ? 'Advance Paid' : 'Unpaid') : (booking.paid ? 'Fully Paid' : 'Unpaid')
    const bookedAtIst = toIstExcelDate(booking.created_at)
    const row = sheet.addRow({
      id: booking.id, name: booking.name, phone: booking.phone, service: booking.service,
      guests: Number(booking.guests || 0), checkIn: new Date(booking.check_in),
      checkInTime: displayTime(booking.check_in_time, DEFAULT_CHECK_IN_TIME), checkOut: new Date(booking.check_out),
      checkOutTime: displayTime(booking.check_out_time, DEFAULT_CHECK_OUT_TIME), nights: Number(booking.nights || 0),
      totalBill: total,
      paidAmount: paidSoFar,
      pendingAmount: pending,
      paymentStatus: payStatus,
      status: booking.status,
      createdAt: bookedAtIst || '—',
      category: getBookingCategory(booking),
    })
    row.getCell('F').numFmt = 'dd-mmm-yyyy'
    row.getCell('H').numFmt = 'dd-mmm-yyyy'
    row.getCell('K').numFmt = '₹#,##0'
    row.getCell('L').numFmt = '₹#,##0'
    row.getCell('M').numFmt = '₹#,##0'
    if (bookedAtIst) row.getCell('P').numFmt = 'dd-mmm-yyyy hh:mm AM/PM'
  }

  sheet.autoFilter = { from: 'A2', to: `Q${Math.max(2, sheet.rowCount)}` }
  sheet.getRow(1).height = 25
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

export function normalizeEmailAddress(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const bracketMatch = raw.match(/<([^>]+)>/)
  const candidate = (bracketMatch ? bracketMatch[1] : raw).trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate : ''
}

function canonicalMailboxKey(email) {
  const normalized = normalizeEmailAddress(email)
  if (!normalized) return ''
  const atIndex = normalized.lastIndexOf('@')
  let local = normalized.slice(0, atIndex)
  let domain = normalized.slice(atIndex + 1)
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    domain = 'gmail.com'
    local = local.split('+')[0].replace(/\./g, '')
  }
  return `${local}@${domain}`
}

export function isSameMailbox(emailA, emailB) {
  const keyA = canonicalMailboxKey(emailA)
  const keyB = canonicalMailboxKey(emailB)
  return Boolean(keyA && keyB && keyA === keyB)
}

/**
 * Separates customer invoice recipient from owner Excel report recipients.
 * When a customer invoice is being dispatched (`sendCustomer !== false`), any owner address
 * matching the customer's mailbox (including Gmail +tag and dot aliases) is excluded from
 * receiving the multi-guest 30-day Excel workbook so the spreadsheet never lands in a
 * customer inbox — even during self-testing or accidental OWNER_EMAILS overlap.
 */
export function partitionBookingEmailRecipients({ bookingEmail, owners = [], sendCustomer = true, sendOwners = true } = {}) {
  const customerRecipient = sendCustomer ? normalizeEmailAddress(bookingEmail) : ''
  const dedupedOwners = []
  const seenOwnerKeys = new Set()

  for (const rawOwner of owners) {
    const normalized = normalizeEmailAddress(rawOwner)
    if (!normalized) continue
    const key = canonicalMailboxKey(normalized)
    if (seenOwnerKeys.has(key)) continue
    seenOwnerKeys.add(key)
    dedupedOwners.push(normalized)
  }

  if (!sendOwners) {
    return {
      customerRecipient,
      ownerRecipients: [],
      skippedOwnerMatches: [],
      ownersConfigured: dedupedOwners.length,
    }
  }

  const ownerRecipients = []
  const skippedOwnerMatches = []

  for (const ownerEmail of dedupedOwners) {
    if (customerRecipient && isSameMailbox(ownerEmail, customerRecipient)) {
      skippedOwnerMatches.push(ownerEmail)
      continue
    }
    ownerRecipients.push(ownerEmail)
  }

  return {
    customerRecipient,
    ownerRecipients,
    skippedOwnerMatches,
    ownersConfigured: dedupedOwners.length,
  }
}

/**
 * Merges Primary/Secondary Owners (`super_admin`) and Managers (`manager`) from Supabase profiles
 * with optional fallback env addresses while strictly blocking `staff` and `customer` mailboxes
 * from ever receiving the multi-booking owner Excel spreadsheet.
 */
export function mergeAuthorizedReportRecipients({ profileRows = [], envOwners = [] } = {}) {
  const blockedKeys = new Set()
  const authorizedEmails = []

  for (const row of Array.isArray(profileRows) ? profileRows : []) {
    const email = normalizeEmailAddress(row?.email)
    if (!email) continue
    const role = String(row?.role || 'customer').trim().toLowerCase()
    if (role === 'super_admin' || role === 'manager') {
      authorizedEmails.push(email)
    } else {
      blockedKeys.add(canonicalMailboxKey(email))
    }
  }

  for (const envEmail of Array.isArray(envOwners) ? envOwners : []) {
    const email = normalizeEmailAddress(envEmail)
    if (!email) continue
    const key = canonicalMailboxKey(email)
    if (blockedKeys.has(key)) continue
    authorizedEmails.push(email)
  }

  const deduped = []
  const seen = new Set()
  for (const email of authorizedEmails) {
    const key = canonicalMailboxKey(email)
    if (!key || seen.has(key)) continue
    seen.add(key)
    deduped.push(email)
  }
  return deduped
}

export function getEnvOwnerEmails() {
  return (process.env.OWNER_EMAILS || process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(normalizeEmailAddress)
    .filter(Boolean)
}

function getMailConfig() {
  const user = process.env.GMAIL_USER?.trim()
  const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '')
  const owners = getEnvOwnerEmails()
  return { user, appPassword, owners: Array.from(new Set(owners)) }
}

function termsEmailHtml(booking, bookingTerms) {
  const terms = normaliseBookingTerms({
    version: booking.terms_version || bookingTerms?.version,
    terms: booking.terms_content || bookingTerms?.terms,
  })
  const BOOKING_TERMS_VERSION = terms.version
  const BOOKING_TERMS = terms.terms
  const termRows = BOOKING_TERMS.map(term => `<li style="margin:0 0 8px">${safe(term)}</li>`).join('')
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f5ef;font-family:Arial,sans-serif"><div style="max-width:640px;margin:auto;background:#ffffff;border:1px solid #dbe4d7;border-radius:14px;overflow:hidden"><div style="padding:22px 28px;background:#173d35;color:#fff"><div style="font-size:12px;letter-spacing:1.6px;text-transform:uppercase;color:#d5b36a">Booking terms</div><h1 style="margin:8px 0 0;font-size:26px;font-weight:600">${RESORT_NAME}</h1></div><div style="padding:28px;color:#334b40"><p style="margin:0 0 16px">Hello ${safe(booking.name)}, we received your booking request <strong>${safe(booking.id)}</strong> for ${safe(booking.service)}. You accepted the following terms and conditions (version ${BOOKING_TERMS_VERSION}):</p><ol style="padding-left:20px;font-size:14px;line-height:1.45">${termRows}</ol><p style="margin:20px 0 0;color:#68756e;font-size:12px">Keep this email for your records. Payment and booking confirmation are sent separately.</p></div></div></body></html>`
}

/** Sends the booking terms immediately after a customer creates a booking request. */
export async function sendBookingTermsEmail(booking, bookingTerms) {
  const { user, appPassword } = getMailConfig()
  if (!user || !appPassword || !booking.email) return { sent: false, reason: 'gmail-not-configured-or-no-customer-email' }
  try {
    const transporter = getPooledGmailTransporter(user, appPassword)
    await transporter.sendMail({
      from: `${RESORT_NAME} <${process.env.GMAIL_FROM?.trim() || user}>`,
      to: booking.email,
      subject: `Booking terms & conditions — ${booking.id}`,
      html: termsEmailHtml(booking, bookingTerms),
    })
    return { sent: true }
  } catch (error) {
    console.error(`Booking terms email failed for ${booking.id}:`, error)
    return { sent: false, reason: 'delivery-failed' }
  }
}

/**
 * Constructs strictly isolated Nodemailer payloads for guest (HTML invoice only, no attachments)
 * and owners (owner summary + 30-day multi-booking Excel workbook).
 */
export async function buildPaidBookingMailPayloads({
  booking,
  last30DaysBookings,
  paymentSource,
  fromAddress,
  owners = [],
  sendCustomer = true,
  sendOwners = true,
  partialPaidNow = 0,
  instagram = null,
}) {
  const pending = Number(booking.pending_amount || 0)
  const partialNow = Math.max(0, Math.round(Number(partialPaidNow || 0)))
  const { customerRecipient, ownerRecipients, skippedOwnerMatches, ownersConfigured } =
    partitionBookingEmailRecipients({
      bookingEmail: booking?.email,
      owners,
      sendCustomer,
      sendOwners,
    })

  let guestMail = null
  if (customerRecipient) {
    let waterParkPassUrl = ''
    let guestAttachments = null
    if (isWaterParkPassEligible(booking)) {
      waterParkPassUrl = buildWaterParkPassUrl(booking.id)
      const qrPng = await generateWaterParkPassQrBuffer(booking.id)
      guestAttachments = [
        {
          filename: 'waterpark-entry-lunch-qr-pass.png',
          content: qrPng,
          cid: 'waterpark-pass-qr',
          contentType: 'image/png',
        },
      ]
    }
    guestMail = {
      from: fromAddress,
      to: customerRecipient,
      subject:
        partialNow > 0 && pending > 0
          ? `Partial payment (${CURRENCY.format(partialNow)}) received — booking ${booking.id}`
          : pending > 0
            ? `Advance payment received — booking ${booking.id}`
            : `Payment received — booking ${booking.id}`,
      html: invoiceHtml(booking, { recipient: 'guest', paymentSource, waterParkPassUrl, partialPaidNow: partialNow, instagram }),
      ...(guestAttachments ? { attachments: guestAttachments } : {}),
    }
  }

  let ownerMails = []
  if (ownerRecipients.length) {
    const report = await createBookingsWorkbook(last30DaysBookings)
    const filename = `siddhi-farm-bookings-last-30-days-${formatIstIsoDate()}.xlsx`
    ownerMails = ownerRecipients.map((owner) => ({
      from: fromAddress,
      to: owner,
      subject:
        partialNow > 0
          ? `[Partial Payment ${CURRENCY.format(partialNow)}] Booking ${booking.id} — ${booking.name}`
          : pending > 0
            ? `[Advance Paid] Booking ${booking.id} — ${booking.name}`
            : `[Fully Paid] Booking ${booking.id} — ${booking.name}`,
      html: invoiceHtml(booking, { recipient: 'owner', paymentSource, partialPaidNow: partialNow }),
      attachments: [
        {
          filename,
          content: report,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    }))
  }

  return {
    guestMail,
    ownerMails,
    skippedOwnerMatches,
    ownersConfigured,
  }
}

/** Sends the customer invoice and a separate owner/manager email with the 30-day XLSX report. */
export async function sendPaidBookingEmails({
  booking,
  last30DaysBookings,
  paymentSource,
  owners: explicitOwners = null,
  sendCustomer = true,
  sendOwners = true,
  partialPaidNow = 0,
  instagram = null,
}) {
  const { user, appPassword, owners: envOwners } = getMailConfig()
  const owners = Array.isArray(explicitOwners) && explicitOwners.length ? explicitOwners : envOwners
  if (!user || !appPassword) {
    console.warn('Payment email skipped: GMAIL_USER or GMAIL_APP_PASSWORD is not configured.')
    return { sent: false, reason: 'gmail-not-configured' }
  }

  const fromAddress = `${RESORT_NAME} <${process.env.GMAIL_FROM?.trim() || user}>`
  const { guestMail, ownerMails, skippedOwnerMatches, ownersConfigured } =
    await buildPaidBookingMailPayloads({
      booking,
      last30DaysBookings,
      paymentSource,
      fromAddress,
      owners,
      sendCustomer,
      sendOwners,
      partialPaidNow,
      instagram,
    })

  if (skippedOwnerMatches.length) {
    console.warn(
      `[EMAIL:OWNER_EXCLUDED_CUSTOMER_MATCH] Withheld owner Excel attachment from ${skippedOwnerMatches.length} address(es) for ${booking.id} because it matches customer booking.email.`
    )
  }

  if (sendOwners && !ownersConfigured) {
    console.warn(`[EMAIL:OWNERS_SKIPPED] OWNER_EMAILS is not configured; skipping owner 30-day XLSX report for ${booking.id}.`)
  }

  const transporter = getPooledGmailTransporter(user, appPassword)
  const jobs = []
  if (guestMail) jobs.push(transporter.sendMail(guestMail))
  for (const ownerMail of ownerMails) jobs.push(transporter.sendMail(ownerMail))

  if (!jobs.length) {
    const reason = sendOwners && !ownersConfigured ? 'no-owner-recipients' : 'no-recipients'
    console.warn(`Payment email skipped for ${booking.id}: ${reason}.`)
    return { sent: false, reason, customer: false, owners: 0 }
  }

  await Promise.all(jobs)
  const ownerCount = ownerMails.length
  const ownerWarning =
    sendOwners && ownersConfigured === 0
      ? 'OWNER_EMAILS is not configured'
      : sendOwners && ownerCount === 0 && skippedOwnerMatches.length > 0
      ? 'Owner Excel withheld because customer email matches OWNER_EMAILS'
      : undefined

  return {
    sent: true,
    customer: Boolean(guestMail),
    owners: ownerCount,
    skippedOwnerMatches: skippedOwnerMatches.length,
    ...(ownerWarning ? { ownerWarning } : {}),
  }
}

/**
 * Sends an instant email notification to resort owners/super-admins whenever admin configurations are modified.
 * @param {object} params
 * @param {string} params.category - E.g. 'Pricing Matrix', 'Coupons', 'Flash Sale', 'Payments', 'Terms', 'User Management'
 * @param {string} params.action - E.g. 'Rates Updated', 'Coupon Created', 'Flash Sale Scheduled'
 * @param {string} params.changedBy - Operator email
 * @param {string} [params.role] - Operator role
 * @param {object|string} [params.details] - Key/value pairs or description of changes
 * @param {string[]} [params.additionalRecipients] - Additional super admin emails if needed
 */
export async function sendAdminConfigAlert({ category, action, changedBy, role = 'admin', details = {}, additionalRecipients = [] }) {
  const { user, appPassword, owners } = getMailConfig()
  if (!user || !appPassword) {
    console.warn(`[ALERT:SKIPPED] Cannot send config alert for "${category} - ${action}": GMAIL credentials not set.`)
    return { sent: false, reason: 'gmail-not-configured' }
  }

  const recipients = Array.from(new Set([...owners, ...(additionalRecipients || [])])).filter(Boolean)
  if (!recipients.length) {
    recipients.push(user)
  }

  const timestamp = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date())

  let detailsHtml = ''
  if (typeof details === 'string') {
    detailsHtml = `<p style="margin:8px 0;font-size:14px;line-height:1.5;color:#334b40">${safe(details)}</p>`
  } else if (typeof details === 'object' && details !== null) {
    const rows = Object.entries(details).map(([k, v]) => {
      const valStr = typeof v === 'object' && v !== null ? JSON.stringify(v, null, 2) : String(v ?? '—')
      return `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eef2eb;font-weight:600;color:#173d35;font-size:13px;width:35%">${safe(k)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eef2eb;color:#475569;font-size:13px;word-break:break-word"><pre style="margin:0;font-family:inherit;white-space:pre-wrap">${safe(valStr)}</pre></td>
      </tr>`
    }).join('')

    detailsHtml = `<table style="width:100%;border-collapse:collapse;margin-top:12px;background:#fbfdfa;border:1px solid #dfe7dc;border-radius:8px;overflow:hidden">
      ${rows}
    </table>`
  }

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f3f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:620px;margin:auto;background:#ffffff;border:1px solid #dbe4d7;border-radius:14px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.06)">
    <div style="padding:20px 24px;background:#173d35;color:#ffffff">
      <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#d5b36a">⚙️ Resort Configuration Alert</div>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:600">${safe(category)}: ${safe(action)}</h1>
    </div>
    <div style="padding:24px;color:#1f2937">
      <div style="background:#f4f7f2;border-left:4px solid #315d4c;padding:12px 16px;border-radius:4px;margin-bottom:18px">
        <p style="margin:0;font-size:13px;color:#173d35">
          <strong>Modified by:</strong> ${safe(changedBy)} (${safe((role || 'admin').replace('_', ' '))})<br/>
          <strong>Timestamp:</strong> ${safe(timestamp)} (IST)
        </p>
      </div>
      <h3 style="margin:0 0 8px;font-size:15px;color:#173d35">Change Summary / Details:</h3>
      ${detailsHtml}
      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b">
        This is an automated administrative security notification dispatched by ${RESORT_NAME} Operations Desk.
      </div>
    </div>
  </div>
</body>
</html>`

  try {
    const transporter = getPooledGmailTransporter(user, appPassword)
    await transporter.sendMail({
      from: `${RESORT_NAME} Security <${process.env.GMAIL_FROM?.trim() || user}>`,
      to: recipients.join(', '),
      subject: `[Admin Alert] ${category}: ${action}`,
      html,
    })
    console.log(`[ALERT:DISPATCHED] Config alert sent to [${recipients.join(', ')}] for "${category} - ${action}"`)
    return { sent: true, count: recipients.length }
  } catch (error) {
    console.error(`[ALERT:FAILED] Failed to send config alert:`, error)
    return { sent: false, error: error.message }
  }
}

/**
 * Sends an official cancellation email to the guest when an admin cancels a booking.
 * Explicitly fulfills policy: Does not display specific deposited amounts, mentions manual refund within 2-3 days upon verification.
 * 
 * @param {object} params
 * @param {object} params.booking - The booking record
 * @param {string} [params.cancelledBy] - Admin/Staff email who performed cancellation
 * @param {string} [params.reason] - Optional cancellation reason
 */
export async function sendBookingCancellationEmail({ booking, cancelledBy = 'Resort Administration', reason = '' }) {
  if (!booking?.email) {
    console.warn(`[EMAIL:CANCEL_SKIPPED] Booking ${booking?.id} has no email address.`)
    return { sent: false, reason: 'no-guest-email' }
  }

  const { user, appPassword, owners } = getMailConfig()
  if (!user || !appPassword) {
    console.warn(`[EMAIL:CANCEL_SKIPPED] Gmail credentials not configured for booking ${booking?.id}`)
    return { sent: false, reason: 'gmail-not-configured' }
  }

  const isShortStay = booking.stay_type === 'short_stay' || Boolean(booking.is_short_stay)
  const isDayTour = ['One Day Tour', 'Water Park', 'Mini Water Park', 'One Day Tour + Mini Water Park', 'One Day Tour + Mini Adventure Park'].includes(booking.service)
  const isEvent = ['Engagement Ceremony', 'Birthday Party', 'Get Together', 'Wedding Ceremony'].includes(booking.service)

  const dateLabel = isEvent ? 'Event Date' : (isShortStay ? 'Stay Date (Day Use)' : (isDayTour ? 'Visit Date' : 'Check-in Date'))
  const dateValue = date(booking.check_in)

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Booking Cancelled - ${RESORT_NAME}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f3f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937">
  <div style="max-width:600px;margin:auto;background:#ffffff;border:1px solid #dbe4d7;border-radius:16px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,0.06)">
    
    <!-- Brand Header -->
    <div style="padding:28px 24px;background:#173d35;color:#ffffff;text-align:center">
      <div style="font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#d5b36a">${RESORT_NAME}</div>
      <h1 style="margin:8px 0 0;font-size:22px;font-weight:700;color:#ffffff">Reservation Cancellation Notice</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#dbe4d7">Booking ID: <strong style="color:#d5b36a">${safe(booking.id)}</strong></p>
    </div>

    <!-- Main Content Body -->
    <div style="padding:28px 24px">
      <p style="margin:0 0 16px;font-size:15px;color:#173d35;line-height:1.6">
        Dear <strong>${safe(booking.name || 'Guest')}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;color:#334155;line-height:1.6">
        Please be informed that your booking with <strong>${RESORT_NAME}</strong> has been cancelled by resort administration.
      </p>

      ${reason ? `<div style="margin:16px 0;padding:12px 16px;background:#f8fafc;border-left:4px solid #94a3b8;border-radius:4px;font-size:13px;color:#475569">
        <strong>Reason for cancellation:</strong> ${safe(reason)}
      </div>` : ''}

      <!-- Refund Policy Notice (Mandatory Wording) -->
      <div style="margin:22px 0;padding:18px 20px;background:#fefbf2;border:1px solid #e9d7a5;border-radius:12px">
        <div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#925f0a;text-transform:uppercase;letter-spacing:0.8px">
          ℹ️ Payment &amp; Refund Notice
        </div>
        <p style="margin:8px 0 0;font-size:13px;color:#5a4918;line-height:1.6">
          If you have already deposited or paid any advance or full payment for this booking, please be assured that the amount will be refunded after verification. 
        </p>
        <p style="margin:8px 0 0;font-size:13px;color:#5a4918;line-height:1.6">
          Refunds are generated manually by our accounts team and will be processed back to your original source of payment within <strong>2 to 3 business days</strong>.
        </p>
      </div>

      <!-- Cancelled Booking Summary -->
      <h3 style="margin:24px 0 10px;font-size:14px;text-transform:uppercase;letter-spacing:1px;color:#173d35;font-weight:700">Cancelled Booking Summary</h3>
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;background:#fafcf9;border:1px solid #e3ebe0;border-radius:8px;overflow:hidden">
        <tbody>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;color:#5b6a63;font-size:13px;width:40%">Booking ID</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;font-weight:600;color:#173d35;font-size:13px">${safe(booking.id)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;color:#5b6a63;font-size:13px">Guest Name</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;font-weight:600;color:#173d35;font-size:13px">${safe(booking.name)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;color:#5b6a63;font-size:13px">Service / Villa</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;font-weight:600;color:#173d35;font-size:13px">${safe(booking.service)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;color:#5b6a63;font-size:13px">${safe(dateLabel)}</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;font-weight:600;color:#173d35;font-size:13px">${safe(dateValue)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;color:#5b6a63;font-size:13px">Guest Count</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e3ebe0;font-weight:600;color:#173d35;font-size:13px">${safe(booking.guests || 2)} Guests</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;color:#5b6a63;font-size:13px">Current Status</td>
            <td style="padding:10px 14px;font-weight:700;color:#dc2626;font-size:13px">Cancelled</td>
          </tr>
        </tbody>
      </table>

      <!-- Need Help / Support -->
      <div style="margin-top:24px;padding:16px 18px;background:#f3f5ef;border-radius:10px;font-size:13px;color:#475569;line-height:1.6">
        <p style="margin:0 0 6px;font-weight:700;color:#173d35">Questions regarding your cancellation or refund?</p>
        <p style="margin:0">
          Please contact our resort team directly at <strong>+91 7083682768</strong> / <strong>+91 ${DEFAULT_CONTACT_PHONE}</strong> or reply directly to this email with your Booking ID (<strong>${safe(booking.id)}</strong>).
        </p>
      </div>

      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center">
        ${RESORT_NAME} · Countryside Luxury &amp; Nature Stays · <a href="${DEFAULT_MAP_URL}" style="color:#315d4c;text-decoration:none">View Location on Google Maps</a>
      </div>
    </div>
  </div>
</body>
</html>`

  const recipients = [booking.email]
  if (owners && owners.length) {
    owners.forEach(o => { if (!recipients.includes(o)) recipients.push(o) })
  }

  try {
    const transporter = getPooledGmailTransporter(user, appPassword)
    await transporter.sendMail({
      from: `${RESORT_NAME} Operations <${process.env.GMAIL_FROM?.trim() || user}>`,
      to: booking.email,
      bcc: owners && owners.length ? owners.join(', ') : undefined,
      subject: `Reservation Cancellation Notice - Booking ${booking.id} (${RESORT_NAME})`,
      html,
    })
    console.log(`[EMAIL:CANCEL_SENT] Cancellation email successfully dispatched to ${booking.email} for booking ${booking.id}`)
    return { sent: true, recipient: booking.email }
  } catch (err) {
    console.error(`[EMAIL:CANCEL_FAILED] Failed sending cancellation email for ${booking.id}:`, err?.message || err)
    return { sent: false, error: err.message }
  }
}


