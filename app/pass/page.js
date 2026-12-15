'use client'

export const dynamic = 'force-dynamic'

import React, { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Instagram,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react'
import SiddhiLogo from '@/components/siddhi-logo'
import WaterParkQrPassCard from '@/features/waterpark-pass/components/waterpark-qr-pass/waterpark-qr-pass'
import { DEFAULT_INSTAGRAM_HANDLE, DEFAULT_INSTAGRAM_PROFILE_URL } from '@/features/instagram/models/instagram.model'

function WaterParkPassViewContent() {
  const searchParams = useSearchParams()
  const token = (searchParams.get('t') || searchParams.get('pass') || '').trim()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedInstaHandle, setCopiedInstaHandle] = useState(false)

  useEffect(() => {
    if (!token) {
      setError('Missing Water Park QR pass token.')
      setLoading(false)
      return
    }

    let cancelled = false
    fetch(`/api/waterpark-pass/public?t=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Could not load pass')
        return json
      })
      .then((json) => {
        if (!cancelled) {
          setData(json)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Pass verification failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token])

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3f5ef] p-6 text-[#173d35]">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#315d4c]" />
          <p className="mt-3 text-sm font-medium">Verifying Digital Water Park Pass…</p>
        </div>
      </main>
    )
  }

  if (error || !data?.booking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3f5ef] p-6 text-[#173d35]">
        <div className="w-full max-w-md rounded-3xl border border-[#dfe7dc] bg-white p-8 text-center shadow-lg">
          <AlertCircle className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-4 font-serif text-2xl">Pass Not Valid</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'This Water Park pass could not be verified.'}</p>
          <Link href="/" className="button-primary mt-6 inline-flex items-center gap-2">
            <ArrowLeft size={16} /> Return Home
          </Link>
        </div>
      </main>
    )
  }

  const booking = {
    ...data.booking,
    pass_token: data.pass_token,
    pass_url: data.pass_url,
    pass_state: data.pass_state,
  }
  const instaHandle = data.instagram?.handle || DEFAULT_INSTAGRAM_HANDLE
  const instaUrl = data.instagram?.profileUrl || DEFAULT_INSTAGRAM_PROFILE_URL
  const instaTitle = data.instagram?.tagPromptTitle || 'Capture & Tag Your Day on Instagram'
  const instaText =
    data.instagram?.tagPromptText ||
    `Share your Water Park splashes or stay moments and tag @${instaHandle} for a Story shoutout!`

  async function handleCopyHandle() {
    try {
      await navigator.clipboard?.writeText(`@${instaHandle}`)
      setCopiedInstaHandle(true)
      setTimeout(() => setCopiedInstaHandle(false), 1800)
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  }

  return (
    <main className="min-h-screen bg-[#f3f5ef] px-4 py-8 text-[#173d35]">
      <div className="mx-auto max-w-xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#315d4c] hover:underline">
            <ArrowLeft size={16} /> Back to Siddhi Farms
          </Link>
          <Link
            href={`/admin/scanner?t=${encodeURIComponent(token)}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#173d35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#173d35] shadow-xs hover:bg-[#e3eee1]"
          >
            <QrCode size={14} /> Manager Gate Check-in →
          </Link>
        </div>

        <div className="overflow-hidden rounded-3xl border border-[#dfe7dc] bg-white shadow-xl">
          <div className="bg-[#173d35] p-6 text-white">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <SiddhiLogo className="h-10 w-10 shrink-0" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#d5b36a]">
                    Siddhi Farms Resort &amp; Water Park
                  </p>
                  <h1 className="font-serif text-2xl">Digital Water Park Ticket</h1>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  data.eligible
                    ? 'bg-emerald-400 text-emerald-950'
                    : 'bg-rose-400 text-rose-950'
                }`}
              >
                {data.eligible ? 'ACTIVE PASS ✓' : booking.status === 'cancelled' ? 'CANCELLED' : 'UNPAID'}
              </span>
            </div>
          </div>

          <div className="p-6">
            <div className="grid gap-3 rounded-2xl border border-[#dfe7dc] bg-[#fbfdf9] p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="uppercase tracking-wider text-slate-400">Pass Holder</p>
                <p className="mt-0.5 text-sm font-bold text-[#173d35]">{booking.name}</p>
                <p className="text-slate-500">{booking.phone}</p>
              </div>
              <div>
                <p className="uppercase tracking-wider text-slate-400">Booking ID</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#173d35]">{booking.id}</p>
                <p className="inline-flex items-center gap-1 text-slate-500">
                  <Calendar size={12} /> {booking.check_in} · {booking.service}
                </p>
              </div>
            </div>

            {data.eligible ? (
              <WaterParkQrPassCard booking={booking} />
            ) : (
              <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm text-rose-900">
                <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-rose-600" />
                <p className="font-semibold">This QR pass is currently inactive.</p>
                <p className="mt-1 text-xs text-rose-700">
                  {booking.status === 'cancelled'
                    ? 'This reservation has been cancelled.'
                    : 'Payment must be verified before entry & lunch access is enabled.'}
                </p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 border-t border-[#eef2eb] pt-5 text-xs">
              <Link
                href={`/invoice/${booking.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#173d35] px-4 py-2 font-semibold text-white hover:bg-[#1f4e44]"
              >
                <Printer size={14} /> View Tax Invoice &amp; Terms
              </Link>
              <a
                href={data.map_url || 'https://maps.app.goo.gl/iBiKXi45sJ99vrV69'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfe7dc] bg-white px-4 py-2 font-semibold text-[#315d4c] hover:bg-[#f3f5ef]"
              >
                <MapPin size={14} /> Google Maps Directions
              </a>
            </div>

            {/* Guest Instagram Check-In Loop */}
            <div className="mt-5 rounded-2xl border border-[#e3ebe0] bg-[#fcfbf7] p-4 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Instagram size={18} className="mt-0.5 shrink-0 text-[#c56c3b]" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#173d35]">
                      {instaTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{instaText}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyHandle}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#dfe7dc] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d35] hover:bg-[#f0f4ee] cursor-pointer"
                  >
                    {copiedInstaHandle ? <Check size={13} /> : <Copy size={13} />}
                    {copiedInstaHandle ? 'Copied' : `@${instaHandle}`}
                  </button>
                  <a
                    href={instaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#173d35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1f4e44]"
                  >
                    <Instagram size={13} className="text-[#d5b36a]" /> Open Page
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

export default function PassPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f3f5ef] text-[#173d35]">
          <Loader2 className="h-8 w-8 animate-spin text-[#315d4c]" />
        </main>
      }
    >
      <WaterParkPassViewContent />
    </Suspense>
  )
}
