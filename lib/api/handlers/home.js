/**
 * @file lib/api/handlers/home.js
 * @description Single-roundtrip public bootstrap handler for landing page pricing, images, and flash sales.
 */

import { NextResponse } from 'next/server'
import { cleanPricing } from '@/lib/api/guards'
import { resolveActiveOrUpcomingSale } from '@/features/flash-sale/models/flash-sale.model'
import { normalizeInstagramShowcase } from '@/features/instagram/models/instagram.model'
import { normalizeGoogleReviewsConfig } from '@/features/home/components/google-reviews/google-reviews.model'

const DEFAULT_FLASH_SALE = {
  enabled: false,
  name: '',
  badgeText: '⚡ FLASH SALE',
  discountType: 'percentage',
  discountValue: 0,
  startDateTime: '',
  endDateTime: '',
  bannerMessage: '',
  applicableServices: 'all',
  imageUrl: '',
  annualSales: {},
}

export async function handleGetHomeBootstrap(admin) {
  const [pricingRes, settingsRes] = await Promise.all([
    admin.from('pricing').select('values').eq('id', 'current').maybeSingle(),
    admin.from('settings').select('key, value').in('key', ['site_images', 'flash_sale', 'instagram_showcase', 'google_reviews']),
  ])

  const settingsMap = {}
  for (const row of settingsRes.data || []) {
    settingsMap[row.key] = row.value
  }

  const pricing = cleanPricing(pricingRes.data?.values)
  const images =
    settingsMap.site_images && typeof settingsMap.site_images === 'object'
      ? settingsMap.site_images
      : {}

  const sale =
    settingsMap.flash_sale && typeof settingsMap.flash_sale === 'object'
      ? settingsMap.flash_sale
      : DEFAULT_FLASH_SALE
  const now = new Date()
  const resolved = resolveActiveOrUpcomingSale(sale, sale.annualSales || {}, now)
  const instagramShowcase = normalizeInstagramShowcase(settingsMap.instagram_showcase)
  const googleReviews = normalizeGoogleReviewsConfig(settingsMap.google_reviews)

  return NextResponse.json(
    {
      pricing,
      images,
      instagramShowcase,
      googleReviews,
      flashSale: {
        active: resolved.active,
        isLive: resolved.isLive,
        isTeaser: resolved.isTeaser,
        isAnnual: resolved.isAnnual,
        sale: resolved.sale,
        annualSchedule: resolved.annualSchedule,
        serverTime: now.toISOString(),
      },
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60',
      },
    }
  )
}
