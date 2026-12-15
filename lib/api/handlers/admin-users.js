/**
 * ============================================================================
 * ADMIN USERS & 2FA AUTHENTICATION DOMAIN API HANDLER
 * ============================================================================
 *
 * @fileoverview  Handles administrative user provisioning, role assignments,
 *                two-factor authentication (2FA) challenges, and team account deletion.
 *
 * @module        lib/api/handlers/admin-users
 * @author        Rushikesh Nigade (Siddhi Farms Engineering)
 * @version       2.1.0
 */

import { NextResponse, after } from 'next/server'
import { createSupabaseServerClient, createSupabaseRouteClient } from '@/lib/supabase/server'
import { cleanPricing, enrichBookingWithAdvanceNotes, requireRole } from '@/lib/api/guards'
import { normaliseBookingTerms } from '@/lib/booking-terms'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import {
  generateAndSendOTP,
  verifyOTP,
  create2FASessionToken,
} from '@/lib/otp-service'
import { sendAdminConfigAlert } from '@/lib/booking-email'
import {
  getStaffGateMap,
  setUserGateAccess,
  getUserGateAccess,
} from '@/lib/api/handlers/waterpark-pass'
import { normalizeGateAccess, getGateAccessLabel } from '@/features/waterpark-pass/models/waterpark-pass.model'
import { MAX_SUPER_ADMINS } from '@/features/team-access/models/team.model'
import { requiresLoginOtp } from '@/features/auth/models/auth.model'
import { SessionTimeoutConfig } from '@/shared/components/session-timeout/session-timeout.model'
import { normalizeInstagramShowcase } from '@/features/instagram/models/instagram.model'
import { normalizeGoogleReviewsConfig } from '@/features/home/components/google-reviews/google-reviews.model'

async function getOwnerState(admin) {
  const { data: owners } = await admin
    .from('profiles')
    .select('id, created_at')
    .eq('role', 'super_admin')
    .order('created_at', { ascending: true })
  const list = Array.isArray(owners) ? owners : []
  return {
    ownerCount: list.length,
    primaryOwnerId: list[0]?.id || null,
  }
}

/**
 * Validates password complexity requirements:
 * - Minimum 10 characters length
 * - At least one uppercase letter (A-Z)
 * - At least one numeric digit (0-9)
 * - At least one special character (!@#$%^&* etc.)
 *
 * @param {string} password - Raw candidate password
 * @returns {string|null} Error string if invalid, null if valid
 */
export function validatePasswordComplexity(password) {
  if (!password || typeof password !== 'string') return 'Password is required.'
  if (password.length < 10) return 'Password must be at least 10 characters long.'
  if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter (A-Z).'
  if (!/[0-9]/.test(password)) return 'Password must contain at least one digit (0-9).'
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
    return 'Password must contain at least one special character (e.g. !@#$%^&*).'
  }
  return null
}

/**
 * Handles GET /api/admin/bootstrap
 * Single authenticated endpoint fetching profile, gate permissions, summary, bookings,
 * pricing, images, payments config, terms, coupons, advance codes, flash sale, and
 * (for super_admin) team profiles in one round trip.
 */
export async function handleGetAdminBootstrap(admin, req) {
  const guard = await requireRole(['staff', 'manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const role = guard.profile.role
  const canManagePricing = ['manager', 'super_admin'].includes(role)
  const canManageRoles = role === 'super_admin'

  const [settingsRes, pricingRes, bookingsRes, couponsRes, customersRes] = await Promise.all([
    admin
      .from('settings')
      .select('key, value')
      .in('key', [
        'site_images',
        'payment_config',
        'booking_terms',
        'advance_codes',
        'flash_sale',
        'staff_gate_access',
        'instagram_showcase',
        'google_reviews',
      ]),
    admin.from('pricing').select('values').eq('id', 'current').maybeSingle(),
    admin.from('bookings').select('*').order('created_at', { ascending: false }).limit(200),
    canManagePricing ? admin.from('coupons').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    canManageRoles
      ? admin
          .from('profiles')
          .select('id, email, full_name, role, phone, created_at')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ])

  const settingsMap = {}
  for (const row of settingsRes.data || []) {
    settingsMap[row.key] = row.value
  }

  const gateMap =
    settingsMap.staff_gate_access && typeof settingsMap.staff_gate_access === 'object'
      ? settingsMap.staff_gate_access
      : {}
  const gateAccess = normalizeGateAccess(gateMap[guard.user.id])

  const pricing = cleanPricing(pricingRes.data?.values)
  const rawBookings = Array.isArray(bookingsRes.data) ? bookingsRes.data : []
  const bookings = rawBookings.map(enrichBookingWithAdvanceNotes)

  const rawCoupons = Array.isArray(couponsRes.data) ? couponsRes.data : []
  const activeCoupons = rawCoupons.filter((c) => c.active).length

  const summary = {
    bookings: bookings.length,
    pending: bookings.filter((i) => i.status === 'pending').length,
    confirmed: bookings.filter((i) => i.status === 'confirmed').length,
    revenue: bookings.reduce((s, i) => s + (Number(i.amount) || 0), 0),
    activeCoupons,
  }

  const images =
    settingsMap.site_images && typeof settingsMap.site_images === 'object'
      ? settingsMap.site_images
      : {}

  const rawPay =
    settingsMap.payment_config && typeof settingsMap.payment_config === 'object'
      ? settingsMap.payment_config
      : {}
  const payments = {
    upiId: rawPay.upiId || '',
    upiName: rawPay.upiName || '',
    qrUrl: rawPay.qrUrl || '',
  }

  const bookingTerms = normaliseBookingTerms(settingsMap.booking_terms)

  const advanceCodes =
    canManagePricing && Array.isArray(settingsMap.advance_codes) ? settingsMap.advance_codes : []

  const flashSaleConfig =
    settingsMap.flash_sale && typeof settingsMap.flash_sale === 'object'
      ? settingsMap.flash_sale
      : null

  const instagramShowcase = normalizeInstagramShowcase(settingsMap.instagram_showcase)
  const googleReviews = normalizeGoogleReviewsConfig(settingsMap.google_reviews)

  const customers = canManageRoles
    ? (customersRes.data || []).map((u) => ({
        ...u,
        gate_access: normalizeGateAccess(gateMap[u.id]),
      }))
    : []

  return NextResponse.json(
    {
      profile: {
        id: guard.user.id,
        email: guard.profile.email || guard.user.email,
        full_name: guard.profile.full_name,
        role,
        gate_access: gateAccess,
      },
      pricing,
      summary,
      bookings,
      coupons: canManagePricing ? rawCoupons : [],
      images,
      payments,
      bookingTerms,
      advanceCodes,
      flashSaleConfig,
      instagramShowcase,
      googleReviews,
      customers,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      },
    }
  )
}

/**
 * Handles GET /api/admin/customers (User profiles list)
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleGetCustomers(admin, req) {
  const guard = await requireRole(['super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  console.log(`[API:ADMIN:CUSTOMERS] Super Admin ${guard.user.id} fetching user profiles`)
  const { data: users, error } = await admin
    .from('profiles')
    .select('id, email, full_name, role, phone, created_at')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const gateMap = await getStaffGateMap(admin)
  const enriched = (users || []).map((u) => ({
    ...u,
    gate_access: normalizeGateAccess(gateMap[u.id]),
  }))
  return NextResponse.json(enriched)
}

/**
 * Handles PATCH /api/admin/customers (Update role)
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { userId, role }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handlePatchCustomerRole(admin, body, req) {
  const guard = await requireRole(['super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const { userId, role, gateAccess } = body
  const hasRoleUpdate = typeof role === 'string' && role.length > 0
  const hasGateUpdate = gateAccess !== undefined
  if (!userId || (!hasRoleUpdate && !hasGateUpdate)) {
    return NextResponse.json({ error: 'Valid userId and update fields are required' }, { status: 400 })
  }
  if (hasRoleUpdate && !['customer', 'staff', 'manager'].includes(role)) {
    return NextResponse.json({ error: 'Valid role is required' }, { status: 400 })
  }

  // Prevent modifying the Primary Owner; only Primary Owner may modify Secondary Owner
  const [{ data: targetProfile }, ownerState] = await Promise.all([
    admin.from('profiles').select('id, role, email').eq('id', userId).single(),
    getOwnerState(admin),
  ])
  if (targetProfile?.role === 'super_admin') {
    if (!ownerState.primaryOwnerId || userId === ownerState.primaryOwnerId) {
      return NextResponse.json({ error: 'Cannot modify primary Super Admin account' }, { status: 403 })
    }
    if (guard.user.id !== ownerState.primaryOwnerId) {
      return NextResponse.json(
        { error: 'Only the Primary Owner can modify the Secondary Owner account' },
        { status: 403 }
      )
    }
  }

  if (hasRoleUpdate) {
    const { error } = await admin
      .from('profiles')
      .update({ role })
      .eq('id', userId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (role === 'customer') {
      await setUserGateAccess(admin, userId, 'all')
    }
  }

  if (hasGateUpdate) {
    await setUserGateAccess(admin, userId, gateAccess)
  }

  const nextRole = hasRoleUpdate ? role : targetProfile?.role
  const nextGateAccess = hasGateUpdate
    ? normalizeGateAccess(gateAccess)
    : await getUserGateAccess(admin, userId)

  console.log(`[API:ADMIN:ROLE_CHANGED] User ${userId} (${targetProfile?.email}) role=${nextRole}, gateAccess=${nextGateAccess} by ${guard.user.id}`)

  sendAdminConfigAlert({
    category: 'User Management',
    action: `Team Access Updated: ${targetProfile?.email || userId}`,
    changedBy: guard.user.email,
    role: 'super_admin',
    details: {
      'User Email': targetProfile?.email || userId,
      'Previous Role': (targetProfile?.role || 'customer').toUpperCase(),
      'New Role': String(nextRole || 'customer').toUpperCase(),
      'Gate Access': getGateAccessLabel(nextGateAccess, nextRole),
    },
  }).catch((err) => console.error('[ALERT:ERROR]', err))

  return NextResponse.json({ ok: true, userId, role: nextRole, gateAccess: nextGateAccess })
}

/**
 * Handles DELETE /api/admin/customers/:id
 *
 * @param {Object} admin       - Supabase admin client.
 * @param {string} id          - User profile UID.
 * @param {Request} req        - Inbound HTTP request.
 * @param {boolean} deleteUser - Whether to permanently purge the Supabase auth user.
 * @returns {Promise<NextResponse>}
 */
export async function handleDeleteCustomer(admin, id, req, deleteUser = false) {
  const guard = await requireRole(['super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  // Guard: Primary Owner cannot be demoted or deleted; only Primary Owner may manage Secondary Owner
  const [{ data: targetProfile }, ownerState] = await Promise.all([
    admin.from('profiles').select('id, role, email, full_name').eq('id', id).single(),
    getOwnerState(admin),
  ])
  if (targetProfile?.role === 'super_admin') {
    if (!ownerState.primaryOwnerId || id === ownerState.primaryOwnerId) {
      return NextResponse.json({ error: 'Primary Super Admin account cannot be modified' }, { status: 403 })
    }
    if (guard.user.id !== ownerState.primaryOwnerId) {
      return NextResponse.json(
        { error: 'Only the Primary Owner can remove the Secondary Owner account' },
        { status: 403 }
      )
    }
  }

  if (deleteUser) {
    // Delete profile record and permanently delete the Supabase Auth user
    await admin.from('profiles').delete().eq('id', id)
    const { error: authDelErr } = await admin.auth.admin.deleteUser(id)
    if (authDelErr) {
      console.error(`[API:ADMIN:USER_DELETE_ERROR] Failed deleting auth user ${id}:`, authDelErr.message)
      return NextResponse.json({ error: authDelErr.message }, { status: 500 })
    }
    console.log(`[API:ADMIN:USER_DELETED] User ${id} (${targetProfile?.email}) permanently purged by ${guard.user.id}`)

    sendAdminConfigAlert({
      category: 'User Management',
      action: `User Account Deleted: ${targetProfile?.email || id}`,
      changedBy: guard.user.email,
      role: 'super_admin',
      details: {
        'User Email': targetProfile?.email || id,
        'Full Name': targetProfile?.full_name || '—',
        'Previous Role': (targetProfile?.role || 'customer').toUpperCase(),
        Action: 'Account permanently purged from authentication & database',
      },
    }).catch((err) => console.error('[ALERT:ERROR]', err))

    return NextResponse.json({ ok: true, id, deleted: true })
  }

  // Otherwise demote to customer
  const { error } = await admin
    .from('profiles')
    .update({ role: 'customer' })
    .eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  console.log(`[API:ADMIN:USER_DEMOTED] User ${id} demoted to customer by ${guard.user.id}`)
  return NextResponse.json({ ok: true, id, demoted: true })
}

/**
 * Handles POST /api/admin/auth-otp/request
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { action, targetEmail, targetRole }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleRequestAuthOtp(admin, body, req) {
  const guard = await requireRole(['super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const { action = 'create_admin', targetEmail, targetRole } = body
  if (targetRole === 'super_admin') {
    const ownerState = await getOwnerState(admin)
    if (ownerState.ownerCount >= MAX_SUPER_ADMINS) {
      return NextResponse.json(
        {
          error: `Maximum of ${MAX_SUPER_ADMINS} Owner (Super Admin) accounts reached. You can only add 1 Secondary Owner.`,
        },
        { status: 400 }
      )
    }
  }

  const otpRes = await generateAndSendOTP({
    email: guard.user.email,
    phone: guard.profile?.phone,
    purpose: 'create_admin',
    metadata: { targetEmail, targetRole, requestedBy: guard.user.email },
    skipPhoneLookup: true,
    scheduleBackground: after,
  })

  return NextResponse.json({
    ok: true,
    maskedEmail: otpRes.maskedEmail,
    maskedPhone: otpRes.maskedPhone,
    expiresInSeconds: otpRes.expiresInSeconds,
    channels: otpRes.channels,
  })
}

/**
 * Handles POST /api/admin/create-user
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { name, email, password, role, phone, superAdminOtp }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleCreateUser(admin, body, req) {
  const guard = await requireRole(['super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const { name, email, password, role, gateAccess, phone, superAdminOtp } = body
  if (!name || !email || !password)
    return NextResponse.json({ error: 'Name, email and password are required' }, { status: 400 })

  // Staff, Manager, and up to 1 Secondary Owner (total 2 Super Admins) can be provisioned
  if (!['staff', 'manager', 'super_admin'].includes(role)) {
    return NextResponse.json(
      {
        error: 'Invalid role. New accounts can be created as Staff, Manager, or Secondary Owner.',
      },
      { status: 400 }
    )
  }

  // Enforce password complexity before consuming OTP
  const pwError = validatePasswordComplexity(password)
  if (pwError) return NextResponse.json({ error: pwError }, { status: 400 })

  if (role === 'super_admin') {
    const ownerState = await getOwnerState(admin)
    if (ownerState.ownerCount >= MAX_SUPER_ADMINS) {
      return NextResponse.json(
        {
          error: `Maximum of ${MAX_SUPER_ADMINS} Owner (Super Admin) accounts reached. You can only have 1 Primary Owner and 1 Secondary Owner.`,
        },
        { status: 400 }
      )
    }
  }

  if (!superAdminOtp || String(superAdminOtp).trim().length !== 6) {
    return NextResponse.json(
      { error: 'Super Admin 6-digit authorization OTP is required to create a new team account.' },
      { status: 400 }
    )
  }

  const verifyRes = await verifyOTP({
    email: guard.user.email,
    otpCode: superAdminOtp,
    purpose: 'create_admin',
  })
  if (!verifyRes.valid) {
    return NextResponse.json(
      { error: `Super Admin Authorization Failed: ${verifyRes.reason}` },
      { status: 403 }
    )
  }

  console.log(`[API:ADMIN:CREATE_USER] Super Admin authorized account creation for ${email} with role "${role}"`)
  const { data: newUser, error: createErr } = await admin.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password,
    email_confirm: true,
    user_metadata: { full_name: name.trim() },
  })

  if (createErr) return NextResponse.json({ error: createErr.message }, { status: 400 })

  // Upsert profile record (profiles schema has no updated_at column)
  const { error: profileErr } = await admin.from('profiles').upsert({
    id: newUser.user.id,
    email: email.trim().toLowerCase(),
    full_name: name.trim(),
    role,
    phone: phone?.trim() || null,
  })
  if (profileErr) {
    console.error(`[API:ADMIN:CREATE_USER_PROFILE_ERROR] Failed setting profile role for ${email}:`, profileErr.message)
    return NextResponse.json({ error: `User auth created, but profile update failed: ${profileErr.message}` }, { status: 500 })
  }

  const normalizedGateAccess = role === 'super_admin' ? 'all' : normalizeGateAccess(gateAccess)
  await setUserGateAccess(admin, newUser.user.id, normalizedGateAccess)

  sendAdminConfigAlert({
    category: 'User Management',
    action: `New Team Member Created: ${email}`,
    changedBy: guard.user.email,
    role: 'super_admin',
    details: {
      'Full Name': name.trim(),
      Email: email.trim().toLowerCase(),
      'Assigned Role': role.toUpperCase(),
      'Gate Station': getGateAccessLabel(normalizedGateAccess, role),
      Phone: phone?.trim() || '—',
      Authorization: 'Verified via Super Admin 2FA OTP',
    },
  }).catch((err) => console.error('[ALERT:ERROR]', err))

  return NextResponse.json(
    { ok: true, id: newUser.user.id, email: newUser.user.email, role, gateAccess: normalizedGateAccess },
    { status: 201 }
  )
}

/**
 * Handles GET /api/auth/me
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleAuthMe(admin, req) {
  const guard = await requireRole(['customer', 'staff', 'manager', 'super_admin'], req)
  if (guard.error)
    return NextResponse.json({ authenticated: false, error: guard.error }, { status: guard.status })

  const gateAccess =
    guard.profile.role === 'super_admin' || guard.profile.role === 'customer'
      ? 'all'
      : await getUserGateAccess(admin, guard.user.id)

  return NextResponse.json({
    authenticated: true,
    user: {
      id: guard.user.id,
      email: guard.user.email,
      role: guard.profile.role,
      full_name: guard.profile.full_name,
      gate_access: gateAccess,
    },
  })
}

/**
 * Shared response builder after credentials/session verification for staff, manager/super_admin 2FA, or customer.
 */
async function resolvePostAuthChallenge({ user, profile, cleanEmail, applyCookies }) {
  const role = profile?.role || 'customer'
  const buildResponse = (payload, status = 200) => {
    const res = NextResponse.json(payload, { status })
    if (typeof applyCookies === 'function') applyCookies(res)
    return res
  }

  // Staff logins skip OTP completely and receive a persistent portal session cookie
  if (role === 'staff') {
    const sessionToken = await create2FASessionToken({
      userId: profile?.id || user.id,
      email: profile?.email || cleanEmail,
      role: 'staff',
      otpVerified: false,
    })
    const response = buildResponse({
      requires2FA: false,
      role: 'staff',
      redirectTo: '/admin',
    })
    response.cookies.set('siddhi_2fa_session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SessionTimeoutConfig.STAFF_SESSION_COOKIE_MAX_AGE_SECONDS, // No timeout for staff
    })
    return response
  }

  if (!requiresLoginOtp(role)) {
    return buildResponse({ requires2FA: false, role, redirectTo: '/' })
  }

  const otpRes = await generateAndSendOTP({
    email: profile?.email || cleanEmail,
    phone: profile?.phone,
    purpose: 'admin_login',
    metadata: { role, full_name: profile?.full_name },
    skipPhoneLookup: true,
    scheduleBackground: after,
  })

  return buildResponse({
    requires2FA: true,
    role,
    maskedEmail: otpRes.maskedEmail,
    maskedPhone: otpRes.maskedPhone,
    expiresInSeconds: otpRes.expiresInSeconds,
    channels: otpRes.channels,
  })
}

/**
 * Handles POST /api/auth/login
 * Performs credential verification, role lookup, SSR auth cookie assignment,
 * and OTP / staff session issuance in a single server-side round trip.
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { email, password }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleAuthLogin(admin, body, req) {
  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, 'auth_login', 25, 5 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const cleanEmail = String(body?.email || '').trim().toLowerCase()
  const password = String(body?.password || '')
  if (!cleanEmail || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  const { supabase, pendingCookies } = await createSupabaseRouteClient(req)
  const [authRes, profileByEmailRes] = await Promise.all([
    supabase.auth.signInWithPassword({ email: cleanEmail, password }),
    admin
      .from('profiles')
      .select('id, email, phone, role, full_name')
      .eq('email', cleanEmail)
      .maybeSingle(),
  ])

  const user = authRes?.data?.user || null
  if (authRes?.error || !user) {
    return NextResponse.json(
      { error: authRes?.error?.message || 'Invalid login credentials' },
      { status: 401 }
    )
  }

  const profile =
    profileByEmailRes?.data?.id === user.id
      ? profileByEmailRes.data
      : profileByEmailRes?.data ||
        (
          await admin
            .from('profiles')
            .select('id, email, phone, role, full_name')
            .eq('id', user.id)
            .maybeSingle()
        ).data

  return resolvePostAuthChallenge({
    user,
    profile,
    cleanEmail,
    applyCookies: (res) => {
      for (const { name, value, options } of pendingCookies) {
        res.cookies.set(name, value, options)
      }
    },
  })
}

/**
 * Handles POST /api/auth/2fa/send
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { email }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleAuth2FaSend(admin, body, req) {
  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, '2fa_send', 10, 5 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many verification requests. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const email = String(body.email || '').trim().toLowerCase()
  if (!email) return NextResponse.json({ error: 'Email is required' }, { status: 400 })

  // Verify caller session (via Bearer token fast-path or SSR cookie) & load profile in parallel
  const authHeader = req?.headers?.get ? req.headers.get('authorization') || '' : ''
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.replace(/^Bearer\s+/i, '').trim()
    : ''

  let user = null
  let profile = null
  try {
    const [authRes, profileRes] = await Promise.all([
      bearerToken
        ? admin.auth.getUser(bearerToken)
        : createSupabaseServerClient().then((sb) => sb.auth.getUser()),
      admin
        .from('profiles')
        .select('id, email, phone, role, full_name')
        .eq('email', email)
        .maybeSingle(),
    ])
    user = authRes?.data?.user || null
    profile = profileRes?.data || null
  } catch (authErr) {
    console.warn('[API:AUTH:2FA_SESSION_CHECK_ERROR]', authErr.message)
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  if (!user || user.email?.toLowerCase() !== email) {
    console.warn(`[API:AUTH:2FA_SEND_BLOCKED] Unauthenticated 2FA request attempt for ${email} from ${clientIp}`)
    return NextResponse.json(
      { error: 'Unauthorized: Valid account sign-in required before requesting verification code' },
      { status: 401 }
    )
  }

  return resolvePostAuthChallenge({
    user,
    profile,
    cleanEmail: email,
  })
}

/**
 * Handles POST /api/auth/2fa/verify
 *
 * @param {Object} admin - Supabase admin client.
 * @param {Object} body  - { email, otpCode }.
 * @param {Request} req  - Inbound HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleAuth2FaVerify(admin, body, req) {
  const clientIp = getClientIp(req)
  const limit = checkRateLimit(clientIp, '2fa_verify', 15, 5 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Please wait ${limit.resetInSeconds}s.` },
      { status: 429 }
    )
  }

  const email = String(body.email || '').trim().toLowerCase()
  const otpCode = String(body.otpCode || '').trim()

  const verifyRes = await verifyOTP({ email, otpCode, purpose: 'admin_login' })
  if (!verifyRes.valid) {
    return NextResponse.json({ error: verifyRes.reason }, { status: 400 })
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('id, email, role')
    .eq('email', email)
    .maybeSingle()
  const sessionToken = await create2FASessionToken({
    userId: profile?.id || 'admin',
    email: profile?.email || email,
    role: profile?.role || 'manager',
    otpVerified: true,
  })

  const response = NextResponse.json({ ok: true, verified: true })
  response.cookies.set('siddhi_2fa_session', sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 12 * 60 * 60, // 12 hours
  })

  return response
}

/**
 * Handles GET /api/me
 * Returns current authenticated Supabase SSR user and their database profile.
 *
 * @param {Object} admin - Supabase admin client.
 * @returns {Promise<NextResponse>}
 */
export async function handleGetMe(admin) {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ user: null })
  const { data: profile } = await admin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()
  const gateAccess = profile ? await getUserGateAccess(admin, user.id) : 'all'
  return NextResponse.json({
    user,
    profile: profile ? { ...profile, gate_access: gateAccess } : null,
  })
}

/**
 * Handles POST /api/auth/logout
 * Clears the HTTP-only 2FA session cookie and revokes server Supabase session.
 *
 * @param {Request} [req] - Incoming HTTP request.
 * @returns {Promise<NextResponse>}
 */
export async function handleAuthLogout(req = null) {
  try {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.signOut().catch(() => {})
  } catch {}

  const response = NextResponse.json({ ok: true, message: 'Logged out' })
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')

  // Invalidate 2FA session cookie
  response.cookies.set('siddhi_2fa_session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  })

  // Invalidate all Supabase SSR token cookies
  const cookieHeader = req?.headers?.get ? req.headers.get('cookie') || '' : ''
  const cookieNames = cookieHeader
    .split(';')
    .map((c) => c.trim().split('=')[0])
    .filter(Boolean)

  for (const name of cookieNames) {
    if (name.startsWith('sb-') || name.startsWith('siddhi_')) {
      response.cookies.set(name, '', {
        path: '/',
        maxAge: 0,
        expires: new Date(0),
      })
    }
  }

  return response
}

