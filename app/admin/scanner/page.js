'use client'

export const dynamic = 'force-dynamic'

import React, { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/browser'
import AdminHeader from '@/components/admin/admin-header'
import { LuxuryPageLoader } from '@/components/luxury-loader'
import { GateScanner } from '@/features/waterpark-pass'

function ScannerPageContent() {
  const searchParams = useSearchParams()
  const initialToken = (searchParams.get('t') || searchParams.get('pass') || '').trim()
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    fetch('/api/me', { credentials: 'include', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.profile || !['staff', 'manager', 'super_admin'].includes(data.profile.role)) {
          window.location.replace('/login?reason=timeout')
          return
        }
        setProfile(data.profile)
      })
      .catch(() => window.location.replace('/login?reason=timeout'))
  }, [])

  async function signOut() {
    const supabase = createSupabaseBrowserClient()
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    await supabase.auth.signOut().catch(() => {})
    window.location.replace('/login')
  }

  if (!profile) {
    return (
      <LuxuryPageLoader
        title="Siddhi Gate Scanner"
        subtitle="Verifying manager station credentials..."
      />
    )
  }

  return (
    <main className="min-h-screen bg-[#f3f5ef] text-[#173d35]">
      <AdminHeader profile={profile} onSignOut={signOut} />
      <div className="container py-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#315d4c] hover:underline"
          >
            <ArrowLeft size={16} /> Back to Admin Operations
          </Link>
        </div>
        <GateScanner initialToken={initialToken} />
      </div>
    </main>
  )
}

export default function AdminScannerPage() {
  return (
    <Suspense
      fallback={
        <LuxuryPageLoader
          title="Siddhi Gate Scanner"
          subtitle="Loading scanner interface..."
        />
      }
    >
      <ScannerPageContent />
    </Suspense>
  )
}
