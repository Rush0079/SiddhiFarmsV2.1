/**
 * @file booking.model.js
 * @description Domain models, statuses, and validation schemas for Bookings.
 */

export const BookingStatus = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
}

export const StayType = {
  FULL_DAY: 'full_day',
  SHORT_STAY: 'short_stay',
  DAY_OUTING: 'day_outing',
}

export const BookingDefaults = {
  CHECKIN_TIME: '14:00',
  CHECKOUT_TIME: '11:00',
  DEFAULT_GUESTS: 2,
  MAX_GUESTS: 15,
}

/**
 * Validates basic booking requirements
 * @param {Object} bookingData
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateBookingRequest(bookingData = {}) {
  const { customerName, phone, checkIn, checkOut, guests } = bookingData

  if (!customerName || !customerName.trim()) {
    return { valid: false, error: 'Customer name is required' }
  }
  if (!phone || !/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
    return { valid: false, error: 'A valid 10-digit phone number is required' }
  }
  if (!checkIn) {
    return { valid: false, error: 'Check-in date is required' }
  }
  if (!checkOut) {
    return { valid: false, error: 'Check-out date is required' }
  }
  if (new Date(checkOut) < new Date(checkIn)) {
    return { valid: false, error: 'Check-out date cannot precede check-in date' }
  }
  if (!guests || Number(guests) < 1) {
    return { valid: false, error: 'At least 1 guest must be specified' }
  }

  return { valid: true }
}

/**
 * Computes stay nights duration
 * @param {string|Date} checkIn
 * @param {string|Date} checkOut
 * @returns {number}
 */
export function calculateStayNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 1
  const start = new Date(checkIn).getTime()
  const end = new Date(checkOut).getTime()
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24))
  return Math.max(1, diffDays)
}

function formatWhatsAppFeedbackNote(whatsapp) {
  if (!whatsapp || whatsapp.reason === 'skipped-unpaid-or-disabled') return ''
  if (whatsapp.sent) {
    const modeLabel = whatsapp.mode ? ` (${whatsapp.mode})` : ''
    return ` Customer WhatsApp confirmation sent via ${whatsapp.provider || 'WhatsApp API'}${modeLabel}.`
  }
  if (whatsapp.reason === 'unconfigured-cloud-gateway') {
    return ' WhatsApp Cloud API not configured yet (use manual Share button if needed).'
  }
  if (
    whatsapp.reason === 'meta-api-error' ||
    whatsapp.reason === 'provider-error' ||
    whatsapp.reason === 'network-error' ||
    whatsapp.reason === 'dispatch-exception'
  ) {
    return ` Customer WhatsApp failed (${whatsapp.errorMessage || whatsapp.reason}).`
  }
  return ''
}

/**
 * Summarizes owner/guest email and WhatsApp delivery result from booking mutation API responses.
 * @param {Object|null|undefined} email
 * @param {string} [actionLabel]
 * @returns {{ deliveredToOwners: boolean, level: 'success'|'info'|'warning', message: string }}
 */
export function summarizeBookingEmailStatus(email, actionLabel = 'Booking updated') {
  if (!email) {
    return {
      deliveredToOwners: false,
      level: 'warning',
      message: `${actionLabel}, but no email delivery confirmation was returned.`,
    }
  }

  if (email.reason === 'already-paid') {
    return {
      deliveredToOwners: false,
      level: 'info',
      message: `${actionLabel} (this booking was already marked paid).`,
    }
  }

  const whatsappNote = formatWhatsAppFeedbackNote(email.whatsapp)
  const ownerCount = Number(email.owners || 0)
  if (email.sent && ownerCount > 0) {
    const excludedNote =
      Number(email.skippedOwnerMatches || 0) > 0
        ? ` (${email.skippedOwnerMatches} matching customer mailbox skipped from Excel report for privacy.)`
        : ''
    return {
      deliveredToOwners: true,
      level: 'success',
      message: `${actionLabel}. Owner Excel report sent to ${ownerCount} configured owner email address(es).${excludedNote}${whatsappNote}`,
    }
  }

  if (email.sent && ownerCount === 0 && Number(email.skippedOwnerMatches || 0) > 0) {
    return {
      deliveredToOwners: false,
      level: 'info',
      message: `${actionLabel}. Customer invoice sent without Excel. Owner Excel report was withheld because customer email matches configured OWNER_EMAILS.${whatsappNote}`,
    }
  }

  const reasonMap = {
    'gmail-not-configured': 'GMAIL_USER or GMAIL_APP_PASSWORD is not configured',
    'no-owner-recipients': 'OWNER_EMAILS is not configured',
    'no-recipients': 'no recipient emails configured',
    'delivery-failed': 'SMTP email delivery failed',
  }
  const reason = email.ownerWarning || reasonMap[email.reason] || email.reason || 'owner email was not sent'

  return {
    deliveredToOwners: false,
    level: 'warning',
    message: `${actionLabel}, but owner Excel email was not sent (${reason}).${whatsappNote}`,
  }
}

const IST_TIME_ZONE = 'Asia/Kolkata'

const IST_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

/**
 * Converts a timestamp into a Date whose UTC fields mirror Asia/Kolkata (IST) wall-clock time.
 * ExcelJS derives spreadsheet serial timestamps from `date.getTime()`, so using this helper
 * guarantees the Excel cell displays IST regardless of server runtime timezone.
 *
 * @param {string|number|Date|null|undefined} value
 * @returns {Date|null}
 */
export function toIstExcelDate(value) {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null

  const parts = Object.fromEntries(
    IST_PARTS_FORMATTER.formatToParts(parsed)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)])
  )

  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second))
}

/**
 * Formats a Date as YYYY-MM-DD in Asia/Kolkata (IST).
 * @param {string|number|Date} [value]
 * @returns {string}
 */
export function formatIstIsoDate(value = new Date()) {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)
}

const WATER_PARK_SERVICES = new Set([
  'Water Park',
  'Mini Water Park',
  'One Day Tour + Mini Water Park',
])

/**
 * Classifies a booking as 'Water Park' or 'Resort' for owner Excel reports.
 * @param {Object|null|undefined} booking
 * @returns {'Water Park'|'Resort'}
 */
export function getBookingCategory(booking) {
  const service = String(booking?.service || '').trim()
  if (WATER_PARK_SERVICES.has(service) || /water\s*park/i.test(service)) {
    return 'Water Park'
  }
  if (String(booking?.stay_type || '').trim().toLowerCase() === 'water_park') {
    return 'Water Park'
  }
  return 'Resort'
}
