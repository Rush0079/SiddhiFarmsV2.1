'use client'

import { useEffect, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createSupabaseBrowserClient } from '@/lib/supabase/browser'
import {
  SessionTimeoutConfig,
  isSessionExpired,
  shouldEnforceSessionTimeout,
  shouldRefreshSiteActivity,
} from './session-timeout.model'
import styles from './session-timeout.module.css'

export default function SessionTimeout() {
  const router = useRouter()
  const pathname = usePathname()
  const lastUpdateRef = useRef(Date.now())

  useEffect(() => {
    const isAdministrative = Boolean(pathname && (pathname.startsWith('/admin') || pathname.startsWith('/jarvis')))

    // On public routes, only keep an already-active non-expired manager/admin session fresh on user interaction
    if (!isAdministrative) {
      let hasActiveAdminSession = false
      try {
        const stored = localStorage.getItem(SessionTimeoutConfig.STORAGE_KEY)
        hasActiveAdminSession = shouldRefreshSiteActivity({
          isAdministrative: false,
          storedLastActive: stored,
          now: Date.now(),
        })
      } catch {}
      if (!hasActiveAdminSession) return

      const refreshOnSiteActivity = () => {
        const now = Date.now()
        if (now - lastUpdateRef.current <= SessionTimeoutConfig.WRITE_THROTTLE_MS) return
        try {
          const stored = localStorage.getItem(SessionTimeoutConfig.STORAGE_KEY)
          if (
            !shouldRefreshSiteActivity({
              isAdministrative: false,
              storedLastActive: stored,
              now,
            })
          ) {
            return
          }
          lastUpdateRef.current = now
          localStorage.setItem(SessionTimeoutConfig.STORAGE_KEY, String(now))
        } catch {}
      }

      const siteEvents = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click']
      siteEvents.forEach((e) => window.addEventListener(e, refreshOnSiteActivity, { passive: true }))
      return () => {
        siteEvents.forEach((e) => window.removeEventListener(e, refreshOnSiteActivity))
      }
    }

    let cancelled = false
    let cleanupTimeout = null
    let isTerminating = false

    const performSignOut = async () => {
      if (isTerminating || cancelled) return
      isTerminating = true

      console.warn('[SESSION:TIMEOUT] Manager/Admin inactivity threshold reached (1 min). Logging out...')

      // 1. Immediately wipe local storage and session storage
      try {
        localStorage.removeItem(SessionTimeoutConfig.STORAGE_KEY)
        Object.keys(localStorage).forEach((key) => {
          if (key.startsWith('sb-') || key.startsWith('siddhi_')) {
            try { localStorage.removeItem(key) } catch {}
          }
        })
        sessionStorage.clear()
      } catch {}

      // Expire client-side cookies
      const expireCookie = (name) => {
        document.cookie = `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; Max-Age=0; SameSite=Lax;`
      }
      expireCookie(SessionTimeoutConfig.COOKIE_NAME)
      document.cookie.split(';').forEach((c) => {
        const name = c.split('=')[0].trim()
        if (name.startsWith('sb-') || name.startsWith('siddhi_')) {
          expireCookie(name)
        }
      })

      // 2. Clear server HTTP-only 2FA session & Supabase client auth in parallel
      const supabase = createSupabaseBrowserClient()
      await Promise.allSettled([
        fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }),
        supabase?.auth?.signOut(),
      ])

      // 3. CRITICAL: Replace history state so browser Back button cannot return to /admin
      window.location.replace('/login?reason=timeout')
    }

    const startTimeoutEnforcement = () => {
      if (cancelled) return

      const updateActivity = () => {
        const now = Date.now()
        // Throttle localStorage writes
        if (now - lastUpdateRef.current > SessionTimeoutConfig.WRITE_THROTTLE_MS) {
          lastUpdateRef.current = now
          try {
            localStorage.setItem(SessionTimeoutConfig.STORAGE_KEY, String(now))
          } catch {}
        }
      }

      const checkInactivity = () => {
        let lastActive = lastUpdateRef.current
        try {
          const stored = localStorage.getItem(SessionTimeoutConfig.STORAGE_KEY)
          if (stored) lastActive = Math.max(lastActive, Number(stored) || 0)
        } catch {}

        if (isSessionExpired(lastActive, Date.now(), SessionTimeoutConfig.INACTIVITY_TIMEOUT_MS)) {
          performSignOut()
        }
      }

      // Check if prior session stored in localStorage is already expired on mount
      try {
        const stored = localStorage.getItem(SessionTimeoutConfig.STORAGE_KEY)
        const lastActive = stored ? Number(stored) || 0 : 0
        if (lastActive > 0 && isSessionExpired(lastActive, Date.now(), SessionTimeoutConfig.INACTIVITY_TIMEOUT_MS)) {
          performSignOut()
          return
        }
      } catch {}

      // Initialize activity on mount
      lastUpdateRef.current = Date.now()
      try {
        localStorage.setItem(SessionTimeoutConfig.STORAGE_KEY, String(Date.now()))
      } catch {}

      // Activity event listeners
      const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click']
      events.forEach(e => window.addEventListener(e, updateActivity, { passive: true }))

      // Heartbeat check interval
      const interval = setInterval(checkInactivity, SessionTimeoutConfig.HEARTBEAT_INTERVAL_MS)

      // Visibility / Tab focus check (triggers instantly when user switches back to tab)
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          checkInactivity()
        }
      }
      document.addEventListener('visibilitychange', handleVisibilityChange)
      window.addEventListener('focus', checkInactivity)

      // bfcache restoration check (when user navigates back/forward)
      const handlePageShow = (e) => {
        if (e.persisted) {
          checkInactivity()
        }
      }
      window.addEventListener('pageshow', handlePageShow)

      cleanupTimeout = () => {
        clearInterval(interval)
        events.forEach(e => window.removeEventListener(e, updateActivity))
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        window.removeEventListener('focus', checkInactivity)
        window.removeEventListener('pageshow', handlePageShow)
      }
    }

    // Verify authoritative server role before activating timeout: staff never time out
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const role = data?.user?.role
        if (shouldEnforceSessionTimeout(role)) {
          startTimeoutEnforcement()
        } else if (role) {
          try {
            localStorage.removeItem(SessionTimeoutConfig.STORAGE_KEY)
          } catch {}
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
      cleanupTimeout?.()
    }
  }, [pathname, router])

  return <span className={styles.hiddenSentinel} aria-hidden="true" />
}
