/**
 * @file team.model.js
 * @description Data models and role definitions for Staff & Team Access.
 */

export const MAX_SUPER_ADMINS = 2

export const TeamRoles = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  STAFF: 'staff',
  CUSTOMER: 'customer',
}

export const RoleBadges = {
  super_admin: 'bg-purple-100 text-purple-800 border-purple-200',
  admin: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  manager: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  staff: 'bg-blue-100 text-blue-800 border-blue-200',
  customer: 'bg-slate-100 text-slate-700 border-slate-200',
}

/**
 * Counts how many Owner (super_admin) accounts currently exist.
 * @param {Array<Object>} users
 * @returns {number}
 */
export function countSuperAdmins(users = []) {
  if (!Array.isArray(users)) return 0
  return users.filter((u) => u?.role === TeamRoles.SUPER_ADMIN).length
}

/**
 * Identifies the Primary Owner ID (earliest created super_admin account).
 * @param {Array<Object>} users
 * @returns {string|null}
 */
export function getPrimaryOwnerId(users = []) {
  if (!Array.isArray(users)) return null
  const primary = users
    .filter((u) => u?.role === TeamRoles.SUPER_ADMIN)
    .reduce(
      (earliest, candidate) =>
        !earliest || new Date(candidate.created_at || 0) < new Date(earliest.created_at || 0)
          ? candidate
          : earliest,
      null
    )
  return primary?.id || null
}

/**
 * Returns true when a Secondary Owner (2nd super_admin) slot is still available.
 * Maximum allowed super_admin accounts is MAX_SUPER_ADMINS (2).
 * @param {Array<Object>} users
 * @returns {boolean}
 */
export function canAddSecondaryOwner(users = []) {
  return countSuperAdmins(users) < MAX_SUPER_ADMINS
}

/**
 * Returns selectable roles for the "Add Team Member" dropdown.
 * Hides Secondary Owner (super_admin) once 2 admins already exist.
 * @param {Array<Object>} users
 * @returns {Array<{ value: string, label: string }>}
 */
export function getCreatableRoles(users = []) {
  const roles = [
    { value: TeamRoles.STAFF, label: 'Staff (QR Scanner & Bookings · No OTP)' },
    { value: TeamRoles.MANAGER, label: 'Manager (Pricing, Gate & OTP Login)' },
  ]
  if (canAddSecondaryOwner(users)) {
    roles.push({
      value: TeamRoles.SUPER_ADMIN,
      label: 'Admin / Secondary Owner (Full Access · Max 2)',
    })
  }
  return roles
}

/**
 * Determines whether the active owner can modify or remove a team table row.
 * Primary Owner is always immutable; only Primary Owner can manage Secondary Owner.
 */
export function canManageOwnerRow({ targetUser, currentUserId, rootAdminId }) {
  if (!targetUser) return false
  if (targetUser.role !== TeamRoles.SUPER_ADMIN) return true
  if (!rootAdminId || targetUser.id === rootAdminId) return false
  return Boolean(currentUserId && currentUserId === rootAdminId && targetUser.id !== currentUserId)
}

/**
 * Validates new admin invitation payload
 * @param {Object} input
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateNewAdminInput(input = {}) {
  if (!input.name || !input.name.trim()) return { valid: false, error: 'Name is required' }
  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { valid: false, error: 'Valid email is required' }
  }
  if (!input.password || input.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters' }
  }
  return { valid: true }
}
