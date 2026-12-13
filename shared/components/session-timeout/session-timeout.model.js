/**
 * @file session-timeout.model.js
 * @description Inactivity constants and session management model.
 */

export const SessionTimeoutConfig = {
  INACTIVITY_TIMEOUT_MS: 60 * 1000, // 1 minute of administrative inactivity
  STORAGE_KEY: 'siddhi_admin_last_active',
  HEARTBEAT_INTERVAL_MS: 1000, // Check every 1 second
  WRITE_THROTTLE_MS: 1000,
  COOKIE_NAME: 'siddhi_2fa_session',
  STAFF_SESSION_COOKIE_MAX_AGE_SECONDS: 365 * 24 * 60 * 60, // 1 year persistent staff login
}

/**
 * Only Managers and Super Admins (Owners) have automatic session timeouts.
 * Staff accounts stay logged in without inactivity or session expiration timeouts.
 * @param {string} role
 * @returns {boolean}
 */
export function shouldEnforceSessionTimeout(role) {
  const normalized = String(role || '').trim().toLowerCase()
  return normalized === 'manager' || normalized === 'super_admin'
}

/**
 * Checks if inactivity duration exceeded threshold
 * @param {number} lastActiveTime
 * @param {number} currentTime
 * @param {number} timeoutMs
 * @returns {boolean}
 */
export function isSessionExpired(lastActiveTime, currentTime = Date.now(), timeoutMs = SessionTimeoutConfig.INACTIVITY_TIMEOUT_MS) {
  if (!lastActiveTime || lastActiveTime <= 0) return false
  return (currentTime - lastActiveTime) >= timeoutMs
}

/**
 * Keeps an active admin session alive while actively interacting with the main website
 * in the same browser session, without resurrecting already-expired sessions.
 */
export function shouldRefreshSiteActivity({
  isAdministrative,
  storedLastActive,
  now = Date.now(),
  timeoutMs = SessionTimeoutConfig.INACTIVITY_TIMEOUT_MS,
}) {
  if (isAdministrative) return true
  const numeric = Number(storedLastActive || 0)
  if (!numeric || numeric <= 0) return false
  return !isSessionExpired(numeric, now, timeoutMs)
}
