import { BOOKING_TERMS, normaliseBookingTerms } from './booking-terms.js'
import { getPublicAppUrl } from './app-url.js'
import { isWaterParkPassEligible } from '../features/waterpark-pass/models/waterpark-pass.model.js'

export { getPublicAppUrl }

const RESORT_NAME = 'Siddhi Farms Resort and Water Park'
const DEFAULT_PHONE = '9552265572'
const DEFAULT_MAP = 'https://maps.app.goo.gl/iBiKXi45sJ99vrV69'
const DEFAULT_META_API_VERSION = 'v21.0'
const DEFAULT_META_TEMPLATE_LANGUAGE = 'en'

const EVENT_SERVICES = new Set([
  'Engagement Ceremony',
  'Birthday Party',
  'Get Together',
  'Wedding Ceremony',
])

const DAY_TOUR_SERVICES = new Set([
  'One Day Tour',
  'Water Park',
  'Mini Water Park',
  'One Day Tour + Mini Water Park',
  'One Day Tour + Mini Adventure Park',
])

function displayTime(value, fallback) {
  const [hours, minutes] = String(value || fallback).split(':').map(Number)
  const safeHours = Number.isFinite(hours) ? hours : 11
  const safeMinutes = Number.isFinite(minutes) ? minutes : 0
  return `${safeHours % 12 || 12}:${String(safeMinutes).padStart(2, '0')} ${safeHours >= 12 ? 'PM' : 'AM'}`
}

/**
 * Resolves the resort WhatsApp / helpline contact number from env or default.
 */
export function getWhatsAppContactPhone() {
  return (
    process.env.WHATSAPP_BUSINESS_PHONE?.trim() ||
    process.env.OWNER_CONTACT_PHONE?.trim() ||
    DEFAULT_PHONE
  )
}

/**
 * Resolves the HTTPS Google Maps directions link for Siddhi Farms Resort and Water Park.
 */
export function getResortMapUrl() {
  const configured = process.env.RESORT_MAP_URL?.trim()
  return configured?.startsWith('https://') ? configured : DEFAULT_MAP
}

/**
 * Normalizes a phone number into E.164 digit-only form (without leading '+').
 * Returns `null` when the number does not contain a valid 10-to-15-digit phone number.
 */
export function normalizeWhatsAppPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits || digits.length < 10 || digits.length > 15) return null
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits
}

/**
 * Sanitizes a single Meta WhatsApp Cloud API template parameter.
 * Meta rejects `\n`, `\r`, `\t`, and 4+ consecutive spaces with error #132018/#100.
 */
export function sanitizeMetaTemplateParam(value, maxLen = 900) {
  const cleaned = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' · ')
    .replace(/ {2,}/g, ' ')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .trim()

  if (!cleaned) return '-'
  if (cleaned.length <= maxLen) return cleaned
  return `${cleaned.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

function getBookingScheduleDetails(booking) {
  const checkInTime = displayTime(booking.check_in_time, '11:00')
  const checkOutTime = displayTime(booking.check_out_time, '10:00')
  const guestsCount = Number(booking.guests || 1)
  const nightsCount = Number(booking.nights || 1)

  const isEvent = EVENT_SERVICES.has(booking.service)
  const isDayTour = DAY_TOUR_SERVICES.has(booking.service)
  const isShortStay =
    booking.stay_type === 'short_stay' ||
    (booking.notes || '').includes('Short Stay') ||
    (booking.check_in === booking.check_out && !isEvent && !isDayTour)

  if (isEvent) {
    return {
      typeHeader: '🎉 *SINGLE-DAY EVENT CELEBRATION*',
      lines: [
        `• *Event Date:* ${booking.check_in}`,
        `• *Event Timings:* *${checkInTime} to ${checkOutTime}* (Single-Day Event)`,
        `• *Guests:* ${guestsCount} Guest(s)`,
      ],
      compactSummary: `${booking.check_in} (${checkInTime} - ${checkOutTime}) · ${guestsCount} Guest(s)`,
    }
  }

  if (isShortStay) {
    return {
      typeHeader: '🕒 *DAY USE / SHORT STAY*',
      lines: [
        `• *Visit Date:* ${booking.check_in}`,
        `• *Short Stay Slot:* *${checkInTime} to ${checkOutTime}* (Day Use)`,
        `• *Guests:* ${guestsCount} Guest(s)`,
      ],
      compactSummary: `${booking.check_in} (${checkInTime} - ${checkOutTime}, Day Use) · ${guestsCount} Guest(s)`,
    }
  }

  if (isDayTour) {
    return {
      typeHeader: '🏊 *DAY TOUR & WATER PARK*',
      lines: [
        `• *Visit Date:* ${booking.check_in}`,
        `• *Park Timings:* *${checkInTime} to ${checkOutTime}*`,
        `• *Guests:* ${guestsCount} Guest(s)`,
      ],
      compactSummary: `${booking.check_in} (${checkInTime} - ${checkOutTime}) · ${guestsCount} Guest(s)`,
    }
  }

  return {
    typeHeader: '🏡 *OVERNIGHT RESORT STAY*',
    lines: [
      `• *Check-in:* ${booking.check_in} at *${checkInTime}*`,
      `• *Check-out:* ${booking.check_out} at *${checkOutTime}*`,
      `• *Duration:* ${nightsCount} Night(s) · ${guestsCount} Guest(s)`,
    ],
    compactSummary: `Check-in ${booking.check_in} (${checkInTime}) to Check-out ${booking.check_out} (${checkOutTime}) · ${nightsCount} Night(s), ${guestsCount} Guest(s)`,
  }
}

function getBookingFinancialSummary(booking, baseAppUrl) {
  const invoicePdfUrl = `${baseAppUrl}/invoice/${encodeURIComponent(booking.id)}`
  const payUrl = `${baseAppUrl}/pay/${encodeURIComponent(booking.id)}`

  const isPaid = Boolean(booking.paid)
  const paidAmount = Number(booking.paid_amount || (isPaid ? booking.amount : 0))
  const pendingAmount = Number(booking.pending_amount || 0)
  const totalAmount = Number(
    booking.total_amount ||
      Number(booking.amount || 0) + pendingAmount ||
      paidAmount + pendingAmount
  )
  const discount = Number(booking.discount || 0)

  const parts = [`Total ₹${totalAmount.toLocaleString('en-IN')}`]
  if (discount > 0) {
    parts.push(`Discount -₹${discount.toLocaleString('en-IN')}`)
  }
  parts.push(`Paid ₹${paidAmount.toLocaleString('en-IN')}${isPaid ? ' ✓' : ''}`)
  if (pendingAmount > 0) {
    parts.push(`Balance Due at Check-in ₹${pendingAmount.toLocaleString('en-IN')}`)
  } else if (isPaid) {
    parts.push('Paid in Full')
  }

  return {
    isPaid,
    totalAmount,
    paidAmount,
    pendingAmount,
    discount,
    invoicePdfUrl,
    payUrl,
    compactSummary: parts.join(' · '),
  }
}

function buildCompactTermsSummary(booking, invoicePdfUrl, maxLen = 520) {
  const { version, terms } = normaliseBookingTerms({
    version: booking.terms_version,
    terms: booking.terms_content,
  })
  const footer = `Full T&C (v${version}): ${invoicePdfUrl}`
  const clauseBudget = Math.max(80, maxLen - footer.length - 3)
  const selectedClauses = []

  for (let i = 0; i < terms.length; i += 1) {
    const clause = `${i + 1}) ${sanitizeMetaTemplateParam(terms[i], 180)}`
    const nextJoined = [...selectedClauses, clause].join('; ')
    if (nextJoined.length > clauseBudget) break
    selectedClauses.push(clause)
  }

  const head = selectedClauses.length
    ? selectedClauses.join('; ')
    : '1) Valid Govt Photo ID required for every guest at check-in; standard check-in 11:00 AM / check-out 10:00 AM'

  return sanitizeMetaTemplateParam(`${head} · ${footer}`, maxLen)
}

import { DEFAULT_INSTAGRAM_HANDLE, DEFAULT_INSTAGRAM_PROFILE_URL } from '../features/instagram/models/instagram.model.js'

/**
 * Builds a structured, emoji-rich WhatsApp message containing full invoice, location & terms
 */
export function buildWhatsAppMessage(booking, appUrl = '', options = {}) {
  if (!booking) return ''
  const baseAppUrl = getPublicAppUrl(appUrl)
  const contactPhone = getWhatsAppContactPhone()
  const mapUrl = getResortMapUrl()
  const schedule = getBookingScheduleDetails(booking)
  const finance = getBookingFinancialSummary(booking, baseAppUrl)
  const instaHandle = options?.instagram?.handle || DEFAULT_INSTAGRAM_HANDLE
  const instaUrl = options?.instagram?.profileUrl || DEFAULT_INSTAGRAM_PROFILE_URL

  const terms = normaliseBookingTerms({
    version: booking.terms_version,
    terms: booking.terms_content,
  })
  const rawTerms = terms.terms?.length ? terms.terms : BOOKING_TERMS

  const passSectionLines =
    isWaterParkPassEligible(booking)
      ? [
          ``,
          `🎫 *WATER PARK ENTRY & LUNCH QR PASS*`,
          `• *Group Admitted:* *${Math.max(1, Number(booking.guests || 1))} Guest(s)* (Show at Water Park Gate & Canteen Lunch Counter)`,
          `👉 ${booking.pass_url || finance.invoicePdfUrl}`,
        ]
      : []

  const lines = [
    `🌴 *${RESORT_NAME.toUpperCase()}* 🌴`,
    `*OFFICIAL BOOKING CONFIRMATION & INVOICE*`,
    `─────────────────────────────`,
    `Dear *${booking.name}*, thank you for choosing ${RESORT_NAME}! Your reservation details are below:`,
    ``,
    `📋 *RESERVATION DETAILS* (${schedule.typeHeader})`,
    `• *Booking ID:* ${booking.id}`,
    `• *Service / Room:* ${booking.service}`,
    ...schedule.lines,
    ...(booking.aadhaar_number ? [`• *Govt ID (Aadhaar):* ${booking.aadhaar_number}`] : []),
    ...passSectionLines,
    ``,
    `💳 *FINANCIAL BREAKDOWN & INVOICE*`,
    `• *Total Stay Value:* ₹${finance.totalAmount.toLocaleString('en-IN')}`,
    ...(finance.discount > 0
      ? [`• *Discount (${booking.applied_coupon || 'Coupon'}):* -₹${finance.discount.toLocaleString('en-IN')}`]
      : []),
    `• *Amount Paid:* ₹${finance.paidAmount.toLocaleString('en-IN')} ${finance.isPaid ? '✓ (Verified)' : ''}`,
    ...(finance.pendingAmount > 0
      ? [
          `• *Pending Balance Due at Check-in:* *₹${finance.pendingAmount.toLocaleString('en-IN')}*`,
          `• *Pay Balance Online:* ${finance.payUrl}`,
        ]
      : [`• *Payment Status:* *PAID IN FULL ✓*`]),
    ``,
    `📄 *OFFICIAL PDF INVOICE & RECEIPT*`,
    `Click below to view, download, or print your official PDF invoice:`,
    `👉 ${finance.invoicePdfUrl}`,
    ``,
    `📍 *RESORT ADDRESS & NAVIGATION*`,
    `• *Google Maps:* ${mapUrl}`,
    `• *Helpline / WhatsApp:* +91 ${contactPhone}`,
    ``,
    `📸 *FOLLOW & TAG US ON INSTAGRAM*`,
    `• *@${instaHandle}:* ${instaUrl}`,
    `Share your visit & tag *@${instaHandle}* for a Story feature!`,
    ``,
    `📜 *TERMS & CONDITIONS & HOUSE RULES*`,
    ...rawTerms.map((t, idx) => `${idx + 1}. ${t}`),
    ``,
    `─────────────────────────────`,
    `We look forward to welcoming you for a memorable stay at ${RESORT_NAME}! 🌿`,
  ]

  return lines.join('\n')
}

/**
 * Generates direct WhatsApp share URL (`api.whatsapp.com/send`)
 */
export function getWhatsAppShareUrl(booking, appUrl = '') {
  const phone =
    normalizeWhatsAppPhone(booking?.phone) ||
    normalizeWhatsAppPhone(getWhatsAppContactPhone()) ||
    `91${DEFAULT_PHONE}`
  const message = buildWhatsAppMessage(booking, appUrl)
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`
}

/**
 * Builds the Meta WhatsApp Business Cloud API Utility Template payload (`type: "template"`).
 * Sends 7 sanitized body parameters covering booking invoice, links, location, and terms.
 *
 * Expected Meta Utility Template variables ({{1}} .. {{7}}):
 *   {{1}} Guest name
 *   {{2}} Booking ID & service
 *   {{3}} Stay / event / water park schedule & guests
 *   {{4}} Billing & payment summary
 *   {{5}} Direct PDF invoice link (and pending balance pay link if applicable)
 *   {{6}} Google Maps location link & helpline number
 *   {{7}} Terms & Conditions summary + full terms invoice link
 */
export function buildMetaTemplatePayload(booking, options = {}) {
  const baseAppUrl = getPublicAppUrl(options.appUrl)
  const phone = options.toPhone || normalizeWhatsAppPhone(booking?.phone)
  const templateName = options.templateName || process.env.WHATSAPP_TEMPLATE_NAME?.trim()
  const languageCode =
    options.languageCode || process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || DEFAULT_META_TEMPLATE_LANGUAGE
  const includeButton =
    typeof options.includeInvoiceButton === 'boolean'
      ? options.includeInvoiceButton
      : process.env.WHATSAPP_TEMPLATE_INCLUDE_BUTTON_PARAM === 'true'

  const contactPhone = getWhatsAppContactPhone()
  const mapUrl = getResortMapUrl()
  const schedule = getBookingScheduleDetails(booking)
  const finance = getBookingFinancialSummary(booking, baseAppUrl)

  const linkParts = []
  if (isWaterParkPassEligible(booking) && booking.pass_url) {
    linkParts.push(`QR Pass (${Math.max(1, Number(booking.guests || 1))} Guests): ${booking.pass_url}`)
  }
  linkParts.push(finance.pendingAmount > 0 ? `Invoice: ${finance.invoicePdfUrl}` : finance.invoicePdfUrl)
  if (finance.pendingAmount > 0) {
    linkParts.push(`Pay Balance: ${finance.payUrl}`)
  }
  const linksSummary = linkParts.join(' · ')

  const components = [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: sanitizeMetaTemplateParam(booking.name || 'Guest', 120) },
        {
          type: 'text',
          text: sanitizeMetaTemplateParam(`${booking.id} (${booking.service || 'Booking'})`, 160),
        },
        { type: 'text', text: sanitizeMetaTemplateParam(schedule.compactSummary, 220) },
        { type: 'text', text: sanitizeMetaTemplateParam(finance.compactSummary, 250) },
        { type: 'text', text: sanitizeMetaTemplateParam(linksSummary, 360) },
        {
          type: 'text',
          text: sanitizeMetaTemplateParam(`Maps: ${mapUrl} · Helpline: +91 ${contactPhone}`, 260),
        },
        { type: 'text', text: buildCompactTermsSummary(booking, finance.invoicePdfUrl, 520) },
      ],
    },
  ]

  if (includeButton) {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: sanitizeMetaTemplateParam(booking.id, 64) }],
    })
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      components,
    },
  }
}

/**
 * Automatically sends WhatsApp message via configured Cloud API / gateway.
 * For Meta Cloud API, uses approved Utility Template when `WHATSAPP_TEMPLATE_NAME` is configured,
 * and falls back to 24h session text messages when no template name is configured.
 */
export async function sendAutomatedWhatsAppMessage(booking, appUrl = '', options = {}) {
  if (!booking || !booking.phone) return { sent: false, reason: 'missing-booking-or-phone' }

  const phone = normalizeWhatsAppPhone(booking.phone)
  if (!phone) return { sent: false, reason: 'invalid-phone' }

  const baseAppUrl = getPublicAppUrl(appUrl)
  const invoicePdfUrl = `${baseAppUrl}/invoice/${encodeURIComponent(booking.id)}`
  const message = buildWhatsAppMessage(booking, baseAppUrl, options)
  let lastFailure = null

  // 1. Meta WhatsApp Business Cloud API
  const metaToken = process.env.WHATSAPP_API_TOKEN?.trim()
  const metaPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  if (metaToken && metaPhoneNumberId) {
    const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim()
    const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || DEFAULT_META_API_VERSION
    const mode = templateName ? 'template' : 'text'
    const payload = templateName
      ? buildMetaTemplatePayload(booking, { toPhone: phone, appUrl: baseAppUrl, templateName })
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phone,
          type: 'text',
          text: { preview_url: true, body: message },
        }

    try {
      const endpoint = `https://graph.facebook.com/${apiVersion}/${metaPhoneNumberId}/messages`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${metaToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      const result = await res.json().catch(() => ({}))
      if (res.ok) {
        const messageId = result?.messages?.[0]?.id || null
        console.log(
          `[WhatsApp Auto-Dispatch] Sent via Meta Cloud API (${mode}${templateName ? `:${templateName}` : ''}) to ${phone} for booking ${booking.id}${messageId ? ` [${messageId}]` : ''}`
        )
        return {
          sent: true,
          provider: 'meta-cloud-api',
          mode,
          ...(templateName ? { template: templateName } : {}),
          messageId,
          phone,
          invoiceUrl: invoicePdfUrl,
          data: result,
        }
      }

      const metaError = result?.error || {}
      console.warn(
        `[WhatsApp Auto-Dispatch] Meta Cloud API error (${res.status}, code=${metaError.code || 'unknown'}):`,
        metaError.message || result
      )
      if (!templateName && (metaError.code === 131047 || metaError.code === 131026)) {
        console.warn(
          '[WhatsApp Auto-Dispatch] Meta 24h customer window closed — configure WHATSAPP_TEMPLATE_NAME for business-initiated Utility templates.'
        )
      }
      lastFailure = {
        sent: false,
        provider: 'meta-cloud-api',
        mode,
        reason: 'meta-api-error',
        status: res.status,
        errorCode: metaError.code || null,
        errorMessage: metaError.message || `Meta Cloud API HTTP ${res.status}`,
        phone,
        invoiceUrl: invoicePdfUrl,
      }
    } catch (err) {
      console.error(`[WhatsApp Auto-Dispatch] Meta Cloud API request failed:`, err.message)
      lastFailure = {
        sent: false,
        provider: 'meta-cloud-api',
        mode,
        reason: 'network-error',
        errorMessage: err.message,
        phone,
        invoiceUrl: invoicePdfUrl,
      }
    }
  }

  // 2. Twilio WhatsApp API
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_NUMBER) {
    try {
      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`
      const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')
      const body = new URLSearchParams({
        From: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
        To: `whatsapp:+${phone}`,
        Body: message,
      })
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      })
      const result = await res.json().catch(() => ({}))
      if (res.ok) {
        console.log(`[WhatsApp Auto-Dispatch] Message sent via Twilio to ${phone} for booking ${booking.id}`)
        return { sent: true, provider: 'twilio', phone, invoiceUrl: invoicePdfUrl, data: result }
      }
      lastFailure = {
        sent: false,
        provider: 'twilio',
        reason: 'provider-error',
        status: res.status,
        errorMessage: result?.message || `Twilio HTTP ${res.status}`,
      }
    } catch (err) {
      console.error(`[WhatsApp Auto-Dispatch] Twilio request failed:`, err.message)
      lastFailure = { sent: false, provider: 'twilio', reason: 'network-error', errorMessage: err.message }
    }
  }

  // 3. UltraMsg API
  if (process.env.ULTRAMSG_INSTANCE_ID && process.env.ULTRAMSG_TOKEN) {
    try {
      const endpoint = `https://api.ultramsg.com/${process.env.ULTRAMSG_INSTANCE_ID}/messages/chat`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: process.env.ULTRAMSG_TOKEN,
          to: `+${phone}`,
          body: message,
        }),
      })
      const result = await res.json().catch(() => ({}))
      if (res.ok && !result?.error) {
        console.log(`[WhatsApp Auto-Dispatch] Message sent via UltraMsg to ${phone} for booking ${booking.id}`)
        return { sent: true, provider: 'ultramsg', phone, invoiceUrl: invoicePdfUrl, data: result }
      }
      lastFailure = {
        sent: false,
        provider: 'ultramsg',
        reason: 'provider-error',
        status: res.status,
        errorMessage: result?.error || `UltraMsg HTTP ${res.status}`,
      }
    } catch (err) {
      console.error(`[WhatsApp Auto-Dispatch] UltraMsg request failed:`, err.message)
      lastFailure = { sent: false, provider: 'ultramsg', reason: 'network-error', errorMessage: err.message }
    }
  }

  // 4. Custom WhatsApp Webhook / Wati / Interakt
  if (process.env.WHATSAPP_WEBHOOK_URL) {
    try {
      const res = await fetch(process.env.WHATSAPP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: `+${phone}`,
          message,
          bookingId: booking.id,
          guestName: booking.name,
          invoiceUrl: invoicePdfUrl,
          amount: booking.amount,
          status: booking.status,
        }),
      })
      if (res.ok) {
        console.log(`[WhatsApp Auto-Dispatch] Message sent via Custom Webhook to ${phone} for booking ${booking.id}`)
        return { sent: true, provider: 'webhook', phone, invoiceUrl: invoicePdfUrl }
      }
      lastFailure = { sent: false, provider: 'webhook', reason: 'provider-error', status: res.status }
    } catch (err) {
      console.error(`[WhatsApp Auto-Dispatch] Webhook request failed:`, err.message)
      lastFailure = { sent: false, provider: 'webhook', reason: 'network-error', errorMessage: err.message }
    }
  }

  if (lastFailure) {
    return lastFailure
  }

  console.log(`[WhatsApp Auto-Dispatch] Confirmation payload ready for ${phone} (${booking.id}). Direct PDF Link: ${invoicePdfUrl}`)
  return { sent: false, reason: 'unconfigured-cloud-gateway', phone, invoiceUrl: invoicePdfUrl }
}
