import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireRole } from '@/lib/api/guards'
import {
  getCampaignScheduleOverview,
  getActiveCampaignsForDate
} from '@/features/marketing/models/holiday-campaigns.model'
import {
  getEligiblePastCustomers,
  executeHolidayCampaigns,
  fetchHolidayStayAvailability
} from '@/features/marketing/services/holiday-campaign.service'

/**
 * Verifies the `x-cron-secret` header using constant-time equality.
 * @param {Request} request
 * @returns {boolean}
 */
function isAuthorizedCronRequest(request) {
  const expected = process.env.CRON_SECRET
  const provided = request.headers.get('x-cron-secret')
  if (!expected || !provided) return false
  const expectedBuf = Buffer.from(expected, 'utf8')
  const providedBuf = Buffer.from(provided, 'utf8')
  if (expectedBuf.length !== providedBuf.length) return false
  return crypto.timingSafeEqual(expectedBuf, providedBuf)
}

/**
 * Authorizes either a valid cron invocation or an authenticated admin role.
 * @param {Request} request
 * @param {string[]} allowedRoles
 * @returns {Promise<{ error?: string, status?: number }>}
 */
async function authorizeCampaignRequest(request, allowedRoles) {
  if (isAuthorizedCronRequest(request)) return {}
  const guard = await requireRole(allowedRoles, request)
  return guard.error ? { error: guard.error, status: guard.status || 401 } : {}
}

/**
 * GET /api/campaigns/holiday
 * Returns scheduled holiday campaigns, audience size, stay availability, and active triggers.
 */
export async function GET(request) {
  try {
    const auth = await authorizeCampaignRequest(request, ['staff', 'manager', 'super_admin'])
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const admin = supabaseAdmin()

    const overview = getCampaignScheduleOverview()
    const activeToday = getActiveCampaignsForDate()
    const customers = await getEligiblePastCustomers(admin)

    // Calculate real-time stay availability for each holiday celebration date
    const campaignsWithAvailability = await Promise.all(
      overview.map(async (c) => {
        const stayAvailability = await fetchHolidayStayAvailability(admin, c.holidayDate)
        return {
          ...c,
          stayAvailability
        }
      })
    )

    // Fetch recent campaign delivery logs
    const { data: logSettings } = await admin
      .from('settings')
      .select('key, value, updated_at')
      .like('key', 'campaign_sent_%')
      .order('updated_at', { ascending: false })
      .limit(50)

    const deliveryHistory = (logSettings || []).map(s => ({
      key: s.key,
      details: s.value,
      updatedAt: s.updated_at
    }))

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      eligibleAudienceCount: customers.length,
      activeToday,
      campaigns: campaignsWithAvailability,
      deliveryHistory
    })
  } catch (err) {
    console.error('[API:CAMPAIGNS:GET_ERROR]', err)
    return NextResponse.json({ error: err.message || 'Failed to fetch campaign data' }, { status: 500 })
  }
}

/**
 * POST /api/campaigns/holiday
 * Triggers campaign check, test preview email, or on-demand dispatch.
 */
export async function POST(request) {
  try {
    const auth = await authorizeCampaignRequest(request, ['manager', 'super_admin'])
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const body = await request.json().catch(() => ({}))
    const { action, testEmail, campaignId, stage, dryRun, forceStayStatus } = body

    if (action === 'preview_test') {
      const targetEmail = testEmail || process.env.OWNER_EMAILS?.split(',')[0] || process.env.GMAIL_USER
      if (!targetEmail) {
        return NextResponse.json({ error: 'Please provide a target email for preview' }, { status: 400 })
      }

      const result = await executeHolidayCampaigns({
        testEmail: targetEmail,
        forceCampaignId: campaignId || 'republic_day',
        forceStage: stage === 2 ? 2 : 1,
        forceStayStatus
      })

      return NextResponse.json({
        success: true,
        message: `Preview test email dispatched to ${targetEmail}`,
        result
      })
    }

    // Live or dry run dispatch
    const result = await executeHolidayCampaigns({
      dryRun: Boolean(dryRun),
      forceCampaignId: campaignId || undefined,
      forceStage: stage || undefined,
      forceStayStatus
    })

    return NextResponse.json({
      success: true,
      result
    })
  } catch (err) {
    console.error('[API:CAMPAIGNS:POST_ERROR]', err)
    return NextResponse.json({ error: err.message || 'Campaign execution failed' }, { status: 500 })
  }
}
