/**
 * @file auth.service.js
 * @description Authentication service managing credentials verification, OTP requests, and session creation.
 */

import { createSupabaseBrowserClient } from '@/lib/supabase/browser'

export class AuthService {
  /**
   * Authenticates email/password and runs role/OTP or staff-session issuance in 1 round trip.
   * @param {{ email: string, password: string }} credentials
   */
  static async signInWithCredentials({ email, password }) {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        return { success: false, error: data.error || 'Invalid login credentials' }
      }
      return {
        success: true,
        requires2FA: data.requires2FA,
        role: data.role,
        redirectTo: data.redirectTo,
        maskedEmail: data.maskedEmail,
        maskedPhone: data.maskedPhone,
      }
    } catch (err) {
      console.error('[AUTH:SERVICE:LOGIN_FAIL]', err)
      return { success: false, error: 'Network connection issue. Please try again.' }
    }
  }

  /**
   * Verify email and password via Supabase Auth
   * @param {Object} credentials
   * @param {string} credentials.email
   * @param {string} credentials.password
   * @returns {Promise<{ success: boolean, user?: Object, error?: string }>}
   */
  static async verifyCredentials({ email, password }) {
    try {
      console.log(`[AUTH:SERVICE:VERIFY] Authenticating ${email}`)
      const supabase = createSupabaseBrowserClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })

      if (error) {
        return { success: false, error: error.message }
      }

      return { success: true, user: data.user, session: data.session }
    } catch (err) {
      console.error('[AUTH:SERVICE:ERROR]', err)
      return { success: false, error: err.message || 'Authentication failed' }
    }
  }

  /**
   * Request 2FA OTP or staff session activation for a verified user
   * @param {Object} payload
   * @param {string} payload.email
   * @param {string} [payload.accessToken]
   * @returns {Promise<{ success: boolean, requires2FA?: boolean, role?: string, redirectTo?: string, maskedEmail?: string, maskedPhone?: string, error?: string }>}
   */
  static async requestTwoFactorOtp({ email, accessToken }) {
    try {
      console.log(`[AUTH:SERVICE:OTP_REQUEST] Requesting 2FA OTP for ${email}`)
      const headers = { 'Content-Type': 'application/json' }
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`
      }
      const res = await fetch('/api/auth/2fa/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })

      const data = await res.json()
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to dispatch 2FA OTP' }
      }

      return {
        success: true,
        requires2FA: data.requires2FA,
        role: data.role,
        redirectTo: data.redirectTo,
        maskedEmail: data.maskedEmail,
        maskedPhone: data.maskedPhone,
      }
    } catch (err) {
      console.error('[AUTH:SERVICE:OTP_REQUEST_FAIL]', err)
      return { success: false, error: 'Network error communicating with OTP service' }
    }
  }

  /**
   * Verify 2FA OTP code
   * @param {Object} payload
   * @param {string} payload.email
   * @param {string} payload.otpCode
   * @returns {Promise<{ success: boolean, error?: string }>}
   */
  static async verifyTwoFactorOtp({ email, otpCode }) {
    try {
      console.log(`[AUTH:SERVICE:OTP_VERIFY] Verifying OTP for ${email}`)
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otpCode: otpCode.trim(),
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.ok) {
        return { success: false, error: data.error || 'Invalid OTP code' }
      }

      return { success: true }
    } catch (err) {
      console.error('[AUTH:SERVICE:OTP_VERIFY_FAIL]', err)
      return { success: false, error: 'Verification error' }
    }
  }

  /**
   * Sign out user and clean session tokens
   */
  static async signOut() {
    try {
      const supabase = createSupabaseBrowserClient()
      await supabase.auth.signOut().catch(() => {})
      document.cookie = 'siddhi_2fa_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; Max-Age=0; SameSite=Lax;'
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }
}
