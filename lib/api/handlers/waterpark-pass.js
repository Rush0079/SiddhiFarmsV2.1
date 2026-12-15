/**
 * ============================================================================
 * WATER PARK DIGITAL QR PASS & DUAL-GATE ACCESS API HANDLER
 * ============================================================================
 *
 * @fileoverview  Manages signed QR pass verification, group headcount tracking,
 *                and independent gate check-ins for:
 *                1. Water Park Entry Gate (`water_park`)
 *                2. Canteen & Lunch Counter (`canteen`)
 *                With per-manager gate permissions (`water_park` | `canteen` | `all`)
 *                and optimistic compare-and-swap locking in Supabase `settings`.
 */

import { NextResponse } from 'next/server'
import { requireRole, getInstagramShowcase } from '@/lib/api/guards'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { formatIstIsoDate } from '@/features/bookings/models/booking.model'
import {
  PassLocation,
  isWaterParkPassEligible,
  normalizeGateAccess,
  getPermittedLocations,
  canAccessGateLocation,
  normalizePassState,
  computeGateCheckInPlan,
  applyGateAdmission,
  extractPassTokenFromScan,
  SCAN_HISTORY_WINDOW_DAYS,
  buildGateScanHistory,
} from '@/features/waterpark-pass/models/waterpark-pass.model'
import {
  signWaterParkPassToken,
  verifyWaterParkPassToken,
  buildWaterParkPassUrl,
} from '@/lib/waterpark-pass-crypto'
import { getResortMapUrl } from '@/lib/whatsapp'

const STAFF_GATE_SETTINGS_KEY = 'staff_gate_access'

function passSettingsKey(bookingId) {
  return `wp_pass:${String(bookingId || '').trim()}`
}

export async function getStaffGateMap(admin) {
  const { data } = await admin
    .from('settings')
    .select('value')
    .eq('key', STAFF_GATE_SETTINGS_KEY)
    .maybeSingle()
  return data?.value && typeof data.value === 'object' ? data.value : {}
}

export async function setUserGateAccess(admin, userId, gateAccess) {
  if (!userId) return
  const map = await getStaffGateMap(admin)
  const normalized = normalizeGateAccess(gateAccess)
  if (normalized === 'all' && !(userId in map)) return

  const nextMap = { ...map }
  if (normalized === 'all') {
    delete nextMap[userId]
  } else {
    nextMap[userId] = normalized
  }

  const { error } = await admin.from('settings').upsert({
    key: STAFF_GATE_SETTINGS_KEY,
    value: nextMap,
    updated_at: new Date().toISOString(),
  })
  if (error) {
    console.warn('[API:WATERPARK:GATE_MAP_SAVE_WARN]', error.message)
  }
}

export async function getUserGateAccess(admin, userId) {
  if (!userId) return 'all'
  const map = await getStaffGateMap(admin)
  return normalizeGateAccess(map[userId])
}

export async function getWaterParkPassRecord(admin, bookingId, booking = null) {
  const { data } = await admin
    .from('settings')
    .select('value, updated_at')
    .eq('key', passSettingsKey(bookingId))
    .maybeSingle()
  return {
    state: normalizePassState(data?.value, booking || { id: bookingId }),
    updatedAt: data?.updated_at || null,
    exists: Boolean(data),
  }
}

/**
 * Decorates a booking summary object with signed Water Park QR pass metadata when eligible.
 */
export async function attachWaterParkPassSummary(admin, booking) {
  if (!booking || !isWaterParkPassEligible(booking)) {
    return booking
  }
  const { state } = await getWaterParkPassRecord(admin, booking.id, booking)
  return {
    ...booking,
    pass_token: signWaterParkPassToken(booking.id),
    pass_url: buildWaterParkPassUrl(booking.id),
    pass_state: {
      guests: state.guests,
      water_park: state.water_park,
      canteen: state.canteen,
      logs: state.logs,
    },
  }
}

function buildBookingPlans(state, booking) {
  const todayIst = formatIstIsoDate()
  return {
    water_park: computeGateCheckInPlan(state, booking, PassLocation.WATER_PARK, todayIst),
    canteen: computeGateCheckInPlan(state, booking, PassLocation.CANTEEN, todayIst),
  }
}

function resolveScannedBookingId(rawCode) {
  const parsed = extractPassTokenFromScan(rawCode)
  if (!parsed.bookingId) {
    return { error: 'Please scan a valid Water Park QR pass or enter a Booking ID.', status: 400 }
  }
  if (parsed.token) {
    const verification = verifyWaterParkPassToken(parsed.token)
    if (!verification.valid) {
      return {
        error: 'Invalid or tampered Water Park QR signature. Please ask the guest for their official invoice QR.',
        status: 403,
      }
    }
    return { bookingId: verification.bookingId, tokenVerified: true }
  }
  return { bookingId: parsed.bookingId, tokenVerified: false }
}

export const PUBLIC_PASS_BOOKING_COLUMNS =
  'id, name, phone, service, check_in, check_out, check_in_time, check_out_time, guests, paid, payment_status, status, notes, created_at'

/**
 * Handles GET /api/waterpark-pass/public?t=<SIGNED_TOKEN>
 * Read-only guest view of their Water Park Entry & Lunch QR pass status.
 */
export async function handleGetPublicWaterParkPass(admin, req) {
  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, 'public_waterpark_pass', 40, 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many pass requests. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const reqUrl = new URL(req.url)
  const token = (reqUrl.searchParams.get('t') || reqUrl.searchParams.get('pass') || '').trim()
  const verified = verifyWaterParkPassToken(token)
  if (!verified.valid) {
    return NextResponse.json(
      { error: 'Invalid or tampered Water Park pass QR code.' },
      { status: 403 }
    )
  }

  const { data: booking, error } = await admin
    .from('bookings')
    .select(PUBLIC_PASS_BOOKING_COLUMNS)
    .eq('id', verified.bookingId)
    .single()

  if (error || !booking) {
    if (error) {
      console.error(`[API:WATERPARK:PUBLIC_QUERY_ERROR] Booking ${verified.bookingId}:`, error.message)
    }
    return NextResponse.json({ error: 'Water Park booking not found.' }, { status: 404 })
  }

  const rawPhone = String(booking.phone || '')
  const maskedPhone =
    rawPhone.length > 5 ? `${rawPhone.slice(0, 3)}****${rawPhone.slice(-3)}` : rawPhone

  const [{ state }, instagramShowcase] = await Promise.all([
    getWaterParkPassRecord(admin, booking.id, booking),
    getInstagramShowcase(admin).catch(() => null),
  ])
  const plans = buildBookingPlans(state, booking)
  const inferredStayType =
    booking.stay_type || (String(booking.notes || '').includes('Short Stay') ? 'short_stay' : null)

  return NextResponse.json({
    ok: true,
    pass_token: signWaterParkPassToken(booking.id),
    pass_url: buildWaterParkPassUrl(booking.id),
    map_url: getResortMapUrl(),
    instagram: instagramShowcase
      ? {
          handle: instagramShowcase.handle,
          profileUrl: instagramShowcase.profileUrl,
          tagPromptTitle: instagramShowcase.tagPromptTitle,
          tagPromptText: instagramShowcase.tagPromptText,
        }
      : null,
    eligible: isWaterParkPassEligible(booking),
    booking: {
      id: booking.id,
      name: booking.name,
      phone: maskedPhone,
      service: booking.service,
      stay_type: inferredStayType,
      check_in: booking.check_in,
      check_out: booking.check_out,
      check_in_time: booking.check_in_time || '09:30',
      check_out_time: booking.check_out_time || '18:00',
      guests: Math.max(1, Number(booking.guests || 1)),
      paid: Boolean(booking.paid),
      payment_status: booking.payment_status,
      status: booking.status,
    },
    pass_state: {
      guests: state.guests,
      water_park: state.water_park,
      canteen: state.canteen,
    },
    plans,
  })
}

/**
 * Handles GET /api/waterpark-pass/lookup?code=<QR_OR_BOOKING_ID>
 * Staff / Manager lookup returning full verification status and current manager permissions.
 */
export async function handleLookupWaterParkPass(admin, req) {
  const guard = await requireRole(['staff', 'manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, 'lookup_waterpark_pass', 60, 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many scanner lookups. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const reqUrl = new URL(req.url)
  const rawCode = (
    reqUrl.searchParams.get('code') ||
    reqUrl.searchParams.get('t') ||
    reqUrl.searchParams.get('pass') ||
    ''
  ).trim()

  const gateAccess = await getUserGateAccess(admin, guard.user.id)
  const permittedLocations = getPermittedLocations(gateAccess, guard.profile.role)

  if (!rawCode) {
    return NextResponse.json({
      ok: true,
      gateAccess,
      permittedLocations,
      manager: {
        email: guard.user.email,
        full_name: guard.profile.full_name,
        role: guard.profile.role,
      },
      booking: null,
    })
  }

  const resolved = resolveScannedBookingId(rawCode)
  if (resolved.error) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status })
  }

  const { data: booking, error } = await admin
    .from('bookings')
    .select('*')
    .eq('id', resolved.bookingId)
    .single()

  if (error || !booking) {
    return NextResponse.json(
      { error: `No booking found matching ID "${resolved.bookingId}".` },
      { status: 404 }
    )
  }

  const { state } = await getWaterParkPassRecord(admin, booking.id, booking)
  const plans = buildBookingPlans(state, booking)

  return NextResponse.json({
    ok: true,
    tokenVerified: resolved.tokenVerified,
    gateAccess,
    permittedLocations,
    manager: {
      email: guard.user.email,
      full_name: guard.profile.full_name,
      role: guard.profile.role,
    },
    booking: {
      id: booking.id,
      name: booking.name,
      phone: booking.phone,
      service: booking.service,
      stay_type: booking.stay_type || null,
      check_in: booking.check_in,
      check_out: booking.check_out,
      check_in_time: booking.check_in_time || '09:30',
      check_out_time: booking.check_out_time || '18:00',
      guests: Math.max(1, Number(booking.guests || 1)),
      amount: booking.amount,
      paid: Boolean(booking.paid),
      payment_status: booking.payment_status,
      status: booking.status,
    },
    passState: state,
    plans,
  })
}

/**
 * Handles POST /api/waterpark-pass/checkin
 * Verifies role station access, validates live booking status and remaining guest capacity,
 * and atomically admits the counted group via optimistic CAS locking.
 */
export async function handleCheckInWaterParkPass(admin, body, req) {
  const guard = await requireRole(['staff', 'manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, 'checkin_waterpark_pass', 60, 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many check-in attempts. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const location = String(body?.location || '').trim().toLowerCase()
  if (location !== PassLocation.WATER_PARK && location !== PassLocation.CANTEEN) {
    return NextResponse.json(
      { error: 'Check-in location must be "water_park" or "canteen".' },
      { status: 400 }
    )
  }

  const gateAccess = await getUserGateAccess(admin, guard.user.id)
  if (!canAccessGateLocation(gateAccess, location, guard.profile.role)) {
    const allowedText =
      gateAccess === PassLocation.WATER_PARK
        ? 'Water Park Entry Gate only'
        : 'Canteen & Lunch Counter only'
    return NextResponse.json(
      {
        error: `Access denied: your manager account is restricted to ${allowedText}.`,
        code: 'location_forbidden',
      },
      { status: 403 }
    )
  }

  const resolved = resolveScannedBookingId(body?.code || body?.token || body?.bookingId)
  if (resolved.error) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status })
  }

  const allowWrongDate = Boolean(body?.allowWrongDate)
  const admitCount = body?.admitCount
  const maxAttempts = 3

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const { data: booking, error: bookErr } = await admin
      .from('bookings')
      .select('*')
      .eq('id', resolved.bookingId)
      .single()

    if (bookErr || !booking) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })
    }

    const { state: currentState, updatedAt: prevUpdatedAt, exists } =
      await getWaterParkPassRecord(admin, booking.id, booking)

    const nowIso = new Date().toISOString()
    const transition = applyGateAdmission(currentState, booking, {
      location,
      admitCount,
      managerEmail: guard.user.email,
      managerName: guard.profile.full_name || '',
      managerRole: guard.profile.role,
      allowWrongDate,
      nowIso,
    })

    if (!transition.ok) {
      const statusMap = {
        visit_date_mismatch: 409,
        already_redeemed: 409,
        cancelled: 400,
        unpaid: 400,
        'not-water-park': 400,
        invalid_count: 400,
        exceeds_remaining: 400,
      }
      return NextResponse.json(
        {
          ok: false,
          code: transition.code,
          error: transition.error,
          passState: currentState,
          plans: buildBookingPlans(currentState, booking),
        },
        { status: statusMap[transition.code] || 400 }
      )
    }

    const key = passSettingsKey(booking.id)
    if (!exists) {
      const { error: insErr } = await admin.from('settings').insert({
        key,
        value: transition.nextState,
        updated_at: nowIso,
      })
      if (!insErr) {
        console.log(
          `[API:WATERPARK:CHECKIN] ${guard.user.email} admitted ${transition.admittedNow} guests at ${location} for ${booking.id} (${transition.admittedTotal}/${transition.totalGuests})`
        )
        return NextResponse.json({
          ok: true,
          admittedNow: transition.admittedNow,
          admittedTotal: transition.admittedTotal,
          remainingAfter: transition.remainingAfter,
          totalGuests: transition.totalGuests,
          location,
          booking: {
            id: booking.id,
            name: booking.name,
            phone: booking.phone,
            service: booking.service,
            check_in: booking.check_in,
            guests: transition.totalGuests,
            paid: Boolean(booking.paid),
            status: booking.status,
          },
          passState: transition.nextState,
          plans: buildBookingPlans(transition.nextState, booking),
        })
      }
      // Retry if another scanner inserted concurrently
      if (attempt < maxAttempts) continue
      return NextResponse.json({ error: insErr.message }, { status: 409 })
    }

    let updateQuery = admin
      .from('settings')
      .update({
        value: transition.nextState,
        updated_at: nowIso,
      })
      .eq('key', key)

    if (prevUpdatedAt) {
      updateQuery = updateQuery.eq('updated_at', prevUpdatedAt)
    }

    const { data: updatedRows, error: upErr } = await updateQuery.select('key')
    if (upErr) {
      return NextResponse.json({ error: upErr.message }, { status: 500 })
    }
    if (updatedRows && updatedRows.length > 0) {
      console.log(
        `[API:WATERPARK:CHECKIN] ${guard.user.email} admitted ${transition.admittedNow} guests at ${location} for ${booking.id} (${transition.admittedTotal}/${transition.totalGuests})`
      )
      return NextResponse.json({
        ok: true,
        admittedNow: transition.admittedNow,
        admittedTotal: transition.admittedTotal,
        remainingAfter: transition.remainingAfter,
        totalGuests: transition.totalGuests,
        location,
        booking: {
          id: booking.id,
          name: booking.name,
          phone: booking.phone,
          service: booking.service,
          check_in: booking.check_in,
          guests: transition.totalGuests,
          paid: Boolean(booking.paid),
          status: booking.status,
        },
        passState: transition.nextState,
        plans: buildBookingPlans(transition.nextState, booking),
      })
    }
  }

  return NextResponse.json(
    { error: 'Concurrent scan detected. Please scan again to verify latest guest count.' },
    { status: 409 }
  )
}

/**
 * Handles GET /api/waterpark-pass/history
 * Returns scrollable last-15-days gate scan & headcount history scoped to the operator's gate permissions.
 */
export async function handleGetWaterParkPassHistory(admin, req) {
  const guard = await requireRole(['staff', 'manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const cutoffIso = new Date(
    Date.now() - SCAN_HISTORY_WINDOW_DAYS * 24 * 60 * 60 * 1000
  ).toISOString()

  const [gateAccess, passRes] = await Promise.all([
    getUserGateAccess(admin, guard.user.id),
    admin
      .from('settings')
      .select('key, value, updated_at')
      .like('key', 'wp_pass:%')
      .gte('updated_at', cutoffIso)
      .order('updated_at', { ascending: false })
      .limit(250),
  ])

  const permittedLocations = getPermittedLocations(gateAccess, guard.profile.role)
  const passRows = Array.isArray(passRes?.data) ? passRes.data : []

  const bookingIds = Array.from(
    new Set(
      passRows
        .map((row) =>
          row?.value?.bookingId ||
          (typeof row?.key === 'string' && row.key.startsWith('wp_pass:')
            ? row.key.slice('wp_pass:'.length)
            : '')
        )
        .filter(Boolean)
    )
  )

  const bookingsById = {}
  if (bookingIds.length > 0) {
    const { data: bookingRows } = await admin
      .from('bookings')
      .select('id, name, phone, check_in, service, guests')
      .in('id', bookingIds)
    for (const row of bookingRows || []) {
      bookingsById[row.id] = row
    }
  }

  const history = buildGateScanHistory(passRows, bookingsById, {
    days: SCAN_HISTORY_WINDOW_DAYS,
    permittedLocations,
  })

  return NextResponse.json(
    {
      ok: true,
      days: SCAN_HISTORY_WINDOW_DAYS,
      gateAccess,
      permittedLocations,
      history,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  )
}
