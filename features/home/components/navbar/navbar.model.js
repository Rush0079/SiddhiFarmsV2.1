/**
 * @file features/home/components/navbar/navbar.model.js
 * @description Navigation link configs and staff role checks.
 */

import { NAV_LINKS } from '../../../../lib/helpers/formatting.js';

export const STAFF_ROLES = ['staff', 'manager', 'super_admin'];

export function isStaffRole(role) {
  return STAFF_ROLES.includes(role);
}

/**
 * Returns the portal destination & label tailored to the logged-in role.
 * Staff accounts see "Staff Portal" (landing on QR Scanner); managers & owners see "Admin".
 */
export function getPortalLinkMeta(role) {
  if (!isStaffRole(role)) return null;
  if (role === 'staff') {
    return { href: '/admin', label: 'Staff Portal' };
  }
  return { href: '/admin', label: 'Admin' };
}

export function getNavLinks() {
  return NAV_LINKS;
}
