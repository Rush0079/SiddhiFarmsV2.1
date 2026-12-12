'use client'

export const dynamic = 'force-dynamic'

import React, { Suspense, useState } from 'react'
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

  async function signOut() {
    const supabase = createSupabaseBrowserClient()
    await Promise.allSettled([
      fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }),
      supabase.auth.signOut(),
    ])
    window.location.replace('/login')
  }

  return (
    <main className="min-h-screen bg-[#f3f5ef] text-[#173d35]">
      <AdminHeader profile={profile || { role: 'staff', gate_access: 'all' }} onSignOut={signOut} />
      <div className="container py-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <Link
            href="/admin"
            prefetch
            className="inline-flex items-center gap-2 text-sm font-medium text-[#315d4c] hover:underline"
          >
            <ArrowLeft size={16} /> Back to Admin Operations
          </Link>
        </div>
        <GateScanner initialToken={initialToken} onSessionResolved={setProfile} />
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
