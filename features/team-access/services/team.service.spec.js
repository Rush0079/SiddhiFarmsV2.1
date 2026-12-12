/**
 * @file team.service.spec.js
 * @description Unit test suite for Team models, roles, and validation.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  MAX_SUPER_ADMINS,
  TeamRoles,
  RoleBadges,
  validateNewAdminInput,
  countSuperAdmins,
  getPrimaryOwnerId,
  canAddSecondaryOwner,
  getCreatableRoles,
  canManageOwnerRow,
} from '../models/team.model.js'

describe('Team Feature Model Suite', () => {
  test('TeamRoles defines complete hierarchy and MAX_SUPER_ADMINS is 2', () => {
    assert.strictEqual(MAX_SUPER_ADMINS, 2)
    assert.strictEqual(TeamRoles.SUPER_ADMIN, 'super_admin')
    assert.strictEqual(TeamRoles.ADMIN, 'admin')
    assert.strictEqual(TeamRoles.MANAGER, 'manager')
    assert.strictEqual(TeamRoles.STAFF, 'staff')
    assert.strictEqual(TeamRoles.CUSTOMER, 'customer')
  })

  test('Secondary owner slot is available with 1 owner and removed from Role dropdown after 2 owners', () => {
    const oneOwner = [
      { id: 'u1', role: 'super_admin', created_at: '2026-01-01T00:00:00Z' },
      { id: 'u2', role: 'manager', created_at: '2026-02-01T00:00:00Z' },
      { id: 'u3', role: 'staff', created_at: '2026-03-01T00:00:00Z' },
    ]
    assert.strictEqual(countSuperAdmins(oneOwner), 1)
    assert.strictEqual(canAddSecondaryOwner(oneOwner), true)
    assert.strictEqual(getPrimaryOwnerId(oneOwner), 'u1')
    assert.strictEqual(
      getCreatableRoles(oneOwner).some((r) => r.value === 'super_admin'),
      true
    )

    const twoOwners = [
      ...oneOwner,
      { id: 'u4', role: 'super_admin', created_at: '2026-04-01T00:00:00Z' },
    ]
    assert.strictEqual(countSuperAdmins(twoOwners), 2)
    assert.strictEqual(canAddSecondaryOwner(twoOwners), false)
    assert.strictEqual(getPrimaryOwnerId(twoOwners), 'u1')
    const rolesAfterTwo = getCreatableRoles(twoOwners)
    assert.strictEqual(
      rolesAfterTwo.some((r) => r.value === 'super_admin'),
      false
    )
    assert.deepStrictEqual(
      rolesAfterTwo.map((r) => r.value),
      ['staff', 'manager']
    )
  })

  test('Primary Owner cannot be modified, while only Primary Owner can manage Secondary Owner', () => {
    const primary = { id: 'u1', role: 'super_admin' }
    const secondary = { id: 'u4', role: 'super_admin' }
    const staffUser = { id: 'u3', role: 'staff' }

    assert.strictEqual(
      canManageOwnerRow({ targetUser: primary, currentUserId: 'u1', rootAdminId: 'u1' }),
      false
    )
    assert.strictEqual(
      canManageOwnerRow({ targetUser: primary, currentUserId: 'u4', rootAdminId: 'u1' }),
      false
    )
    assert.strictEqual(
      canManageOwnerRow({ targetUser: secondary, currentUserId: 'u1', rootAdminId: 'u1' }),
      true
    )
    assert.strictEqual(
      canManageOwnerRow({ targetUser: secondary, currentUserId: 'u4', rootAdminId: 'u1' }),
      false
    )
    assert.strictEqual(
      canManageOwnerRow({ targetUser: staffUser, currentUserId: 'u4', rootAdminId: 'u1' }),
      true
    )
  })

  test('validateNewAdminInput enforces valid name, email, and password length', () => {
    const invalidEmail = validateNewAdminInput({ name: 'Staff User', email: 'invalid', password: 'password123' })
    assert.strictEqual(invalidEmail.valid, false)

    const shortPassword = validateNewAdminInput({ name: 'Staff User', email: 'staff@siddhi.com', password: '123' })
    assert.strictEqual(shortPassword.valid, false)

    const valid = validateNewAdminInput({ name: 'Staff User', email: 'staff@siddhi.com', password: 'password123' })
    assert.strictEqual(valid.valid, true)
  })

  test('RoleBadges has styling for each role', () => {
    assert.ok(RoleBadges.super_admin.includes('purple'))
    assert.ok(RoleBadges.admin.includes('emerald'))
  })
})
