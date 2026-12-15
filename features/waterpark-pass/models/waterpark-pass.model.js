/**
 * @file waterpark-pass.model.js
 * @description Universal domain model for Water Park digital QR passes,
 *              group headcount admissions, and manager gate permissions.
 */

import { getBookingCategory, formatIstIsoDate } from '../../bookings/models/booking.model.js'

export const PassLocation = {
  WATER_PARK: 'water_park',
  CANTEEN: 'canteen',
}

export const PASS_LOCATION_META = {
  water_park: {
    id: 'water_park',
    label: 'Water Park Entry Gate',
    shortLabel: 'Water Park Entry',
    actionVerb: 'Admit Entry',
    roleTitle: 'Waterpark Manager',
  },
  canteen: {
    id: 'canteen',
    label: 'Canteen & Lunch Counter',
    shortLabel: 'Lunch Counter',
    actionVerb: 'Approve Lunch',
    roleTitle: 'Canteen Manager',
  },
}

export const StaffGateAccess = {
  ALL: 'all',
  WATER_PARK: 'water_park',
  CANTEEN: 'canteen',
}

export const STAFF_GATE_OPTIONS = [
  { value: 'all', label: 'All Gates (Entry Gate & Canteen)' },
  { value: 'water_park', label: 'Waterpark Manager (Water Park Entry Only)' },
  { value: 'canteen', label: 'Canteen Manager (Lunch Counter Only)' },
]

/**
 * Determines whether a booking corresponds to Water Park tickets (including legacy names).
 */
export function isWaterParkBooking(booking) {
  return Boolean(booking) && getBookingCategory(booking) === 'Water Park'
}

/**
 * A Water Park QR pass is valid only when paid and not cancelled.
 */
export function isWaterParkPassEligible(booking) {
  if (!isWaterParkBooking(booking)) return false
  if (!booking?.paid) return false
  if (booking?.status === 'cancelled') return false
  return true
}

/**
 * Normalizes a staff member's gate access assignment.
 * Defaults to 'all' for backwards compatibility with existing staff accounts.
 */
export function normalizeGateAccess(value) {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === StaffGateAccess.WATER_PARK) return StaffGateAccess.WATER_PARK
  if (normalized === StaffGateAccess.CANTEEN) return StaffGateAccess.CANTEEN
  return StaffGateAccess.ALL
}

export function getGateAccessLabel(gateAccess, role = 'staff') {
  if (role === 'super_admin') return 'Super Admin (All Gates)'
  const normalized = normalizeGateAccess(gateAccess)
  if (normalized === StaffGateAccess.WATER_PARK) return 'Waterpark Manager'
  if (normalized === StaffGateAccess.CANTEEN) return 'Canteen Manager'
  return role === 'manager' ? 'Resort Manager (All Gates)' : 'Staff (All Gates)'
}

export function getPermittedLocations(gateAccess, role = 'staff') {
  if (role === 'super_admin') {
    return [PassLocation.WATER_PARK, PassLocation.CANTEEN]
  }
  const normalized = normalizeGateAccess(gateAccess)
  if (normalized === StaffGateAccess.WATER_PARK) return [PassLocation.WATER_PARK]
  if (normalized === StaffGateAccess.CANTEEN) return [PassLocation.CANTEEN]
  return [PassLocation.WATER_PARK, PassLocation.CANTEEN]
}

export function canAccessGateLocation(gateAccess, targetLocation, role = 'staff') {
  return getPermittedLocations(gateAccess, role).includes(targetLocation)
}

function normalizeCounter(counter, maxGuests) {
  const rawCount = Number(counter?.admittedCount || 0)
  const clamped = Number.isFinite(rawCount) && rawCount > 0 ? Math.min(maxGuests, Math.floor(rawCount)) : 0
  return {
    admittedCount: clamped,
    lastScannedAt: counter?.lastScannedAt || null,
    lastManager: counter?.lastManager || null,
  }
}

export function createEmptyPassState(booking = {}) {
  const guests = Math.max(1, Math.floor(Number(booking?.guests || 1)) || 1)
  return {
    bookingId: booking?.id || '',
    guests,
    water_park: { admittedCount: 0, lastScannedAt: null, lastManager: null },
    canteen: { admittedCount: 0, lastScannedAt: null, lastManager: null },
    logs: [],
  }
}

export function normalizePassState(rawState, booking = {}) {
  const guests = Math.max(1, Math.floor(Number(booking?.guests || rawState?.guests || 1)) || 1)
  return {
    bookingId: booking?.id || rawState?.bookingId || '',
    guests,
    water_park: normalizeCounter(rawState?.water_park, guests),
    canteen: normalizeCounter(rawState?.canteen, guests),
    logs: Array.isArray(rawState?.logs) ? rawState.logs.slice(0, 50) : [],
  }
}

/**
 * Computes gate eligibility, remaining guest count, and IST visit-date match for one checkpoint.
 */
export function computeGateCheckInPlan(rawState, booking, location, todayIst = formatIstIsoDate()) {
  const state = normalizePassState(rawState, booking)
  const totalGuests = state.guests

  if (!booking) {
    return {
      eligible: false,
      denialReason: 'not-found',
      status: 'invalid',
      totalGuests: 0,
      admittedCount: 0,
      remainingCount: 0,
      visitDate: '',
      todayIst,
      isVisitDateToday: false,
    }
  }

  let denialReason = null
  if (!isWaterParkBooking(booking)) denialReason = 'not-water-park'
  else if (booking.status === 'cancelled') denialReason = 'cancelled'
  else if (!booking.paid) denialReason = 'unpaid'

  const counter = state[location] || { admittedCount: 0 }
  const admittedCount = Math.min(totalGuests, counter.admittedCount || 0)
  const remainingCount = Math.max(0, totalGuests - admittedCount)

  let status = 'invalid'
  if (!denialReason) {
    if (remainingCount === 0) status = 'completed'
    else if (admittedCount > 0) status = 'partial'
    else status = 'ready'
  }

  const visitDate = String(booking.check_in || '').slice(0, 10)
  return {
    eligible: !denialReason,
    denialReason,
    status,
    totalGuests,
    admittedCount,
    remainingCount,
    visitDate,
    todayIst,
    isVisitDateToday: Boolean(visitDate && todayIst && visitDate === todayIst),
  }
}

/**
 * Pure atomic admission transition for either Water Park Entry Gate or Canteen Lunch Counter.
 * Prevents admitting more than the booked group size across full or partial arrivals.
 */
export function applyGateAdmission(
  rawState,
  booking,
  {
    location,
    admitCount,
    managerEmail = 'staff@siddhifarms.com',
    managerName = '',
    managerRole = 'staff',
    allowWrongDate = false,
    nowIso = new Date().toISOString(),
    todayIst = formatIstIsoDate(nowIso),
  } = {}
) {
  if (location !== PassLocation.WATER_PARK && location !== PassLocation.CANTEEN) {
    return { ok: false, code: 'invalid_location', error: 'Invalid checkpoint location specified.' }
  }

  const state = normalizePassState(rawState, booking)
  const plan = computeGateCheckInPlan(state, booking, location, todayIst)

  if (!plan.eligible) {
    const messages = {
      'not-found': 'Booking record was not found.',
      'not-water-park': 'This booking is not a Water Park ticket booking.',
      cancelled: 'This Water Park booking has been cancelled. Entry denied.',
      unpaid: 'Payment is not confirmed for this booking yet.',
    }
    return {
      ok: false,
      code: plan.denialReason,
      error: messages[plan.denialReason] || 'Booking is not eligible for gate check-in.',
      plan,
    }
  }

  if (plan.visitDate && !plan.isVisitDateToday && !allowWrongDate) {
    return {
      ok: false,
      code: 'visit_date_mismatch',
      error: `This pass is booked for ${plan.visitDate}, not today (${todayIst} IST).`,
      plan,
    }
  }

  if (plan.remainingCount <= 0) {
    return {
      ok: false,
      code: 'already_redeemed',
      error: `All ${plan.totalGuests} guest(s) have already been checked in for ${PASS_LOCATION_META[location].label}.`,
      plan,
    }
  }

  const parsedCount =
    admitCount === undefined || admitCount === null || admitCount === ''
      ? plan.remainingCount
      : Number(admitCount)

  if (!Number.isInteger(parsedCount) || parsedCount < 1) {
    return {
      ok: false,
      code: 'invalid_count',
      error: 'Guest count to admit must be a whole number of at least 1.',
      plan,
    }
  }

  if (parsedCount > plan.remainingCount) {
    return {
      ok: false,
      code: 'exceeds_remaining',
      error: `Cannot admit ${parsedCount} guests: only ${plan.remainingCount} of ${plan.totalGuests} remaining for ${PASS_LOCATION_META[location].shortLabel}.`,
      plan,
    }
  }

  const nextAdmittedCount = plan.admittedCount + parsedCount
  const remainingAfter = Math.max(0, plan.totalGuests - nextAdmittedCount)
  const managerDisplay = managerName ? `${managerName} (${managerEmail})` : managerEmail

  const nextLogs = [
    {
      location,
      locationLabel: PASS_LOCATION_META[location].shortLabel,
      count: parsedCount,
      totalAfter: nextAdmittedCount,
      bookedTotal: plan.totalGuests,
      managerEmail,
      managerName: managerName || null,
      managerRole,
      scannedAt: nowIso,
    },
    ...(state.logs || []),
  ].slice(0, 50)

  const nextState = {
    ...state,
    bookingId: booking.id,
    guests: plan.totalGuests,
    [location]: {
      admittedCount: nextAdmittedCount,
      lastScannedAt: nowIso,
      lastManager: managerDisplay,
    },
    logs: nextLogs,
  }

  return {
    ok: true,
    nextState,
    admittedNow: parsedCount,
    admittedTotal: nextAdmittedCount,
    remainingAfter,
    totalGuests: plan.totalGuests,
    location,
  }
}

/**
 * Parses a raw QR scan string, URL, JSON payload, or manual booking ID into `{ token, bookingId }`.
 */
export function extractPassTokenFromScan(rawInput) {
  const trimmed = String(rawInput || '').trim()
  if (!trimmed) return { token: '', bookingId: '' }

  // 1. JSON payload fallback
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed)
      const token = String(parsed.t || parsed.pass || parsed.token || '').trim()
      const bookingId = String(parsed.bookingId || parsed.bid || parsed.id || '').trim()
      if (token) return { token, bookingId: token.split('.')[0] || bookingId }
      if (bookingId) return { token: '', bookingId }
    } catch {}
  }

  // 2. Full URL or relative path containing ?t=... or ?pass=...
  if (trimmed.includes('://') || trimmed.startsWith('/')) {
    try {
      const url = trimmed.startsWith('/') ? new URL(trimmed, 'https://siddhifarms.com') : new URL(trimmed)
      const tParam = (url.searchParams.get('t') || url.searchParams.get('pass') || '').trim()
      const idParam = (url.searchParams.get('id') || url.searchParams.get('bookingId') || '').trim()
      if (tParam) {
        return { token: tParam, bookingId: tParam.split('.')[0] || idParam }
      }
      if (idParam) {
        return { token: '', bookingId: idParam }
      }
    } catch {}
  }

  // 3. Signed token directly: "<bookingId>.<signature>"
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{12,}$/.test(trimmed)) {
    return { token: trimmed, bookingId: trimmed.split('.')[0] }
  }

  // 4. Plain manual booking ID (e.g. "SFR-1234ABCD")
  return { token: '', bookingId: trimmed.toUpperCase() }
}

export const SCAN_HISTORY_WINDOW_DAYS = 15

/**
 * Extracts, filters, and sorts gate check-in history entries within the rolling window (default: 15 days).
 * Respects manager station restrictions (`permittedLocations`).
 *
 * @param {Array<{ key?: string, value?: Object }>} passRows
 * @param {Record<string, Object>} bookingsById
 * @param {{ nowMs?: number, days?: number, permittedLocations?: string[] }} [options]
 * @returns {Array<Object>}
 */
export function buildGateScanHistory(
  passRows = [],
  bookingsById = {},
  {
    nowMs = Date.now(),
    days = SCAN_HISTORY_WINDOW_DAYS,
    permittedLocations = [PassLocation.WATER_PARK, PassLocation.CANTEEN],
  } = {}
) {
  const cutoffMs = nowMs - Math.max(1, Number(days) || SCAN_HISTORY_WINDOW_DAYS) * 24 * 60 * 60 * 1000
  const allowedSet = new Set(Array.isArray(permittedLocations) ? permittedLocations : [])
  const entries = []

  for (const row of Array.isArray(passRows) ? passRows : []) {
    const state = row?.value
    if (!state || typeof state !== 'object') continue
    const bookingId =
      state.bookingId ||
      (typeof row.key === 'string' && row.key.startsWith('wp_pass:')
        ? row.key.slice('wp_pass:'.length)
        : '')
    if (!bookingId) continue

    const booking = bookingsById[bookingId] || null
    const logs = Array.isArray(state.logs) ? state.logs : []

    for (const log of logs) {
      if (!log || !allowedSet.has(log.location)) continue
      const scannedMs = Date.parse(log.scannedAt || '')
      if (!Number.isFinite(scannedMs) || scannedMs < cutoffMs || scannedMs > nowMs + 60_000) continue

      entries.push({
        id: `${bookingId}:${log.location}:${log.scannedAt}`,
        bookingId,
        guestName: booking?.name || 'Guest',
        guestPhone: booking?.phone || '',
        visitDate: booking?.check_in || '',
        service: booking?.service || 'Water Park',
        location: log.location,
        locationLabel: log.locationLabel || PASS_LOCATION_META[log.location]?.shortLabel || log.location,
        count: Number(log.count || 0),
        totalAfter: Number(log.totalAfter || 0),
        bookedTotal: Number(log.bookedTotal || booking?.guests || state.guests || 1),
        managerEmail: log.managerEmail || '',
        managerName: log.managerName || '',
        managerRole: log.managerRole || 'staff',
        scannedAt: log.scannedAt,
        _ms: scannedMs,
      })
    }
  }

  entries.sort((a, b) => b._ms - a._ms)
  return entries.map(({ _ms, ...clean }) => clean)
}
