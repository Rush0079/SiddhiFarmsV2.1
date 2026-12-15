'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  ImageUp,
  Loader2,
  Lock,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  Utensils,
  Waves,
  XCircle,
} from 'lucide-react'
import {
  PassLocation,
  PASS_LOCATION_META,
  getGateAccessLabel,
} from '../../models/waterpark-pass.model'
import styles from './gate-scanner.module.css'

const IST_DATE_TIME = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
})

function formatIst(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? String(iso) : `${IST_DATE_TIME.format(d)} IST`
}

export default function GateScanner({ initialToken = '', onCheckedIn, onSessionResolved }) {
  const [scanInput, setScanInput] = useState(initialToken)
  const [activeLocation, setActiveLocation] = useState(PassLocation.WATER_PARK)
  const [gateAccess, setGateAccess] = useState('all')
  const [permittedLocations, setPermittedLocations] = useState([
    PassLocation.WATER_PARK,
    PassLocation.CANTEEN,
  ])
  const [manager, setManager] = useState(null)

  const [lookupData, setLookupData] = useState(null)
  const [loadingLookup, setLoadingLookup] = useState(false)
  const [lookupError, setLookupError] = useState('')

  const [admitCount, setAdmitCount] = useState(1)
  const [allowWrongDate, setAllowWrongDate] = useState(false)
  const [checkingIn, setCheckingIn] = useState(false)
  const [checkInMessage, setCheckInMessage] = useState('')
  const [checkInError, setCheckInError] = useState('')

  const [historyEntries, setHistoryEntries] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [historyFilter, setHistoryFilter] = useState('all')
  const [historySearch, setHistorySearch] = useState('')

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(null)
  const lastFrameCheckRef = useRef(0)

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  const performLookup = useCallback(
    async (codeToCheck) => {
      setLoadingLookup(true)
      setLookupError('')
      setCheckInMessage('')
      setCheckInError('')
      setAllowWrongDate(false)
      try {
        const query = codeToCheck
          ? `?code=${encodeURIComponent(codeToCheck.trim())}`
          : ''
        const res = await fetch(`/api/waterpark-pass/lookup${query}`, {
          credentials: 'include',
          cache: 'no-store',
        })
        const json = await res.json().catch(() => ({}))
        if (res.status === 401 || res.status === 403) {
          if (!codeToCheck || json.error?.toLowerCase().includes('unauthorized')) {
            window.location.replace(manager?.role === 'staff' ? '/login' : '/login?reason=timeout')
            return
          }
          setLookupError(json.error || 'Access denied')
          setLookupData(null)
          return
        }

        if (json.gateAccess) setGateAccess(json.gateAccess)
        if (Array.isArray(json.permittedLocations) && json.permittedLocations.length) {
          setPermittedLocations(json.permittedLocations)
          setActiveLocation((prev) =>
            json.permittedLocations.includes(prev) ? prev : json.permittedLocations[0]
          )
        }
        if (json.manager) setManager(json.manager)
        if (onSessionResolved && json.manager) {
          onSessionResolved({
            ...json.manager,
            gate_access: json.gateAccess || 'all',
          })
        }

        if (!res.ok) {
          setLookupError(json.error || 'Could not verify booking pass.')
          setLookupData(null)
          return
        }

        if (json.booking) {
          setLookupData(json)
          const targetLoc =
            Array.isArray(json.permittedLocations) &&
            !json.permittedLocations.includes(activeLocation)
              ? json.permittedLocations[0]
              : activeLocation
          const rem = Number(json.plans?.[targetLoc]?.remainingCount ?? json.booking.guests ?? 1)
          setAdmitCount(Math.max(1, rem))
        } else {
          setLookupData(null)
        }
      } catch (err) {
        setLookupError(err?.message || 'Network error while verifying pass.')
      } finally {
        setLoadingLookup(false)
      }
    },
    [activeLocation, onSessionResolved]
  )

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const res = await fetch('/api/waterpark-pass/history', {
        credentials: 'include',
        cache: 'no-store',
      })
      if (res.status === 401 || res.status === 403) {
        return
      }
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setHistoryError(json.error || 'Could not load 15-day scan history.')
        return
      }
      setHistoryEntries(Array.isArray(json.history) ? json.history : [])
    } catch (err) {
      setHistoryError(err?.message || 'Network error loading scan history.')
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    performLookup(initialToken || '')
    loadHistory()
    // Run initial session/token lookup and 15-day scan history fetch on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken])

  // Sync default stepper count when manager switches station between Water Park & Canteen
  useEffect(() => {
    if (!lookupData?.plans) return
    const rem = Number(lookupData.plans[activeLocation]?.remainingCount || 0)
    setAdmitCount(rem > 0 ? rem : 1)
    setCheckInMessage('')
    setCheckInError('')
    setAllowWrongDate(false)
  }, [activeLocation, lookupData])

  const decodeImageFile = async (file) => {
    if (!file) return
    setCameraError('')
    setLookupError('')
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = canvasRef.current || document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Unable to process uploaded QR image.')
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close?.()
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const qr = jsQR(imgData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth',
      })
      if (!qr?.data) {
        setLookupError('No valid QR code found in that image. Try cropping tighter or entering the Booking ID.')
        return
      }
      setScanInput(qr.data)
      await performLookup(qr.data)
    } catch (err) {
      setLookupError(err?.message || 'Unable to decode QR code from image.')
    }
  }

  const startCamera = async () => {
    setCameraError('')
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is unavailable on this browser. Upload a QR photo, paste the pass link, or enter Booking ID below.')
      return
    }
    try {
      stopCamera()
      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch (constraintErr) {
        if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'NotFoundError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        } else {
          throw constraintErr
        }
      }
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        throw new Error('Video preview failed to initialize.')
      }
      video.srcObject = stream
      setCameraActive(true)
      await video.play()

      const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window
      const detector = hasBarcodeDetector
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null

      const scanFrame = async (now) => {
        if (!streamRef.current || !videoRef.current) return
        if (now - lastFrameCheckRef.current >= 160 && video.readyState >= 2) {
          lastFrameCheckRef.current = now
          try {
            let decodedText = ''
            if (detector) {
              const codes = await detector.detect(video).catch(() => [])
              if (codes?.[0]?.rawValue) decodedText = codes[0].rawValue
            }
            if (!decodedText && canvasRef.current && video.videoWidth > 0) {
              const canvas = canvasRef.current
              canvas.width = video.videoWidth
              canvas.height = video.videoHeight
              const ctx = canvas.getContext('2d', { willReadFrequently: true })
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
                const qr = jsQR(imgData.data, canvas.width, canvas.height, {
                  inversionAttempts: 'dontInvert',
                })
                if (qr?.data) decodedText = qr.data
              }
            }
            if (decodedText) {
              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(80)
              }
              stopCamera()
              setScanInput(decodedText)
              performLookup(decodedText)
              return
            }
          } catch {}
        }
        rafRef.current = requestAnimationFrame(scanFrame)
      }

      rafRef.current = requestAnimationFrame(scanFrame)
    } catch (err) {
      stopCamera()
      setCameraError(
        err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
          ? 'Camera permission denied. Allow camera access in browser site settings, scan a QR screenshot, or enter Booking ID below.'
          : err?.message || 'Unable to start camera.'
      )
    }
  }

  async function submitCheckIn() {
    if (!lookupData?.booking?.id) return
    setCheckingIn(true)
    setCheckInError('')
    setCheckInMessage('')
    try {
      const code = scanInput.trim() || lookupData.booking.id
      const res = await fetch('/api/waterpark-pass/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          code,
          location: activeLocation,
          admitCount,
          allowWrongDate,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 401 || (res.status === 403 && !json.code)) {
        window.location.replace(manager?.role === 'staff' ? '/login' : '/login?reason=timeout')
        return
      }
      if (!res.ok || !json.ok) {
        setCheckInError(json.error || 'Check-in failed.')
        if (json.plans || json.passState) {
          setLookupData((prev) =>
            prev ? { ...prev, plans: json.plans || prev.plans, passState: json.passState || prev.passState } : prev
          )
        }
        return
      }

      setLookupData((prev) => ({
        ...prev,
        booking: json.booking || prev.booking,
        passState: json.passState,
        plans: json.plans,
      }))
      const locLabel = PASS_LOCATION_META[activeLocation].label
      setCheckInMessage(
        `Approved ${json.admittedNow} guest(s) at ${locLabel} (${json.admittedTotal}/${json.totalGuests} total recorded).`
      )
      setAllowWrongDate(false)
      loadHistory()
      if (onCheckedIn) onCheckedIn(json)
    } catch (err) {
      setCheckInError(err?.message || 'Check-in request failed.')
    } finally {
      setCheckingIn(false)
    }
  }

  const booking = lookupData?.booking
  const plans = lookupData?.plans
  const currentPlan = plans?.[activeLocation]
  const wpPlan = plans?.[PassLocation.WATER_PARK]
  const canteenPlan = plans?.[PassLocation.CANTEEN]
  const logs = lookupData?.passState?.logs || []
  const isLockedSingleGate = permittedLocations.length === 1

  return (
    <div className="space-y-6">
      {/* 1. Station Selector & Manager Badge */}
      <section className={styles.scannerCard}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow">Water Park Operations · Dual-Gate Scanner</p>
            <h2 className="mt-1 font-serif text-2xl text-[#173d35]">
              QR Pass Verification &amp; Group Headcount
            </h2>
            {manager && (
              <p className="mt-1 text-xs text-slate-500">
                Signed in as <strong>{manager.full_name || manager.email}</strong> ·{' '}
                <span className="font-semibold text-[#315d4c]">
                  {getGateAccessLabel(gateAccess, manager.role)}
                </span>
              </p>
            )}
          </div>

          {/* Checkpoint Switcher or Lock Indicator */}
          <div className="flex flex-wrap items-center gap-2">
            {isLockedSingleGate ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-[#173d35]/20 bg-[#e3eee1] px-4 py-2 text-xs font-bold text-[#173d35]">
                <Lock size={14} /> Station Locked: {PASS_LOCATION_META[permittedLocations[0]].label}
              </span>
            ) : (
              <div className="inline-flex rounded-2xl bg-[#f3f5ef] p-1 border border-[#dfe7dc]">
                {permittedLocations.map((locId) => {
                  const meta = PASS_LOCATION_META[locId]
                  const isActive = activeLocation === locId
                  return (
                    <button
                      key={locId}
                      type="button"
                      onClick={() => setActiveLocation(locId)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                        isActive
                          ? 'bg-[#173d35] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#173d35]'
                      }`}
                    >
                      {locId === PassLocation.WATER_PARK ? (
                        <Waves size={14} className={isActive ? 'text-[#f6bd50]' : ''} />
                      ) : (
                        <Utensils size={14} className={isActive ? 'text-[#f6bd50]' : ''} />
                      )}
                      {meta.shortLabel}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* 2. Camera Stage + Manual Search */}
        <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="space-y-3">
            <div className={cameraActive ? styles.videoStage : 'hidden'}>
              <video ref={videoRef} playsInline muted autoPlay className={styles.videoFeed} />
              <div className={styles.reticleOverlay}>
                <div className={styles.reticleBox} />
              </div>
            </div>
            <canvas ref={canvasRef} className="hidden" />
            {!cameraActive && (
              <div className="flex aspect-4/3 max-w-[440px] mx-auto flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#c5d7c6] bg-[#f7faf7] p-6 text-center">
                <QrCode size={44} className="text-[#315d4c]" />
                <p className="mt-3 text-sm font-semibold text-[#173d35]">
                  Ready to scan customer QR ticket
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Works on Android, iPhone &amp; webcams to verify Water Park Entry or Canteen Lunch.
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#173d35] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1f4e44] cursor-pointer"
                >
                  <Camera size={16} /> Start Camera Scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700 cursor-pointer"
                >
                  <CameraOff size={16} /> Stop Camera
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#dfe7dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#173d35] hover:bg-[#f3f5ef] cursor-pointer"
              >
                <ImageUp size={15} /> Scan QR Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) decodeImageFile(file)
                }}
              />

              {lookupData?.booking && (
                <button
                  type="button"
                  onClick={() => {
                    setScanInput('')
                    setLookupData(null)
                    setLookupError('')
                    setCheckInMessage('')
                    setCheckInError('')
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#dfe7dc] bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-[#f3f5ef] cursor-pointer"
                >
                  <RefreshCw size={15} /> Clear / Scan Next
                </button>
              )}
            </div>

            {cameraError && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {cameraError}
              </p>
            )}

            {/* Manual Token / Booking ID Fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                performLookup(scanInput)
              }}
              className="mx-auto flex max-w-[440px] gap-2 pt-2"
            >
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Or paste QR link / Booking ID (e.g. SFR-...)"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  className="w-full rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] pl-9 pr-3 py-2 text-xs text-[#173d35] outline-none focus:border-[#315d4c]"
                />
              </div>
              <button
                type="submit"
                disabled={loadingLookup || !scanInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#315d4c] px-4 py-2 text-xs font-bold text-white hover:bg-[#173d35] disabled:opacity-50 cursor-pointer"
              >
                {loadingLookup ? <Loader2 size={14} className="animate-spin" /> : 'Verify'}
              </button>
            </form>
          </div>

          {/* 3. Verified Booking & Headcount Check-in Card */}
          <div>
            {loadingLookup ? (
              <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-[#dfe7dc] bg-[#fbfdf9]">
                <div className="text-center text-slate-500">
                  <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#315d4c]" />
                  <p className="mt-2 text-xs font-medium">Checking live ticket records…</p>
                </div>
              </div>
            ) : lookupError ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
                <div className="flex items-start gap-3">
                  <XCircle className="shrink-0 text-rose-600" size={24} />
                  <div>
                    <h3 className="font-serif text-xl">Verification Rejected</h3>
                    <p className="mt-1 text-sm">{lookupError}</p>
                  </div>
                </div>
              </div>
            ) : !booking ? (
              <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-[#dfe7dc] bg-[#fbfdf9] p-6 text-center text-slate-500">
                <Users size={36} className="text-slate-300" />
                <p className="mt-3 text-sm font-medium text-[#173d35]">
                  No pass scanned yet
                </p>
                <p className="mt-1 max-w-xs text-xs">
                  Scan the customer’s Water Park QR code to inspect total booked guests, visit date, and admit them to{' '}
                  <strong>{PASS_LOCATION_META[activeLocation].label}</strong>.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#dfe7dc] bg-[#fbfdf9] p-5 space-y-4">
                {/* Status Banner */}
                {!currentPlan?.eligible ? (
                  <div className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-100/80 p-3.5 text-rose-950">
                    <ShieldAlert className="shrink-0 text-rose-600" size={22} />
                    <div className="text-xs">
                      <p className="font-bold uppercase tracking-wider">Entry Denied ({currentPlan?.denialReason})</p>
                      <p className="mt-0.5">
                        {currentPlan?.denialReason === 'cancelled'
                          ? 'This booking has been cancelled.'
                          : currentPlan?.denialReason === 'unpaid'
                          ? 'Payment has not been verified yet.'
                          : 'This booking is not a Water Park ticket.'}
                      </p>
                    </div>
                  </div>
                ) : currentPlan.remainingCount === 0 ? (
                  <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-900">
                    <CheckCircle2 className="shrink-0 text-rose-600" size={22} />
                    <div className="text-xs">
                      <p className="font-bold uppercase tracking-wider">
                        All {currentPlan.totalGuests} Guests Already Redeemed at {PASS_LOCATION_META[activeLocation].shortLabel}
                      </p>
                      <p className="mt-0.5">
                        Last scanned {formatIst(lookupData.passState?.[activeLocation]?.lastScannedAt)} by{' '}
                        {lookupData.passState?.[activeLocation]?.lastManager || 'staff'}.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950">
                    <div className="flex items-center gap-2.5 text-xs">
                      <CheckCircle2 className="shrink-0 text-emerald-600" size={22} />
                      <div>
                        <p className="font-bold uppercase tracking-wider">Valid Paid Pass · Ready to Admit</p>
                        <p className="text-emerald-800">
                          Booking {booking.id} ({booking.service})
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                      {currentPlan.remainingCount} Left
                    </span>
                  </div>
                )}

                {/* Visit Date Mismatch Warning */}
                {currentPlan?.eligible && !currentPlan.isVisitDateToday && currentPlan.remainingCount > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={18} className="shrink-0 text-amber-600" />
                      <div>
                        <p className="font-bold">
                          Visit Date Mismatch — Booked for {currentPlan.visitDate}, Today is {currentPlan.todayIst} (IST)
                        </p>
                        <label className="mt-2 inline-flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowWrongDate}
                            onChange={(e) => setAllowWrongDate(e.target.checked)}
                          />
                          Supervisor override: allow check-in on different date
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Big Highlighted Group Headcount Box */}
                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#173d35] p-4 text-white">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#d5b36a]">
                      Total Booked Group
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold">
                      {currentPlan?.totalGuests || booking.guests} Guests
                    </p>
                    <p className="mt-1 text-xs text-white/75">{booking.name} · {booking.phone}</p>
                  </div>
                  <div className="border-l border-white/15 pl-4">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#d5b36a]">
                      Remaining at {PASS_LOCATION_META[activeLocation].shortLabel}
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-emerald-300">
                      {currentPlan?.remainingCount ?? 0} / {currentPlan?.totalGuests ?? booking.guests}
                    </p>
                    <p className="mt-1 text-xs text-white/75">Visit: {booking.check_in}</p>
                  </div>
                </div>

                {/* Headcount Verification & Admit Action */}
                {currentPlan?.eligible && currentPlan.remainingCount > 0 && (
                  <div className="rounded-xl border border-[#dfe7dc] bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#173d35]">
                          Counted Guests Arriving Now:
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Count people physically in line (supports all {currentPlan.remainingCount} or split arrival).
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAdmitCount((c) => Math.max(1, c - 1))}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#dfe7dc] bg-[#f3f5ef] text-[#173d35] hover:bg-[#e3eee1] cursor-pointer"
                          aria-label="Decrease guest count"
                        >
                          <Minus size={16} />
                        </button>
                        <span className="min-w-10 text-center font-serif text-2xl font-bold text-[#173d35]">
                          {admitCount}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAdmitCount((c) => Math.min(currentPlan.remainingCount, c + 1))
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#dfe7dc] bg-[#f3f5ef] text-[#173d35] hover:bg-[#e3eee1] cursor-pointer"
                          aria-label="Increase guest count"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={
                        checkingIn ||
                        (!currentPlan.isVisitDateToday && !allowWrongDate)
                      }
                      onClick={submitCheckIn}
                      className="w-full rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-[#20bd5a] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                      {checkingIn ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={17} />
                      )}
                      {PASS_LOCATION_META[activeLocation].actionVerb} ({admitCount}{' '}
                      {admitCount === 1 ? 'Guest' : 'Guests'})
                    </button>
                  </div>
                )}

                {checkInMessage && (
                  <p className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    ✓ {checkInMessage}
                  </p>
                )}
                {checkInError && (
                  <p className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900">
                    {checkInError}
                  </p>
                )}

                {/* Dual Location Overview + Scan Audit Log */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#dfe7dc] bg-white p-3">
                    <div className="flex items-center gap-1.5 font-bold text-[#173d35]">
                      <Waves size={14} className="text-sky-600" /> Water Park Entry
                    </div>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-800">
                      {wpPlan?.admittedCount || 0} / {wpPlan?.totalGuests || booking.guests} Admitted
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#dfe7dc] bg-white p-3">
                    <div className="flex items-center gap-1.5 font-bold text-[#173d35]">
                      <Utensils size={14} className="text-amber-600" /> Canteen Lunch
                    </div>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-800">
                      {canteenPlan?.admittedCount || 0} / {canteenPlan?.totalGuests || booking.guests} Served
                    </p>
                  </div>
                </div>

                {logs.length > 0 && (
                  <div className="rounded-xl border border-[#dfe7dc] bg-white p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <Clock size={12} /> Recent Check-in Log
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                      {logs.slice(0, 6).map((entry, idx) => (
                        <li key={`${entry.scannedAt}-${idx}`} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0 last:pb-0">
                          <span>
                            <strong>+{entry.count}</strong> at {entry.locationLabel} ({entry.totalAfter}/{entry.bookedTotal}) · {entry.managerName || entry.managerEmail}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatIst(entry.scannedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Scrollable Last 15 Days Gate Scan & Check-In History */}
      <section className={styles.scannerCard}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eef2eb] pb-4">
          <div>
            <p className="eyebrow">Audit Trail · Last 15 Days</p>
            <h3 className="mt-1 font-serif text-xl text-[#173d35]">
              QR Scan &amp; Check-In History
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Showing verified gate check-ins recorded over the past 15 days in IST.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Filter ID, guest, staff…"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="m-0 rounded-xl border border-[#dfe7dc] bg-[#fbfdf9] pl-8 pr-3 py-1.5 text-xs text-[#173d35] outline-none focus:border-[#315d4c] w-48"
              />
            </div>

            {permittedLocations.length > 1 && (
              <div className="inline-flex rounded-xl bg-[#f3f5ef] p-1 border border-[#dfe7dc] text-[11px] font-semibold">
                {[
                  ['all', 'All Gates'],
                  [PassLocation.WATER_PARK, 'Entry'],
                  [PassLocation.CANTEEN, 'Lunch'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHistoryFilter(key)}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      historyFilter === key
                        ? 'bg-[#173d35] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#173d35]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={loadHistory}
              disabled={historyLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfe7dc] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d35] hover:bg-[#f3f5ef] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={13} className={historyLoading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {historyError && (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {historyError}
          </p>
        )}

        <div className="mt-4 max-h-[420px] overflow-y-auto pr-1 space-y-2.5">
          {(() => {
            const q = historySearch.trim().toLowerCase()
            const visibleHistory = historyEntries.filter((entry) => {
              if (historyFilter !== 'all' && entry.location !== historyFilter) return false
              if (!q) return true
              return (
                String(entry.bookingId || '').toLowerCase().includes(q) ||
                String(entry.guestName || '').toLowerCase().includes(q) ||
                String(entry.guestPhone || '').toLowerCase().includes(q) ||
                String(entry.managerName || entry.managerEmail || '').toLowerCase().includes(q)
              )
            })

            if (historyLoading && historyEntries.length === 0) {
              return (
                <div className="flex items-center justify-center py-10 text-xs text-slate-500 gap-2">
                  <Loader2 size={16} className="animate-spin text-[#315d4c]" /> Loading 15-day scan history…
                </div>
              )
            }

            if (!visibleHistory.length) {
              return (
                <div className="rounded-xl border border-dashed border-[#dfe7dc] bg-[#fbfdf9] py-10 text-center text-xs text-slate-500">
                  {q || historyFilter !== 'all'
                    ? 'No check-ins match your current filter.'
                    : 'No Water Park or Canteen QR check-ins recorded in the last 15 days.'}
                </div>
              )
            }

            return visibleHistory.map((entry, idx) => (
              <div
                key={entry.id || `${entry.bookingId}-${entry.scannedAt}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e3ebe0] bg-[#fbfdf9] px-4 py-3 text-xs hover:bg-white transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        entry.location === PassLocation.WATER_PARK
                          ? 'bg-sky-100 text-sky-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {entry.location === PassLocation.WATER_PARK ? (
                        <Waves size={11} />
                      ) : (
                        <Utensils size={11} />
                      )}
                      {entry.locationLabel}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                      +{entry.count} admitted ({entry.totalAfter}/{entry.bookedTotal})
                    </span>
                    <strong className="text-[#173d35]">{entry.guestName}</strong>
                    <span className="font-mono text-[11px] text-slate-500">{entry.bookingId}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    {entry.guestPhone && <span>{entry.guestPhone}</span>}
                    {entry.visitDate && <span>Visit: {entry.visitDate}</span>}
                    <span>
                      Verified by{' '}
                      <strong className="text-slate-700">
                        {entry.managerName || entry.managerEmail}
                      </strong>{' '}
                      ({String(entry.managerRole || 'staff').replace('_', ' ')})
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    <Clock size={12} className="text-slate-400" />
                    {formatIst(entry.scannedAt)}
                  </span>
                </div>
              </div>
            ))
          })()}
        </div>
      </section>
    </div>
  )
}
