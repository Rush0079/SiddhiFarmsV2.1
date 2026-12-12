import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { verify2FASessionToken } from '@/lib/auth-session'

const DEFAULT_URL = 'https://qkfdyrrotwnskojsxnwj.supabase.co'
const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFrZmR5cnJvdHduc2tvanN4bndqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY2ODQyOTksImV4cCI6MjEwMjI2MDI5OX0.6J-CV8EfDGbtKgO1VheiKKUE5GcjGaMDubVEwM4mz7I'

export async function middleware(request) {
  const { pathname } = request.nextUrl
  let response = NextResponse.next({ request })

  // Security Headers for all requests
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  const isAdminPath = pathname.startsWith('/admin')
  const isJarvisPath = pathname.startsWith('/jarvis')

  // Only guard /admin and /jarvis routes
  if (!isAdminPath && !isJarvisPath) return response

  // Set strict anti-caching headers for administrative routes to defeat bfcache / back-navigation
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0')
  response.headers.set('Pragma', 'no-cache')
  response.headers.set('Expires', '0')

  const createRedirect = (url) => {
    const res = NextResponse.redirect(url)
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
    res.headers.set('Pragma', 'no-cache')
    res.headers.set('Expires', '0')
    return res
  }

  // Fast local check first: avoid 2 Supabase round-trips when 2FA cookie is absent/invalid
  const twoFACookie = request.cookies.get('siddhi_2fa_session')?.value
  const sessionValid = await verify2FASessionToken(twoFACookie)

  if (!sessionValid || !sessionValid.userId) {
    console.warn(`[MIDDLEWARE:2FA_REQUIRED] Access blocked to ${pathname} - Missing/invalid 2FA cookie`)
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return createRedirect(url)
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Verify auth session and role in parallel to cut cross-region latency in half
  const [userRes, profileRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('profiles').select('role').eq('id', sessionValid.userId).single(),
  ])
  const user = userRes?.data?.user || null

  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    return createRedirect(url)
  }

  if (sessionValid.userId !== user.id) {
    console.warn(`[MIDDLEWARE:2FA_MISMATCH] Access blocked to ${pathname} for ${user.email}`)
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    url.searchParams.set('reason', '2fa_required')
    return createRedirect(url)
  }

  const role = profileRes?.data?.role || 'customer'
  const isStaffOrAdmin = ['staff', 'manager', 'super_admin'].includes(role)

  if (!isStaffOrAdmin || (isJarvisPath && role !== 'super_admin')) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.searchParams.set('error', 'unauthorized')
    return createRedirect(url)
  }

  // Managers and Super Admins MUST have an OTP-verified session; only Staff may sign in without OTP
  const requiresOtpVerified = role === 'manager' || role === 'super_admin'
  if (requiresOtpVerified && sessionValid.otpVerified === false) {
    console.warn(`[MIDDLEWARE:OTP_REQUIRED] Role ${role} attempted access with password-only session`)
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', pathname)
    url.searchParams.set('reason', '2fa_required')
    return createRedirect(url)
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/jarvis/:path*'],
}
