import { NextResponse } from 'next/server'
import { verify2FASessionToken } from '@/lib/auth-session'

function hasSupabaseAuthCookie(request) {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-') && cookie.name.includes('-auth-token') && Boolean(cookie.value))
}

function createRedirect(request, pathname, reason = null) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  if (reason) {
    if (reason === 'unauthorized') {
      url.searchParams.set('error', reason)
    } else {
      url.searchParams.set('next', request.nextUrl.pathname)
      if (reason !== 'login') url.searchParams.set('reason', reason)
    }
  }
  const res = NextResponse.redirect(url)
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0')
  res.headers.set('Pragma', 'no-cache')
  res.headers.set('Expires', '0')
  return res
}

export async function middleware(request) {
  const { pathname } = request.nextUrl
  const response = NextResponse.next({ request })

  // Security Headers for all requests
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  const isAdminPath = pathname.startsWith('/admin')
  const isJarvisPath = pathname.startsWith('/jarvis')

  // Only guard /admin and /jarvis routes
  if (!isAdminPath && !isJarvisPath) return response

  // Strict anti-caching headers for administrative routes to defeat bfcache / back-navigation
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0')
  response.headers.set('Pragma', 'no-cache')
  response.headers.set('Expires', '0')

  // Verify HMAC-signed 2FA session & Supabase auth cookie locally (<1ms, zero blocking remote RTTs).
  // Live DB role & JWT signature checks are enforced by API requireRole() on every bootstrap/action.
  const twoFACookie = request.cookies.get('siddhi_2fa_session')?.value
  const sessionValid = await verify2FASessionToken(twoFACookie)

  if (!sessionValid || !sessionValid.userId || !hasSupabaseAuthCookie(request)) {
    return createRedirect(request, '/login', 'login')
  }

  const role = sessionValid.role || 'customer'
  const isStaffOrAdmin = ['staff', 'manager', 'super_admin'].includes(role)

  if (!isStaffOrAdmin || (isJarvisPath && role !== 'super_admin')) {
    return createRedirect(request, '/', 'unauthorized')
  }

  // Managers and Super Admins MUST have an OTP-verified session; only Staff may sign in without OTP
  const requiresOtpVerified = role === 'manager' || role === 'super_admin'
  if (requiresOtpVerified && sessionValid.otpVerified === false) {
    return createRedirect(request, '/login', '2fa_required')
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/jarvis/:path*'],
}
