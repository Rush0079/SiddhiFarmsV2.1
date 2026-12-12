/**
 * Holiday Campaign Automation Service
 * 
 * Manages customer query segmentation, coupon auto-provisioning,
 * idempotent dispatch tracking, and luxury HTML email rendering
 * for Siddhi Farm Resort's 4 seasonal holiday sales.
 */

import crypto from 'crypto'
import nodemailer from 'nodemailer'
import { supabaseAdmin } from '@/lib/supabase/admin'
import {
  HOLIDAY_CAMPAIGNS,
  getActiveCampaignsForDate,
  getCampaignScheduleOverview,
  STAY_SERVICES,
  evaluateHolidayStayAvailability,
  getHolidayCampaignVariant
} from '../models/holiday-campaigns.model'

const RESORT_NAME = 'Siddhi Farms Resort and Water Park'
const RESORT_WEBSITE =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : 'http://localhost:3000')
const RESORT_PHONE = '9552265572'

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getMailTransporter() {
  const user = process.env.GMAIL_USER?.trim()
  const appPassword = (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASSWORD)?.trim()
  if (!user || !appPassword) return null
  return nodemailer.createTransport({ service: 'gmail', auth: { user, pass: appPassword } })
}

/**
 * Retrieves all distinct past guests who have completed or confirmed bookings.
 * Extracts unique email, guest name, total past stays, and latest visit.
 * 
 * @param {object} admin - Supabase admin client
 * @returns {Promise<Array<{ email: string, name: string, stayCount: number, lastVisit: string }>>}
 */
export async function getEligiblePastCustomers(admin = supabaseAdmin()) {
  const { data: bookings, error } = await admin
    .from('bookings')
    .select('id, name, email, phone, created_at, status, paid')
    .or('status.eq.confirmed,paid.eq.true')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[CAMPAIGN:DB_ERROR] Failed to fetch past customer bookings:', error)
    return []
  }

  const customersMap = new Map()

  for (const b of (bookings || [])) {
    const rawEmail = (b.email || '').trim().toLowerCase()
    if (!rawEmail || !rawEmail.includes('@')) continue

    const name = (b.name || 'Guest').trim()
    const visitDate = b.created_at || new Date().toISOString()

    if (customersMap.has(rawEmail)) {
      const existing = customersMap.get(rawEmail)
      existing.stayCount += 1
    } else {
      customersMap.set(rawEmail, {
        email: rawEmail,
        name: name || 'Guest',
        stayCount: 1,
        lastVisit: visitDate
      })
    }
  }

  return Array.from(customersMap.values())
}

/**
 * Ensures the promotional coupon exists in the `coupons` table with active status and correct discount.
 * 
 * @param {object} admin
 * @param {string} code - Coupon code (e.g. 'REPUBLIC10')
 * @param {number} discountPercent - Discount value (10 or 15)
 * @param {string} campaignName
 */
export async function ensureCampaignCoupon(admin, code, discountPercent, campaignName) {
  const cleanCode = code.toUpperCase().trim()

  const { data: existing } = await admin
    .from('coupons')
    .select('*')
    .ilike('code', cleanCode)
    .maybeSingle()

  if (!existing) {
    console.log(`[CAMPAIGN:COUPON_CREATE] Creating coupon ${cleanCode} (${discountPercent}%)`)
    const { error } = await admin.from('coupons').insert({
      code: cleanCode,
      type: 'percentage',
      value: discountPercent,
      active: true,
      usage_limit: 0,
      used: 0,
      min_amount: 0,
      max_discount: null,
      expires_at: null
    })
    if (error) {
      console.error(`[CAMPAIGN:COUPON_ERROR] Failed to insert coupon ${cleanCode}:`, error)
    }
  } else if (!existing.active) {
    console.log(`[CAMPAIGN:COUPON_ACTIVATE] Re-activating coupon ${cleanCode}`)
    await admin.from('coupons').update({ active: true, value: discountPercent }).eq('id', existing.id)
  }
}

/**
 * Checks whether a specific customer has already received an email for this campaign stage.
 * @param {object} admin
 * @param {string} campaignKey - Unique campaign-stage key (e.g. 'republic_day_2027_stage1')
 * @param {string} email
 * @returns {Promise<boolean>}
 */
export async function hasReceivedCampaign(admin, campaignKey, email) {
  const emailHash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex').slice(0, 16)
  const logKey = `campaign_sent_${campaignKey}_${emailHash}`

  const { data } = await admin
    .from('settings')
    .select('value')
    .eq('key', logKey)
    .maybeSingle()

  return Boolean(data?.value)
}

/**
 * Records successful dispatch to prevent duplicate emails.
 */
export async function recordCampaignSent(admin, campaignKey, email, details = {}) {
  const emailHash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex').slice(0, 16)
  const logKey = `campaign_sent_${campaignKey}_${emailHash}`

  await admin.from('settings').upsert({
    key: logKey,
    value: {
      email,
      campaignKey,
      sentAt: new Date().toISOString(),
      ...details
    },
    updated_at: new Date().toISOString()
  })
}

/**
 * Queries real-time bookings to evaluate stay room availability for a holiday date.
 * @param {object} admin - Supabase admin client
 * @param {string|Date} holidayDate - Celebration date
 * @returns {Promise<object>} Stay availability result
 */
export async function fetchHolidayStayAvailability(admin, holidayDate) {
  const targetDateStr = typeof holidayDate === 'string'
    ? holidayDate.split('T')[0]
    : holidayDate.toISOString().split('T')[0]

  const nextDay = new Date(targetDateStr)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  const nextDayStr = nextDay.toISOString().split('T')[0]

  const { data: bookings, error } = await admin
    .from('bookings')
    .select('id, service, check_in, check_out, status')
    .in('status', ['confirmed', 'pending'])
    .in('service', STAY_SERVICES)
    .lt('check_in', nextDayStr)
    .gt('check_out', targetDateStr)

  if (error) {
    console.error('[CAMPAIGN:AVAILABILITY_QUERY_ERROR]', error)
    return evaluateHolidayStayAvailability([], targetDateStr)
  }

  return evaluateHolidayStayAvailability(bookings || [], targetDateStr)
}

/**
 * Generates responsive, luxury HTML email template tailored dynamically to room availability.
 * Uses Siddhi Farm Resort's signature warm organic linen, deep forest green, and heritage gold palette.
 */
export function buildHolidayEmailHTML({ guestName, campaign, stage, discount, couponCode, holidayDate, stayAvailability }) {
  const effectiveAvailability = stayAvailability || evaluateHolidayStayAvailability([], holidayDate)
  const variant = getHolidayCampaignVariant(effectiveAvailability, campaign, stage)

  const stayBookingUrl = `${RESORT_WEBSITE}?coupon=${couponCode}#booking`
  const dayTourBookingUrl = `${RESORT_WEBSITE}?coupon=${couponCode}#booking?service=one-day-tour`
  const formattedHolidayDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full' }).format(holidayDate)

  const isSoldOut = effectiveAvailability.stayStatus === 'sold_out'
  const isLimited = effectiveAvailability.stayStatus === 'limited'

  const statusBg = isSoldOut ? '#fef2f2' : isLimited ? '#fefce8' : '#f2f7f1'
  const statusBorder = isSoldOut ? '#fecaca' : isLimited ? '#fde047' : '#cbe1ca'
  const statusHeaderColor = isSoldOut ? '#991b1b' : isLimited ? '#854d0e' : '#173d35'

  const trimmed = typeof guestName === 'string' ? guestName.trim() : ''
  const isGenericOrAdmin = !trimmed || /admin|vip/i.test(trimmed) || trimmed === 'Valued Guest' || trimmed.toLowerCase() === 'guest'
  const greeting = isGenericOrAdmin ? 'Dear Guest,' : `Dear <strong>${escapeHtml(trimmed)}</strong>,`

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${variant.headline}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e2d27;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f5ef;padding:32px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" width="100%" max-width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #dbe4d7;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px -6px rgba(23,61,53,0.08);">
          
          <!-- Hero Header (Forest Green & Heritage Gold) -->
          <tr>
            <td style="padding:38px 32px;background:linear-gradient(135deg, #173d35 0%, #0d2822 100%);text-align:center;border-bottom:3px solid #d5b36a;">
              <div style="font-size:11px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#d5b36a;margin-bottom:10px;">
                ${variant.badge}
              </div>
              <h1 style="margin:0 0 10px;font-size:25px;font-weight:800;line-height:1.3;color:#ffffff;letter-spacing:-0.4px;">
                ${variant.headline}
              </h1>
              <p style="margin:0;font-size:14.5px;color:#e3eee1;font-weight:400;line-height:1.5;">
                ${campaign.tagline}
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:34px 30px;background-color:#ffffff;">
              <p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#173d35;font-weight:600;">
                ${greeting}
              </p>
              <p style="margin:0 0 18px;font-size:14.5px;line-height:1.7;color:#44574e;">
                As one of our cherished past guests at <strong>${RESORT_NAME}</strong>, we are delighted to offer you priority access and an exclusive celebration reward for <strong>${formattedHolidayDate}</strong>.
              </p>
              <p style="margin:0 0 24px;font-size:14.5px;line-height:1.7;color:#44574e;">
                ${variant.subheadline}
              </p>

              <!-- Live Resort Capacity & Availability Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${statusBg};border:1px solid ${statusBorder};border-radius:14px;margin-bottom:26px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:${statusHeaderColor};margin-bottom:6px;">
                      ✦ Real-Time Celebration Capacity Status
                    </div>
                    <div style="font-size:14px;line-height:1.6;color:#173d35;margin-bottom:8px;">
                      ${isSoldOut
                        ? `<strong style="color:#991b1b;">Overnight Villa Stays:</strong> Fully Booked for ${formattedHolidayDate}.<br><strong style="color:#15803d;">One Day Tour &amp; Water Park:</strong> 100% Open with unlimited space for your group!`
                        : isLimited
                        ? `<strong style="color:#854d0e;">Overnight Villa Stays:</strong> Only 1 room/villa left (${effectiveAvailability.availableStayServices[0]})!<br><strong style="color:#15803d;">One Day Tour &amp; Water Park:</strong> Ample capacity for families &amp; friends.`
                        : `<strong style="color:#15803d;">Overnight Villa Stays:</strong> Available (${effectiveAvailability.availableStayServices.join(', ')}).<br><strong style="color:#15803d;">One Day Tour &amp; Water Park:</strong> Open with unlimited capacity.`
                      }
                    </div>
                    <div style="font-size:12px;color:#596d63;">
                      ${variant.urgencyText}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Exclusive Discount Voucher Card (Warm Gold & Cream) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#faf8f2;border:1px solid #e7dfcd;border-radius:16px;margin-bottom:28px;">
                <tr>
                  <td style="padding:22px;text-align:center;">
                    <div style="font-size:11px;text-transform:uppercase;font-weight:800;letter-spacing:1.5px;color:#926815;">
                      Your Loyal Guest Celebration Reward
                    </div>
                    <div style="margin:8px 0;font-size:44px;font-weight:900;color:#173d35;letter-spacing:-1px;">
                      ${discount}% OFF
                    </div>
                    <div style="font-size:13px;color:#5a6e64;margin-bottom:16px;">
                      ${isSoldOut 
                        ? 'Applied instantly to all One Day Tour passes, Mini Water Park tickets, and lunch packages.'
                        : 'Applied instantly to luxury private pool villas, master bedrooms, and day celebration passes.'}
                    </div>
                    <div style="background:#ffffff;border:2px dashed #c59b27;border-radius:10px;padding:10px 22px;display:inline-block;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
                      <span style="font-family:Consolas,Monaco,monospace;font-size:20px;font-weight:800;color:#173d35;letter-spacing:4px;">
                        ${couponCode}
                      </span>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Call To Action Buttons (Siddhi Forest Green) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center">
                    ${isSoldOut
                      ? `<a href="${dayTourBookingUrl}" target="_blank" style="display:inline-block;padding:16px 36px;background:linear-gradient(135deg, #173d35 0%, #225348 100%);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;box-shadow:0 6px 18px rgba(23,61,53,0.25);letter-spacing:0.3px;">
                          👉 ${variant.primaryCtaText}
                         </a>`
                      : `<div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
                          <a href="${stayBookingUrl}" target="_blank" style="display:inline-block;padding:16px 34px;background:linear-gradient(135deg, #173d35 0%, #225348 100%);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;box-shadow:0 6px 18px rgba(23,61,53,0.25);letter-spacing:0.3px;">
                            🏡 ${variant.primaryCtaText}
                          </a>
                          <div style="margin-top:10px;">
                            <a href="${dayTourBookingUrl}" target="_blank" style="display:inline-block;padding:11px 24px;background:#f3f5ef;color:#173d35;font-size:13.5px;font-weight:700;text-decoration:none;border-radius:10px;border:1px solid #dbe4d7;">
                              🌊 ${variant.secondaryCtaText}
                            </a>
                          </div>
                         </div>`
                    }
                  </td>
                </tr>
              </table>

              <!-- Highlights of Siddhi Farm Resort -->
              <div style="margin-top:32px;padding:20px;background:#f7f9f6;border:1px solid #e3ece1;border-radius:14px;">
                <div style="font-size:11.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#173d35;margin-bottom:12px;text-align:center;">
                  🌿 What Awaits You at Siddhi Farms Resort and Water Park
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;color:#455950;line-height:1.55;">
                  <tr>
                    <td width="50%" style="padding:5px 8px;vertical-align:top;">
                      🏊 <strong style="color:#173d35;">Swimming Pool &amp; Water Slides</strong><br>Splash zones, crystal clean pools &amp; rain dance.
                    </td>
                    <td width="50%" style="padding:5px 8px;vertical-align:top;">
                      🍽️ <strong style="color:#173d35;">Farm Buffet &amp; Hi-Tea</strong><br>Fresh village-style meals, tea &amp; hot snacks.
                    </td>
                  </tr>
                  <tr>
                    <td width="50%" style="padding:5px 8px;vertical-align:top;">
                      🌳 <strong style="color:#173d35;">10-Acre Nature Resort</strong><br>Mango orchards, lush lawns &amp; evening bonfires.
                    </td>
                    <td width="50%" style="padding:5px 8px;vertical-align:top;">
                      🎯 <strong style="color:#173d35;">Open Games &amp; Big Space</strong><br>Badminton, cricket &amp; play space for all ages.
                    </td>
                  </tr>
                </table>
              </div>

              <p style="margin:24px 0 0;font-size:12px;color:#75887e;text-align:center;">
                *Offer code <strong>${couponCode}</strong> is exclusive to past guests and valid for visits around ${formattedHolidayDate}.
              </p>
            </td>
          </tr>

          <!-- Footer (Deep Emerald & Gold) -->
          <tr>
            <td style="padding:24px 30px;background-color:#173d35;border-top:1px solid #234f44;text-align:center;">
              <div style="font-size:14.5px;font-weight:700;color:#ffffff;margin-bottom:4px;">
                ${RESORT_NAME}
              </div>
              <div style="font-size:12px;color:#d5b36a;margin-bottom:10px;">
                Luxury Resort • Private Pool Villas • Organic Farmstay • Karjat
              </div>
              <div style="font-size:12px;color:#cbd9d2;">
                Direct Reservations &amp; Inquiries: <a href="tel:${RESORT_PHONE}" style="color:#ffffff;text-decoration:underline;font-weight:700;">+91 ${RESORT_PHONE}</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Runs the holiday campaign execution cycle for a given reference date.
 * 
 * @param {object} options
 * @param {Date|string} [options.referenceDate] - Date to evaluate against
 * @param {boolean} [options.dryRun=false] - If true, evaluates without sending emails
 * @param {string} [options.testEmail] - If provided, sends a single test email to this address
 * @param {string} [options.forceCampaignId] - Optional campaign id to test on-demand
 * @param {1|2} [options.forceStage] - Optional stage to test on-demand
 */
export async function executeHolidayCampaigns(options = {}) {
  const admin = supabaseAdmin()
  const transporter = getMailTransporter()

  const referenceDate = options.referenceDate ? new Date(options.referenceDate) : new Date()
  const dryRun = Boolean(options.dryRun)
  const testEmail = options.testEmail?.trim()?.toLowerCase()

  const summary = {
    evaluatedAt: referenceDate.toISOString(),
    dryRun,
    activeMatches: 0,
    eligibleCustomers: 0,
    sentCount: 0,
    skippedDuplicateCount: 0,
    errors: [],
    details: []
  }

  // 1. Determine active campaigns
  let targets = []
  if (options.forceCampaignId && options.forceStage) {
    const matchedCampaign = HOLIDAY_CAMPAIGNS.find(c => c.id === options.forceCampaignId)
    if (matchedCampaign) {
      const year = referenceDate.getUTCFullYear()
      const discount = options.forceStage === 1 ? matchedCampaign.stage1Discount : matchedCampaign.stage2Discount
      const couponCode = options.forceStage === 1 ? matchedCampaign.stage1CouponPrefix : matchedCampaign.stage2CouponPrefix
      targets.push({
        campaign: matchedCampaign,
        stage: options.forceStage,
        discount,
        couponCode,
        holidayDate: new Date(Date.UTC(year, matchedCampaign.month - 1, matchedCampaign.day)),
        year,
        key: `${matchedCampaign.id}_${year}_stage${options.forceStage}`
      })
    }
  } else {
    targets = getActiveCampaignsForDate(referenceDate)
  }

  summary.activeMatches = targets.length

  if (targets.length === 0 && !testEmail) {
    console.log(`[CAMPAIGN:IDLE] No holiday campaigns scheduled for dispatch on ${referenceDate.toISOString().split('T')[0]}`)
    return summary
  }

  // 2. Fetch past guests
  const customers = await getEligiblePastCustomers(admin)
  summary.eligibleCustomers = customers.length

  // 3. For each active campaign target
  for (const target of targets) {
    const { campaign, stage, discount, couponCode, holidayDate, key } = target

    // Ensure coupon exists in database
    await ensureCampaignCoupon(admin, couponCode, discount, campaign.name)

    // Evaluate room stay availability for this holiday
    let stayAvailability = await fetchHolidayStayAvailability(admin, holidayDate)
    if (options.forceStayStatus) {
      stayAvailability = {
        ...stayAvailability,
        stayStatus: options.forceStayStatus,
        hasStaySpace: options.forceStayStatus !== 'sold_out',
        availableCount: options.forceStayStatus === 'sold_out' ? 0 : options.forceStayStatus === 'limited' ? 1 : 3,
        availableStayServices: options.forceStayStatus === 'sold_out' ? [] : options.forceStayStatus === 'limited' ? ['Master Bedroom'] : STAY_SERVICES
      }
    }

    const variant = getHolidayCampaignVariant(stayAvailability, campaign, stage)
    console.log(`[CAMPAIGN:STAY_CHECK] ${campaign.id} (${holidayDate.toISOString().split('T')[0]}): Stay Status = ${stayAvailability.stayStatus} (${stayAvailability.availableCount}/${stayAvailability.totalStayUnits} free). Variant = ${variant.variant}`)

    // If testing single send to admin email
    if (testEmail) {
      console.log(`[CAMPAIGN:TEST_SEND] Sending test email for ${key} (${stayAvailability.stayStatus}) to ${testEmail}`)
      if (transporter) {
        const html = buildHolidayEmailHTML({
          guestName: 'Guest',
          campaign,
          stage,
          discount,
          couponCode,
          holidayDate,
          stayAvailability
        })
        const fromEmail = process.env.GMAIL_FROM?.trim() || process.env.GMAIL_USER?.trim()
        await transporter.sendMail({
          from: `${RESORT_NAME} Celebration <${fromEmail}>`,
          to: testEmail,
          subject: `[PREVIEW ${stayAvailability.stayStatus.toUpperCase()}] ${variant.subjectLine}`,
          html
        })
        summary.sentCount += 1
        summary.details.push({
          email: testEmail,
          key,
          stayStatus: stayAvailability.stayStatus,
          variant: variant.variant,
          status: 'test_sent'
        })
      } else {
        summary.errors.push('Gmail transporter credentials missing in environment.')
      }
      continue
    }

    // Process audience
    for (const customer of customers) {
      const alreadySent = await hasReceivedCampaign(admin, key, customer.email)
      if (alreadySent) {
        summary.skippedDuplicateCount += 1
        continue
      }

      if (dryRun) {
        summary.sentCount += 1
        summary.details.push({
          email: customer.email,
          key,
          stayStatus: stayAvailability.stayStatus,
          variant: variant.variant,
          status: 'dry_run_ready'
        })
        continue
      }

      if (!transporter) {
        summary.errors.push('Cannot dispatch live emails: GMAIL_USER or GMAIL_APP_PASSWORD missing.')
        break
      }

      try {
        const html = buildHolidayEmailHTML({
          guestName: customer.name,
          campaign,
          stage,
          discount,
          couponCode,
          holidayDate,
          stayAvailability
        })

        const fromEmail = process.env.GMAIL_FROM?.trim() || process.env.GMAIL_USER?.trim()
        await transporter.sendMail({
          from: `${RESORT_NAME} Exclusive Offers <${fromEmail}>`,
          to: customer.email,
          subject: variant.subjectLine,
          html
        })

        await recordCampaignSent(admin, key, customer.email, {
          guestName: customer.name,
          discount,
          couponCode,
          stayStatus: stayAvailability.stayStatus,
          variant: variant.variant
        })

        summary.sentCount += 1
        summary.details.push({
          email: customer.email,
          key,
          stayStatus: stayAvailability.stayStatus,
          variant: variant.variant,
          status: 'sent'
        })
      } catch (sendErr) {
        console.error(`[CAMPAIGN:SEND_FAILED] Error sending to ${customer.email}:`, sendErr.message)
        summary.errors.push(`Failed sending to ${customer.email}: ${sendErr.message}`)
      }
    }
  }

  console.log(`[CAMPAIGN:EXECUTION_COMPLETE] Sent: ${summary.sentCount}, Skipped: ${summary.skippedDuplicateCount}, Errors: ${summary.errors.length}`)
  return summary
}
