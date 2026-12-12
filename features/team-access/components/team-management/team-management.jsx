'use client'

import React from 'react'
import { Plus, Users, ShieldCheck, Trash2, Loader2 } from 'lucide-react'
import { TeamManagementDefaults } from './team-management.model'
import {
  MAX_SUPER_ADMINS,
  countSuperAdmins,
  canAddSecondaryOwner,
  getCreatableRoles,
  canManageOwnerRow,
} from '../../models/team.model'
import { STAFF_GATE_OPTIONS } from '@/features/waterpark-pass'
import styles from './team-management.module.css'

export default function TeamManagement({
  customers = [],
  rootAdminId,
  currentUserId,
  newAdmin = { name: '', email: '', password: '', role: 'staff', gateAccess: 'all' },
  setNewAdmin,
  creatingAdmin = false,
  onInitiateUser,
  onChangeRole,
  onChangeGateAccess,
  onRemoveRole,
  onDeleteUser,
}) {
  const ownerCount = countSuperAdmins(customers)
  const secondarySlotOpen = canAddSecondaryOwner(customers)
  const creatableRoles = getCreatableRoles(customers)
  const selectedRole = creatableRoles.some((opt) => opt.value === newAdmin.role)
    ? newAdmin.role
    : 'staff'
  const isAddingOwner = selectedRole === 'super_admin'

  return (
    <div className={styles.teamContainer}>
      {/* ─── Add Staff, Manager or Secondary Owner Form ─────────────────── */}
      <section className={styles.cardSection}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plus size={18} className="text-[#173d35]" />
            <p className="eyebrow">{TeamManagementDefaults.SUBTITLE}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
              secondarySlotOpen
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-purple-50 text-purple-800 border border-purple-200'
            }`}
          >
            {secondarySlotOpen
              ? `Owner Slot Available (${ownerCount}/${MAX_SUPER_ADMINS} Admins)`
              : `Admin Limit Reached (${ownerCount}/${MAX_SUPER_ADMINS} Owners Active)`}
          </span>
        </div>
        <h2 className="mt-2 font-serif text-2xl text-[#173d35]">{TeamManagementDefaults.CREATE_FORM_TITLE}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {secondarySlotOpen
            ? 'Provision Staff (direct password login), Manager (OTP 2FA login), or up to 1 Secondary Owner under Add Team Member.'
            : 'Provision Staff (direct password login) or Manager (OTP 2FA login). Maximum of 2 Admin owners reached — Admin role removed from dropdown.'}
        </p>

        <form onSubmit={onInitiateUser} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="text-xs font-semibold text-slate-700">
            Full Name *
            <input
              type="text"
              required
              placeholder="e.g. John Doe"
              value={newAdmin.name}
              onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35] outline-none"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Email Address *
            <input
              type="email"
              required
              placeholder="staff@siddhifarm.com"
              value={newAdmin.email}
              onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35] outline-none"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Password (10+ chars) *
            <input
              type="password"
              required
              minLength={10}
              placeholder="e.g. Secret@2026!"
              value={newAdmin.password}
              onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35] outline-none"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Role *
            <select
              value={selectedRole}
              onChange={(e) => {
                const nextRole = e.target.value
                setNewAdmin({
                  ...newAdmin,
                  role: nextRole,
                  gateAccess: nextRole === 'super_admin' ? 'all' : newAdmin.gateAccess || 'all',
                })
              }}
              className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35] outline-none"
            >
              {creatableRoles.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Gate / Station *
            <select
              disabled={isAddingOwner}
              value={isAddingOwner ? 'all' : newAdmin.gateAccess || 'all'}
              onChange={(e) => setNewAdmin({ ...newAdmin, gateAccess: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] px-3 py-2 text-sm text-[#173d35] outline-none disabled:opacity-60"
            >
              {STAFF_GATE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={creatingAdmin}
              className="flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#173d35] px-4 font-semibold text-white shadow-sm hover:bg-[#1f4e44] disabled:opacity-50 transition cursor-pointer"
            >
              {creatingAdmin ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Plus size={16} />
              )}
              {creatingAdmin ? 'Sending OTP…' : 'Add Team Member'}
            </button>
          </div>
        </form>
      </section>

      {/* ─── Registered Users & Access Permissions Table ───────────────── */}
      <section className={styles.cardSection}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users size={18} className="text-[#173d35]" />
              <p className="eyebrow">Team &amp; Customers</p>
            </div>
            <h2 className="mt-2 font-serif text-2xl text-[#173d35]">{TeamManagementDefaults.TITLE}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage permissions, promote team members, or delete accounts.
            </p>
          </div>
          <span className="rounded-full bg-[#eef4ec] px-3 py-1 text-xs font-medium text-[#173d35]">
            {customers.length} total users
          </span>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="border-b border-[#e5ebe1] text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="pb-3 font-semibold">User</th>
                <th className="pb-3 font-semibold">Email</th>
                <th className="pb-3 font-semibold">Phone</th>
                <th className="pb-3 font-semibold">Role</th>
                <th className="pb-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2eb]">
              {customers.map((user) => {
                const isRoot = user.id === rootAdminId
                const isSuperAdmin = user.role === 'super_admin'
                const canManageThisRow = canManageOwnerRow({
                  targetUser: user,
                  currentUserId,
                  rootAdminId,
                })

                return (
                  <tr
                    className="transition-colors hover:bg-[#fbfcfb]"
                    key={user.id}
                  >
                    <td className="py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#173d35]/10 text-xs font-bold text-[#173d35]">
                          {(user.full_name || user.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <span>{user.full_name || '—'}</span>
                      </div>
                    </td>
                    <td className="py-3 text-slate-600 font-mono text-xs">{user.email}</td>
                    <td className="py-3 text-slate-500">{user.phone || '—'}</td>
                    <td className="py-3">
                      {isSuperAdmin ? (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg ${
                            isRoot
                              ? 'text-[#173d35] bg-[#eef4ec]'
                              : 'text-purple-800 bg-purple-50 border border-purple-200'
                          }`}
                        >
                          <ShieldCheck size={13} className={isRoot ? 'text-[#315d4c]' : 'text-purple-700'} />{' '}
                          {isRoot ? 'Primary Owner (Super Admin)' : 'Secondary Owner (Admin)'}
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            className="m-0 w-auto rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 text-xs font-medium text-slate-800"
                            value={user.role}
                            onChange={(e) => onChangeRole(user.id, e.target.value)}
                          >
                            <option value="customer">Customer</option>
                            <option value="staff">Staff</option>
                            <option value="manager">Manager</option>
                          </select>
                          {user.role !== 'customer' && onChangeGateAccess && (
                            <select
                              aria-label="Gate station permission"
                              className="m-0 w-auto rounded-lg border border-emerald-200 bg-emerald-50/70 py-1.5 pl-2.5 pr-8 text-xs font-semibold text-[#173d35]"
                              value={user.gate_access || 'all'}
                              onChange={(e) => onChangeGateAccess(user.id, e.target.value)}
                            >
                              {STAFF_GATE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {isRoot || (isSuperAdmin && !canManageThisRow) ? (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-md ${
                            isRoot
                              ? 'text-amber-700 bg-amber-50'
                              : 'text-purple-700 bg-purple-50'
                          }`}
                          title={
                            isRoot
                              ? 'The primary super admin account cannot be modified'
                              : 'Only the Primary Owner can manage the Secondary Owner account'
                          }
                        >
                          <ShieldCheck size={13} /> {isRoot ? 'Primary Owner' : 'Secondary Owner'}
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {user.role !== 'customer' && (
                            <button
                              onClick={() => onRemoveRole(user.id)}
                              title="Demote back to regular customer"
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 transition cursor-pointer"
                            >
                              Demote
                            </button>
                          )}
                          <button
                            onClick={() =>
                              onDeleteUser(user.id, user.full_name || user.email)
                            }
                            title="Permanently delete user account"
                            className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 hover:text-red-700 transition cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
