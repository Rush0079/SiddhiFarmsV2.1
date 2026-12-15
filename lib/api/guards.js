/**
 * ============================================================================
 * API SECURITY GUARDS & SHARED DOMAIN UTILITIES
 * ============================================================================
 *
 * @fileoverview  Provides reusable API gateway middleware functions:
 *                1. Role-Based Access Control (RBAC) authorization guard (`requireRole`)
 *                2. Fallback pricing normalizer & matrix constants (`cleanPricing`)
 *                3. Calendar date overlap detector (`overlaps`)
 *                4. Multi-channel confirmation dispatcher (Email, WhatsApp)
 *                5. Advance deposit note parser (`enrichBookingWithAdvanceNotes`)
 *                6. Database settings helpers (Images, Payments, Terms, Advance Codes)
 *
 * @module        lib/api/guards
 * @author        Rushikesh Nigade (Siddhi Farms Engineering)
 * @version       2.1.0
 */

import { supabaseAdmin } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { normaliseBookingTerms } from '@/lib/booking-terms'
import { verify2FASessionToken } from '@/lib/auth-session'
import { normalizeInstagramShowcase } from '@/features/instagram/models/instagram.model'
import { normalizeGoogleReviewsConfig } from '@/features/home/components/google-reviews/google-reviews.model'

/**
 * Standard fallback pricing matrix (in INR)
 * @type {Record<string, number>}
 */
export const DEFAULT_PRICING = {
  masterBedroom: 4500,
  villa2BHK: 9000,
  villa4BHK: 15000,
  masterBedroomShortStay: 2500,
  villa2BHKShortStay: 5000,
  villa4BHKShortStay: 8000,
  oneDayTour: 700,
  miniWaterPark: 950,
  weddingEvent: 35000,
  engagementEvent: 18000,
  birthdayEvent: 12000,
  getTogetherEvent: 10000,
}

export const PRICING_KEYS = Object.keys(DEFAULT_PRICING)

export const SERVICE_RATE_KEYS = {
  'Master Bedroom': 'masterBedroom',
  '2 BHK Villa': 'villa2BHK',
  '4 BHK Villa': 'villa4BHK',
  'Wedding Ceremony': 'weddingEvent',
  'Engagement Ceremony': 'engagementEvent',
  'Birthday Party': 'birthdayEvent',
  'Get Together': 'getTogetherEvent',
  'One Day Tour': 'oneDayTour',
  'Water Park': 'miniWaterPark',
  'Mini Water Park': 'miniWaterPark',
  'One Day Tour + Mini Water Park': 'miniWaterPark',
  'One Day Tour + Mini Adventure Park': 'oneDayTour',
}

export const SERVICE_SHORT_STAY_RATE_KEYS = {
  'Master Bedroom': 'masterBedroomShortStay',
  '2 BHK Villa': 'villa2BHKShortStay',
  '4 BHK Villa': 'villa4BHKShortStay',
}

/**
 * Sanitizes and merges dynamic pricing data with system defaults.
 *
 * @param {Object} values - Raw pricing object from Supabase settings/pricing table.
 * @returns {Object} Normalized pricing object with validated numeric rates and custom labels.
 */
export function cleanPricing(values = {}) {
  const out = PRICING_KEYS.reduce((r, k) => {
    const rawVal = values[k]
    const num = Number(rawVal !== undefined && rawVal !== null ? rawVal : DEFAULT_PRICING[k])
    return {
      ...r,
      [k]: !isNaN(num) && num > 0 ? Math.round(num) : DEFAULT_PRICING[k],
    }
  }, {})
  const rawLabels = values._labels && typeof values._labels === 'object' ? values._labels : {}
  const labels = {}
  for (const [key, label] of Object.entries(rawLabels)) {
    if (PRICING_KEYS.includes(key) || !/^[a-zA-Z0-9_]{1,40}$/.test(key)) continue
    labels[key] = String(label).slice(0, 60)
    const extraNum = Number(values[key])
    out[key] = !isNaN(extraNum) && extraNum > 0 ? Math.round(extraNum) : 0
  }
  out._labels = labels
  return out
}

/**
 * Detects date overlap between two time intervals [aStart, aEnd] and [bStart, bEnd].
 *
 * @param {string|Date} aStart
 * @param {string|Date} aEnd
 * @param {string|Date} bStart
 * @param {string|Date} bEnd
 * @returns {boolean} True if intervals overlap.
 */
export function overlaps(aStart, aEnd, bStart, bEnd) {
  return new Date(aStart) < new Date(bEnd) && new Date(aEnd) > new Date(bStart)
}

function extractJwtSubHint(token) {
  try {
    const parts = String(token || '').split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return typeof payload?.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}

function extractTwoFACookieFromRequest(req) {
  if (req?.cookies && typeof req.cookies.get === 'function') {
    return req.cookies.get('siddhi_2fa_session')?.value || null
  }
  if (req?.headers?.get) {
    const rawCookie = req.headers.get('cookie') || ''
    const match = rawCookie.match(/(?:^|;\s*)siddhi_2fa_session=([^;]+)/)
    if (match) return decodeURIComponent(match[1])
  }
  return null
}

/**
 * Role-Based Access Control (RBAC) Guard Function.
 * Intercepts requests, validates JWT via Authorization header or SSR cookies, and asserts required role claim.
 * Runs JWT validation and Postgres profile lookup concurrently when a session user hint is available.
 *
 * @param {string[]} minRoles - Array of authorized roles (e.g. ['staff', 'manager', 'super_admin'])
 * @param {Request} [req] - Incoming Next.js request object
 * @returns {Promise<{user?: Object, profile?: Object, error?: string, status?: number}>}
 */
export async function requireRole(minRoles, req = null) {
  const admin = supabaseAdmin()
  const authHeader = req?.headers?.get ? req.headers.get('authorization') || '' : ''
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.replace(/^Bearer\s+/i, '').trim() : ''
  const requiresAdminRole = minRoles.some((r) => ['staff', 'manager', 'super_admin'].includes(r))
  const allowsCustomer = minRoles.includes('customer')

  let twoFACookie = extractTwoFACookieFromRequest(req)
  if (!twoFACookie && !bearerToken) {
    try {
      const { cookies } = await import('next/headers')
      const cookieStore = await cookies()
      twoFACookie = cookieStore.get('siddhi_2fa_session')?.value || null
    } catch {}
  }

  const sessionValid = twoFACookie ? await verify2FASessionToken(twoFACookie) : null

  // Fast-fail missing/expired 2FA cookie on strict administrative endpoints before remote Supabase Auth call
  if (requiresAdminRole && !allowsCustomer && !bearerToken && (!sessionValid || !sessionValid.userId)) {
    return { error: 'Unauthorized: Administrative session expired. Please sign in again.', status: 401 }
  }

  const userIdHint = bearerToken ? extractJwtSubHint(bearerToken) : sessionValid?.userId || null

  const resolveUserPromise = (async () => {
    if (bearerToken) {
      try {
        const { data, error } = await admin.auth.getUser(bearerToken)
        if (data?.user && !error) return data.user
      } catch (err) {
        console.warn('[API:AUTH:BEARER_WARN] Bearer token validation error:', err.message)
      }
    }
    try {
      const supabase = await createSupabaseServerClient()
      const { data } = await supabase.auth.getUser()
      return data?.user || null
    } catch (err) {
      console.warn('[API:AUTH:COOKIE_WARN] SSR cookie session fetch error:', err.message)
      return null
    }
  })()

  const profileHintPromise = userIdHint
    ? admin.from('profiles').select('role, full_name, email').eq('id', userIdHint).single()
    : Promise.resolve(null)

  const [user, hintedProfileRes] = await Promise.all([resolveUserPromise, profileHintPromise])

  if (!user) {
    console.warn('[API:AUTH:UNAUTHORIZED] Request denied: Missing or invalid JWT session')
    return { error: 'Unauthorized: Invalid or missing JWT session', status: 401 }
  }

  const profile =
    userIdHint && user.id === userIdHint && hintedProfileRes?.data
      ? hintedProfileRes.data
      : (
          await admin
            .from('profiles')
            .select('role, full_name, email')
            .eq('id', user.id)
            .single()
        ).data

  if (!profile || !minRoles.includes(profile.role)) {
    console.warn(
      `[API:AUTH:FORBIDDEN] User ${user.id} (${profile?.role || 'none'}) attempted access requiring [${minRoles.join(', ')}]`
    )
    return { error: 'Forbidden: Insufficient role permissions', status: 403 }
  }

  // Enforce 2FA Session Verification for all Administrative Operations unless Bearer JWT is explicitly used
  if (requiresAdminRole && !bearerToken) {
    const requiresOtpSession = profile.role !== 'staff'
    if (
      !sessionValid ||
      sessionValid.userId !== user.id ||
      (requiresOtpSession && sessionValid.otpVerified === false)
    ) {
      console.warn(`[API:AUTH:2FA_REQUIRED] Access blocked for ${user.email} - Missing, expired, or unverified 2FA session`)
      return { error: 'Unauthorized: Administrative session expired. Please sign in again.', status: 401 }
    }
  }

  return { user, profile }
}

// ─── SETTINGS ACCESSORS & HELPERS ───────────────────────────────────────────

export async function getImageOverrides(admin) {
  const { data } = await admin.from('settings').select('value').eq('key', 'site_images').single()
  return data?.value && typeof data.value === 'object' ? data.value : {}
}

export async function saveImageOverrides(admin, values) {
  return admin
    .from('settings')
    .upsert({ key: 'site_images', value: values, updated_at: new Date().toISOString() })
}

export async function getPaymentConfig(admin) {
  const { data } = await admin.from('settings').select('value').eq('key', 'payment_config').single()
  const v = data?.value && typeof data.value === 'object' ? data.value : {}
  return { upiId: v.upiId || '', upiName: v.upiName || '', qrUrl: v.qrUrl || '' }
}

export async function savePaymentConfig(admin, value) {
  return admin
    .from('settings')
    .upsert({ key: 'payment_config', value, updated_at: new Date().toISOString() })
}

export async function getBookingTerms(admin) {
  const { data } = await admin.from('settings').select('value').eq('key', 'booking_terms').single()
  return normaliseBookingTerms(data?.value)
}

export async function saveBookingTerms(admin, value) {
  return admin
    .from('settings')
    .upsert({ key: 'booking_terms', value, updated_at: new Date().toISOString() })
}

export async function getInstagramShowcase(admin) {
  const { data } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'instagram_showcase')
    .maybeSingle()
  return normalizeInstagramShowcase(data?.value)
}

export async function saveInstagramShowcase(admin, value) {
  return admin
    .from('settings')
    .upsert({ key: 'instagram_showcase', value, updated_at: new Date().toISOString() })
}

export async function getGoogleReviewsConfig(admin) {
  const { data } = await admin
    .from('settings')
    .select('value')
    .eq('key', 'google_reviews')
    .maybeSingle()
  return normalizeGoogleReviewsConfig(data?.value)
}

export async function saveGoogleReviewsConfig(admin, value) {
  return admin
    .from('settings')
    .upsert({ key: 'google_reviews', value, updated_at: new Date().toISOString() })
}

export async function getAdvanceCodes(admin) {
  const { data } = await admin.from('settings').select('value').eq('key', 'advance_codes').single()
  return Array.isArray(data?.value) ? data.value : []
}

export async function saveAdvanceCodes(admin, value) {
  return admin
    .from('settings')
    .upsert({ key: 'advance_codes', value, updated_at: new Date().toISOString() })
}

/**
 * Dispatches multi-channel booking notifications (Email HTML + Excel report + WhatsApp).
 * Implements resilient non-blocking dispatch so failures in messaging do not rollback payments.
 */
export async function sendPaymentConfirmation(admin, booking, paymentSource, recipients = {}) {
  try {
    const [
      { sendPaidBookingEmails, getEnvOwnerEmails, mergeAuthorizedReportRecipients },
      { sendAutomatedWhatsAppMessage },
      { isWaterParkPassEligible },
      { buildWaterParkPassUrl, signWaterParkPassToken },
    ] = await Promise.all([
      import('@/lib/booking-email'),
      import('@/lib/whatsapp'),
      import('@/features/waterpark-pass/models/waterpark-pass.model'),
      import('@/lib/waterpark-pass-crypto'),
    ])
    const rawEnriched = enrichBookingWithAdvanceNotes(booking)
    const enrichedBooking =
      isWaterParkPassEligible(rawEnriched) && !rawEnriched.pass_url
        ? {
            ...rawEnriched,
            pass_token: signWaterParkPassToken(rawEnriched.id),
            pass_url: buildWaterParkPassUrl(rawEnriched.id),
          }
        : rawEnriched
    console.log(
      `[API:NOTIFICATIONS:DISPATCH] Dispatching confirmations for booking ${booking.id} (${paymentSource})`
    )

    const reportStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const [bookingsRes, profilesRes, instagramShowcase] = await Promise.all([
      admin
        .from('bookings')
        .select('*')
        .gte('created_at', reportStart)
        .order('created_at', { ascending: false }),
      admin.from('profiles').select('email, role'),
      getInstagramShowcase(admin).catch(() => normalizeInstagramShowcase(null)),
    ])
    if (bookingsRes.error) throw bookingsRes.error
    const last30DaysBookings = bookingsRes.data
    const enrichedBookings = (last30DaysBookings || [enrichedBooking]).map(
      enrichBookingWithAdvanceNotes
    )

    // Ensure Primary Owner, Secondary Admin (`super_admin`), and Managers (`manager`) ONLY receive owner Excel ledger
    const ownerExcelRecipients = mergeAuthorizedReportRecipients({
      profileRows: profilesRes?.data || [],
      envOwners: getEnvOwnerEmails(),
    })

    const shouldSendCustomer = recipients.sendCustomer !== false
    const shouldSendWhatsApp =
      typeof recipients.sendWhatsApp === 'boolean'
        ? recipients.sendWhatsApp
        : shouldSendCustomer && Boolean(enrichedBooking.paid)

    // Await email & WhatsApp concurrently so serverless runtimes never exit before dispatch finishes
    const [emailSettled, whatsappSettled] = await Promise.allSettled([
      sendPaidBookingEmails({
        booking: enrichedBooking,
        last30DaysBookings: enrichedBookings,
        paymentSource,
        owners: ownerExcelRecipients,
        partialPaidNow: Number(recipients.partialPaidNow || 0),
        instagram: instagramShowcase,
        ...recipients,
      }),
      shouldSendWhatsApp
        ? sendAutomatedWhatsAppMessage(enrichedBooking, '', { instagram: instagramShowcase })
        : Promise.resolve({ sent: false, reason: 'skipped-unpaid-or-disabled' }),
    ])

    const emailResult =
      emailSettled.status === 'fulfilled'
        ? emailSettled.value
        : { sent: false, reason: 'delivery-failed' }
    if (emailSettled.status === 'rejected') {
      console.error(
        `[API:NOTIFICATIONS:EMAIL_ERROR] Email dispatch error for ${booking.id}:`,
        emailSettled.reason?.message || emailSettled.reason
      )
    }

    const whatsappResult =
      whatsappSettled.status === 'fulfilled'
        ? whatsappSettled.value
        : {
            sent: false,
            reason: 'dispatch-exception',
            errorMessage: whatsappSettled.reason?.message || String(whatsappSettled.reason),
          }

    if (whatsappResult?.sent) {
      console.log(
        `[API:NOTIFICATIONS:WHATSAPP_SUCCESS] WhatsApp sent for ${booking.id} via ${whatsappResult.provider} (${whatsappResult.mode || 'default'})`
      )
    } else if (shouldSendWhatsApp) {
      console.warn(
        `[API:NOTIFICATIONS:WHATSAPP_SKIPPED] WhatsApp not sent for ${booking.id}: ${whatsappResult?.reason || 'unknown'}${whatsappResult?.errorMessage ? ` (${whatsappResult.errorMessage})` : ''}`
      )
    }

    if (!emailResult?.sent) {
      console.warn(
        `[API:NOTIFICATIONS:EMAIL_SKIPPED] Payment email not sent for ${booking.id}: ${emailResult?.reason || 'unknown'}`
      )
    } else if (recipients.sendOwners !== false && (emailResult?.owners ?? 0) === 0) {
      console.warn(
        `[API:NOTIFICATIONS:OWNER_EMAIL_SKIPPED] Guest invoice sent for ${booking.id}, but 0 owner recipients configured (check OWNER_EMAILS)`
      )
    } else {
      console.log(
        `[API:NOTIFICATIONS:EMAIL_SUCCESS] Email sent for ${booking.id} (owners: ${emailResult.owners ?? 0})`
      )
    }
    return {
      ...emailResult,
      whatsapp: whatsappResult,
    }
  } catch (error) {
    console.error(
      `[API:NOTIFICATIONS:ERROR] Payment confirmation delivery failed for ${booking.id}:`,
      error?.message || error
    )
    return { sent: false, reason: 'delivery-failed' }
  }
}

export function enrichBookingWithAdvanceNotes(booking) {
  if (!booking) return booking
  let pendingAmount = Number(booking.pending_amount || 0)
  let totalAmount = Number(booking.total_amount || 0)
  let paidAmount = Number(booking.paid_amount || 0)
  let paymentStatus =
    booking.payment_status ||
    (booking.paid ? (pendingAmount > 0 ? 'advance' : 'full') : 'unpaid')
  let advanceCode = booking.advance_code || null

  // If custom columns were fallback-saved into notes
  if (!pendingAmount && booking.notes && booking.notes.includes('Pending Balance: ₹')) {
    const matchPending = booking.notes.match(/Pending Balance:\s*₹(\d+)/i)
    const matchDeposit = booking.notes.match(/Advance Deposit:\s*₹(\d+)/i)
    const matchCode = booking.notes.match(/Code:\s*([A-Z0-9_-]+)/i)
    if (matchPending) pendingAmount = Number(matchPending[1])
    if (matchDeposit) {
      const deposit = Number(matchDeposit[1])
      if (!totalAmount) totalAmount = deposit + pendingAmount
      if (booking.paid && !paidAmount) paidAmount = deposit
    }
    if (matchCode && !advanceCode) advanceCode = matchCode[1]
  }

  // If booking is paid and paid_amount is 0 or missing, set paidAmount to amount
  if (booking.paid && !paidAmount) {
    paidAmount = Number(booking.amount || 0)
  }
  if (!totalAmount) {
    totalAmount = paidAmount + pendingAmount
  }

  return {
    ...booking,
    total_amount: totalAmount,
    paid_amount: paidAmount,
    pending_amount: pendingAmount,
    payment_status: paymentStatus,
    advance_code: advanceCode,
  }
}
