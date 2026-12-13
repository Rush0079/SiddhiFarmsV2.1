import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isStaffRole, getNavLinks, getPortalLinkMeta, STAFF_ROLES } from './navbar.model.js';

describe('Navbar Component Suite', () => {
  it('STAFF_ROLES includes staff, manager, super_admin', () => {
    assert.ok(isStaffRole('staff'));
    assert.ok(isStaffRole('manager'));
    assert.ok(isStaffRole('super_admin'));
    assert.equal(isStaffRole('guest'), false);
  });

  it('getPortalLinkMeta returns Staff Portal for staff and Admin for manager/super_admin', () => {
    assert.deepEqual(getPortalLinkMeta('staff'), { href: '/admin', label: 'Staff Portal' });
    assert.deepEqual(getPortalLinkMeta('manager'), { href: '/admin', label: 'Admin' });
    assert.deepEqual(getPortalLinkMeta('super_admin'), { href: '/admin', label: 'Admin' });
    assert.equal(getPortalLinkMeta('customer'), null);
  });

  it('getNavLinks returns navigation items', () => {
    const links = getNavLinks();
    assert.ok(links.length > 0);
  });
});
