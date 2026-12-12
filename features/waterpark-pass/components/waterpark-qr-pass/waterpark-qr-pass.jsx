'use client'

import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download, ExternalLink, TicketCheck, Users, Waves, Utensils } from 'lucide-react'
import { isWaterParkPassEligible, normalizePassState } from '../../models/waterpark-pass.model'
import styles from './waterpark-qr-pass.module.css'

/**
 * Displays the customer's scannable Water Park Entry & Lunch QR Pass card.
 * Includes the group guest count so managers at both gates can verify & count arrivals.
 */
export default function WaterParkQrPassCard({ booking, compact = false }) {
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrError, setQrError] = useState('')

  const eligible = isWaterParkPassEligible(booking)
  const passToken = booking?.pass_token || ''
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const passUrl =
    booking?.pass_url ||
    (passToken && origin ? `${origin}/pass?t=${encodeURIComponent(passToken)}` : '')

  useEffect(() => {
    let cancelled = false
    if (!eligible || !passUrl) {
      setQrDataUrl('')
      return undefined
    }
    QRCode.toDataURL(passUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#173d35', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url)
          setQrError('')
        }
      })
      .catch((err) => {
        if (!cancelled) setQrError(err?.message || 'Could not render QR image')
      })

    return () => {
      cancelled = true
    }
  }, [eligible, passUrl])

  if (!eligible || !passUrl) return null

  const guests = Math.max(1, Number(booking.guests || 1))
  const passState = normalizePassState(booking.pass_state, booking)
  const wpAdmitted = passState.water_park.admittedCount || 0
  const canteenServed = passState.canteen.admittedCount || 0

  return (
    <div className={styles.passCard}>
      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#173d35] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f6bd50]">
        <TicketCheck size={14} /> Official Water Park &amp; Lunch QR Pass
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3eee1] px-4 py-1.5 text-sm font-bold text-[#173d35]">
          <Users size={16} className="text-[#315d4c]" />
          Group Size: {guests} {guests === 1 ? 'Guest' : 'Guests'}
        </span>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 border border-[#dfe7dc]">
          Visit Date: {booking.check_in}
        </span>
      </div>

      <p className="mx-auto mt-2.5 max-w-md text-xs leading-relaxed text-slate-600">
        Show this single QR code at the <strong>Water Park Entry Gate</strong> and the{' '}
        <strong>Canteen Lunch Counter</strong>. Gate &amp; canteen managers will count all{' '}
        <strong>{guests}</strong> guest{guests === 1 ? '' : 's'} under Booking{' '}
        <span className="font-mono font-semibold text-[#173d35]">{booking.id}</span>.
      </p>

      <div className="mt-4 flex justify-center">
        <div className={styles.qrFrame}>
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Water Park Entry and Lunch QR Pass for ${booking.id}`}
              width={compact ? 176 : 210}
              height={compact ? 176 : 210}
              className="block rounded-lg"
            />
          ) : qrError ? (
            <p className="p-6 text-xs text-red-600">{qrError}</p>
          ) : (
            <div className="flex h-[180px] w-[180px] items-center justify-center text-xs text-slate-400">
              Generating QR…
            </div>
          )}
        </div>
      </div>

      {/* Live Dual-Checkpoint Counter Pills */}
      <div className="mx-auto mt-4 grid max-w-md gap-2.5 sm:grid-cols-2 text-left">
        <div className="flex items-center justify-between rounded-xl border border-[#dfe7dc] bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#173d35]">
            <Waves size={15} className="text-sky-600" />
            <span>Water Park Entry</span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              wpAdmitted >= guests
                ? 'bg-emerald-100 text-emerald-800'
                : wpAdmitted > 0
                ? 'bg-sky-100 text-sky-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {wpAdmitted}/{guests} {wpAdmitted >= guests ? 'Used' : 'Ready'}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#dfe7dc] bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#173d35]">
            <Utensils size={15} className="text-amber-600" />
            <span>Canteen Lunch</span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              canteenServed >= guests
                ? 'bg-emerald-100 text-emerald-800'
                : canteenServed > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {canteenServed}/{guests} {canteenServed >= guests ? 'Served' : 'Ready'}
          </span>
        </div>
      </div>

      <div className={`mt-4 flex flex-wrap items-center justify-center gap-2.5 ${styles.noPrint}`}>
        {qrDataUrl && (
          <a
            href={qrDataUrl}
            download={`Siddhi-WaterPark-Pass-${booking.id}.png`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#173d35]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#173d35] shadow-xs transition hover:bg-[#edf3ee]"
          >
            <Download size={14} /> Save QR Image
          </a>
        )}
        <a
          href={passUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#315d4c] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#173d35]"
        >
          <ExternalLink size={14} /> Open Mobile Pass
        </a>
      </div>
    </div>
  )
}
