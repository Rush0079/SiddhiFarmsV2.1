/**
 * ============================================================================
 * GOOGLE REVIEWS CONFIG API HANDLER
 * ============================================================================
 *
 * @fileoverview  Reads and updates the Google Business rating summary,
 *                review count, highlight quotes, and review links stored
 *                in `public.settings`.
 *
 * @module        lib/api/handlers/google-reviews
 */

import { NextResponse } from 'next/server'
import { requireRole, getGoogleReviewsConfig, saveGoogleReviewsConfig } from '@/lib/api/guards'
import { sendAdminConfigAlert } from '@/lib/booking-email'
import { normalizeGoogleReviewsConfig } from '@/features/home/components/google-reviews/google-reviews.model'

/**
 * Handles GET /api/google-reviews
 */
export async function handleGetGoogleReviews(admin) {
  return NextResponse.json(await getGoogleReviewsConfig(admin), {
    headers: {
      'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
    },
  })
}

/**
 * Handles POST /api/google-reviews
 */
export async function handlePostGoogleReviews(admin, body, req) {
  const guard = await requireRole(['manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const normalized = normalizeGoogleReviewsConfig(body)
  const { error } = await saveGoogleReviewsConfig(admin, normalized)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  console.log(`[API:GOOGLE_REVIEWS:UPDATED] ${normalized.rating}★ (${normalized.reviewCount}) updated by ${guard.user.id}`)

  sendAdminConfigAlert({
    category: 'Google Reviews Showcase',
    action: `Google Reviews Updated (${normalized.rating.toFixed(1)}★ · ${normalized.reviewCount} reviews)`,
    changedBy: guard.user.email,
    role: guard.profile?.role || 'manager',
    details: {
      Enabled: normalized.enabled ? 'Visible on Home Page' : 'Hidden',
      Rating: `${normalized.rating.toFixed(1)} / 5.0`,
      Reviews: `${normalized.reviewCount} Google reviews`,
      Link: normalized.writeReviewUrl,
    },
  }).catch((err) => console.error('[ALERT:ERROR]', err))

  return NextResponse.json({ ok: true, googleReviews: normalized })
}
