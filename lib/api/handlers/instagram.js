/**
 * ============================================================================
 * INSTAGRAM SHOWCASE & SOCIAL CONFIG API HANDLER
 * ============================================================================
 *
 * @fileoverview  Manages Instagram @handle, curated Reel/Post highlights, and
 *                guest tagging copy stored in `public.settings`.
 *
 * @module        lib/api/handlers/instagram
 */

import { NextResponse } from 'next/server'
import { requireRole, getInstagramShowcase, saveInstagramShowcase } from '@/lib/api/guards'
import { sendAdminConfigAlert } from '@/lib/booking-email'
import { normalizeInstagramShowcase } from '@/features/instagram/models/instagram.model'

/**
 * Handles GET /api/instagram-showcase
 */
export async function handleGetInstagramShowcase(admin) {
  return NextResponse.json(await getInstagramShowcase(admin), {
    headers: {
      'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
    },
  })
}

/**
 * Handles POST /api/instagram-showcase
 */
export async function handlePostInstagramShowcase(admin, body, req) {
  const guard = await requireRole(['manager', 'super_admin'], req)
  if (guard.error) return NextResponse.json({ error: guard.error }, { status: guard.status })

  const normalized = normalizeInstagramShowcase(body)
  const { error } = await saveInstagramShowcase(admin, normalized)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  console.log(`[API:INSTAGRAM:UPDATED] Showcase for @${normalized.handle} updated by ${guard.user.id}`)

  sendAdminConfigAlert({
    category: 'Instagram Showcase CMS',
    action: `Instagram Config Updated (@${normalized.handle})`,
    changedBy: guard.user.email,
    role: guard.profile?.role || 'manager',
    details: {
      Enabled: normalized.enabled ? 'Visible on Home Page' : 'Hidden',
      Handle: `@${normalized.handle}`,
      Highlights: `${normalized.highlights.length} Reel/Post card(s)`,
    },
  }).catch((err) => console.error('[ALERT:ERROR]', err))

  return NextResponse.json({ ok: true, instagramShowcase: normalized })
}
