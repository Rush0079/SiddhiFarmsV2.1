'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowUpRight, Clock, LogOut, Menu, QrCode, ShieldCheck, User, Waves, X, Zap } from 'lucide-react'
import SiddhiLogo from '@/components/siddhi-logo'
import { getNavLinks, getPortalLinkMeta, isStaffRole } from './navbar.model'
import styles from './navbar.module.css'

export default function Navbar({
  user,
  profile,
  flashSale,
  saleTimeRemaining,
  onBookingOpen,
  onWaterParkBookingOpen,
  onSignOut,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navLinks = getNavLinks()
  const isStaff = profile && isStaffRole(profile.role)
  const portalMeta = getPortalLinkMeta(profile?.role)

  return (
    <header className={styles.navbarHeader}>
      {/* ─── Flash Sale Announcement Bar ──────────────────────────────────── */}
      {flashSale && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className={styles.flashBanner}
        >
          <div className="container relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-bold tracking-wide">
              <motion.span
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                className="rounded-full bg-gradient-to-r from-[#d5b36a] to-[#c79d48] px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black uppercase text-[#0d2a23] shadow-xs flex items-center gap-1 shrink-0"
              >
                <Zap size={12} className="fill-[#0d2a23] text-[#0d2a23]" />
                {flashSale.badgeText || '⚡ FLASH SALE'}
              </motion.span>
              <span className="text-[#f7ebd0] font-bold text-xs sm:text-sm">
                {flashSale.name || 'Special Promotional Offer'}:
              </span>
              <span className="text-white/85 font-medium text-xs">
                {flashSale.bannerMessage || (flashSale.discountType === 'percentage' ? `Get ${flashSale.discountValue}% OFF across stays!` : `Get ₹${flashSale.discountValue} OFF across stays!`)}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 ml-auto sm:ml-0">
              {saleTimeRemaining && (
                <div className="flex items-center gap-1 rounded-lg bg-black/30 border border-[#d5b36a]/30 px-2 py-0.5 font-mono text-[11px] sm:text-xs font-bold text-[#f7ebd0]">
                  <Clock size={12} />
                  <span>{saleTimeRemaining}</span>
                </div>
              )}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onBookingOpen}
                className="rounded-full bg-gradient-to-r from-[#d5b36a] via-[#f3dfa8] to-[#c79d48] px-3.5 py-1 text-[11px] sm:text-xs font-extrabold text-[#0d2a23] hover:brightness-110 transition shadow-sm cursor-pointer shrink-0"
              >
                Book Now →
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}

      {/* ─── Main Navigation Bar ─────────────────────────────────────────── */}
      <nav className="container">
        <div className={styles.navRow}>
          {/* Logo */}
          <motion.a
            href="#top"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="group block transition"
          >
            <SiddhiLogo variant="nav" />
          </motion.a>

          {/* Desktop Navigation Links */}
          <div className="hidden items-center gap-1 text-sm font-medium text-white/85 xl:flex">
            {navLinks.map(([href, label]) => (
              <motion.a
                key={href}
                href={href}
                whileHover={{ y: -1, backgroundColor: 'rgba(255, 255, 255, 0.12)' }}
                whileTap={{ scale: 0.95 }}
                className="rounded-full px-3 py-1.5 text-white/85 transition-colors duration-200 hover:text-white whitespace-nowrap"
              >
                {label}
              </motion.a>
            ))}
          </div>

          {/* Desktop Auth Controls & CTAs */}
          <div className="hidden items-center gap-2 xl:flex">
            {user ? (
              <>
                {portalMeta && (
                  <Link
                    href={portalMeta.href}
                    prefetch
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#f6bd50]/70 bg-[#f6bd50] px-3.5 py-1.5 text-xs font-bold text-[#173d35] shadow-md hover:bg-[#ffd075] transition-all whitespace-nowrap"
                  >
                    {profile?.role === 'staff' ? <QrCode size={13} /> : <ShieldCheck size={13} />}
                    {portalMeta.label}
                  </Link>
                )}
                <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white max-w-[140px] truncate"><User size={13} className="shrink-0" /> <span className="truncate">{profile?.full_name || user.email}</span></span>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={onSignOut}
                  className="rounded-full border border-white/25 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer whitespace-nowrap"
                >
                  <LogOut size={13} className="mr-1 inline" /> Sign out
                </motion.button>
              </>
            ) : (
              <motion.a
                whileHover={{ scale: 1.05, y: -1 }}
                whileTap={{ scale: 0.95 }}
                href="/login"
                className="rounded-full border border-white/25 px-3.5 py-1.5 text-xs text-white/85 hover:bg-white/10 hover:border-white/40 transition-all shadow-xs whitespace-nowrap"
              >
                Staff / Sign in
              </motion.a>
            )}
            <motion.button
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.96 }}
              className="button-light shimmer-button inline-flex items-center gap-1.5 rounded-full bg-white text-[#173d35] px-4 py-2 text-xs font-bold shadow-lg hover:bg-[#f3f5ef] hover:shadow-xl transition-all cursor-pointer whitespace-nowrap"
              onClick={onBookingOpen}
            >
              Resort &amp; Event Bookings <ArrowUpRight size={15} />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.96 }}
              className="shimmer-button inline-flex items-center gap-1.5 rounded-full border border-[#f6bd50]/60 bg-[#173d35]/90 text-[#f7ebd0] px-4 py-2 text-xs font-bold shadow-lg hover:bg-[#21554a] hover:border-[#f6bd50] transition-all cursor-pointer whitespace-nowrap"
              onClick={onWaterParkBookingOpen}
            >
              <Waves size={14} className="text-[#f6bd50]" /> Water Park Bookings <ArrowUpRight size={15} />
            </motion.button>
          </div>

          {/* Mobile / Tablet Menu Toggle */}
          <motion.button
            whileTap={{ scale: 0.92 }}
            className="rounded-full border border-white/30 p-2 text-white xl:hidden cursor-pointer"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle mobile menu"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </motion.button>
        </div>

        {/* ─── Mobile Slide-Down Menu ───────────────────────────────────── */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="mx-4 rounded-3xl bg-[#123830]/95 backdrop-blur-xl border border-white/15 p-6 text-white shadow-2xl xl:hidden"
            >
              <div className="grid gap-4 text-base font-medium">
                <a href="#stay" onClick={() => setMenuOpen(false)} className="hover:text-[#f6bd50] transition">Stay</a>
                <a href="#experiences" onClick={() => setMenuOpen(false)} className="hover:text-[#f6bd50] transition">Experiences</a>
                <a href="#story" onClick={() => setMenuOpen(false)} className="hover:text-[#f6bd50] transition">Our story</a>
                <a href="#contact" onClick={() => setMenuOpen(false)} className="hover:text-[#f6bd50] transition">Contact</a>
                {portalMeta ? (
                  <Link href={portalMeta.href} prefetch onClick={() => setMenuOpen(false)} className="text-[#f6bd50] font-semibold">
                    {profile?.role === 'staff' ? 'Staff Portal (QR Scanner)' : 'Admin dashboard'}
                  </Link>
                ) : null}
                <div className="border-t border-white/15 pt-4 mt-2 flex flex-col gap-3">
                  {user ? (
                    <button onClick={onSignOut} className="text-left text-sm text-white/70 cursor-pointer">Sign out</button>
                  ) : (
                    <a href="/login" className="text-left text-sm text-[#f6bd50]">Sign in / Staff login</a>
                  )}
                  <button
                    onClick={() => { setMenuOpen(false); onBookingOpen?.() }}
                    className="button-light shimmer-button inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#173d35] px-5 py-3 text-sm font-bold shadow-lg hover:bg-[#f3f5ef] transition-all w-full mt-1 cursor-pointer"
                  >
                    Resort &amp; Event Bookings ↗
                  </button>
                  <button
                    onClick={() => { setMenuOpen(false); onWaterParkBookingOpen?.() }}
                    className="shimmer-button inline-flex items-center justify-center gap-2 rounded-full border border-[#f6bd50]/60 bg-[#173d35] text-[#f7ebd0] px-5 py-3 text-sm font-bold shadow-lg hover:bg-[#1f5147] transition-all w-full cursor-pointer"
                  >
                    <Waves size={16} className="text-[#f6bd50]" /> Water Park Bookings ↗
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </header>
  )
}
