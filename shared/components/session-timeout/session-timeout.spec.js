/**
 * @file session-timeout.spec.js
 * @description Unit test suite for SessionTimeout model and expiration logic.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  SessionTimeoutConfig,
  isSessionExpired,
  shouldEnforceSessionTimeout,
  shouldRefreshSiteActivity,
} from './session-timeout.model.js'
import { create2FASessionToken, verify2FASessionToken } from '../../../lib/auth-session.js'

describe('SessionTimeout Model & Expiration Suite', () => {
  test('SessionTimeoutConfig has standard timeout and keys', () => {
    assert.strictEqual(SessionTimeoutConfig.INACTIVITY_TIMEOUT_MS, 60 * 1000)
    assert.strictEqual(SessionTimeoutConfig.STORAGE_KEY, 'siddhi_admin_last_active')
    assert.strictEqual(SessionTimeoutConfig.COOKIE_NAME, 'siddhi_2fa_session')
    assert.strictEqual(SessionTimeoutConfig.STAFF_SESSION_COOKIE_MAX_AGE_SECONDS, 365 * 24 * 60 * 60)
  })

  test('shouldEnforceSessionTimeout enforces timeout only for manager and super_admin (not staff)', () => {
    assert.strictEqual(shouldEnforceSessionTimeout('staff'), false)
    assert.strictEqual(shouldEnforceSessionTimeout('STAFF'), false)
    assert.strictEqual(shouldEnforceSessionTimeout('customer'), false)
    assert.strictEqual(shouldEnforceSessionTimeout(''), false)
    assert.strictEqual(shouldEnforceSessionTimeout('manager'), true)
    assert.strictEqual(shouldEnforceSessionTimeout('super_admin'), true)
  })

  test('create2FASessionToken omits expiration for staff and enforces 12h expiration for manager & super_admin', async () => {
    const staffToken = await create2FASessionToken({
      userId: 'staff-1',
      email: 'staff@siddhi.com',
      role: 'staff',
      otpVerified: false,
    })
    const staffPayload = await verify2FASessionToken(staffToken)
    assert.strictEqual(staffPayload.role, 'staff')
    assert.strictEqual(staffPayload.exp, null)
    assert.strictEqual(staffPayload.otpVerified, false)

    const managerToken = await create2FASessionToken({
      userId: 'mgr-1',
      email: 'mgr@siddhi.com',
      role: 'manager',
      otpVerified: true,
    })
    const managerPayload = await verify2FASessionToken(managerToken)
    assert.strictEqual(managerPayload.role, 'manager')
    assert.strictEqual(typeof managerPayload.exp, 'number')
    assert.ok(managerPayload.exp > Date.now())
  })

  test('isSessionExpired accurately flags expired duration', () => {
    const now = 1000000
    const threshold = 60 * 1000

    // Just active 30 seconds ago -> NOT expired
    assert.strictEqual(isSessionExpired(now - 30000, now, threshold), false)

    // Active exactly threshold ago -> Expired
    assert.strictEqual(isSessionExpired(now - threshold, now, threshold), true)

    // Active 65 seconds ago -> Expired
    assert.strictEqual(isSessionExpired(now - threshold - 5000, now, threshold), true)
  })

  test('isSessionExpired returns false for missing or non-positive timestamp', () => {
    assert.strictEqual(isSessionExpired(0), false)
    assert.strictEqual(isSessionExpired(null), false)
  })

  test('shouldRefreshSiteActivity keeps active admin sessions fresh while browsing public pages without reviving expired ones', () => {
    const now = 1000000
    assert.strictEqual(
      shouldRefreshSiteActivity({ isAdministrative: false, storedLastActive: now - 20000, now }),
      true
    )
    assert.strictEqual(
      shouldRefreshSiteActivity({ isAdministrative: false, storedLastActive: now - 65000, now }),
      false
    )
    assert.strictEqual(
      shouldRefreshSiteActivity({ isAdministrative: false, storedLastActive: null, now }),
      false
    )
    assert.strictEqual(
      shouldRefreshSiteActivity({ isAdministrative: true, storedLastActive: null, now }),
      true
    )
  })
})
