/**
 * @file features/home/components/google-reviews/google-reviews.model.js
 * @description Pure domain model, URL sanitizer, and verified defaults for the Google Reviews section.
 */

export const DEFAULT_GOOGLE_MAPS_LISTING_URL = 'https://maps.app.goo.gl/iBiKXi45sJ99vrV69';
export const DEFAULT_GOOGLE_SEARCH_REVIEWS_URL =
  'https://www.google.com/search?q=Siddhi+Farm+Resort+%26+Water+Park+Nira+reviews';

const ALLOWED_GOOGLE_HOSTS = new Set([
  'google.com',
  'www.google.com',
  'google.co.in',
  'www.google.co.in',
  'maps.google.com',
  'search.google.com',
  'business.google.com',
  'maps.app.goo.gl',
  'goo.gl',
  'g.page',
  'www.g.page',
]);

export const DEFAULT_GOOGLE_REVIEW_HIGHLIGHTS = Object.freeze([
  {
    id: 'greenery-setting',
    title: 'Greenery & Setting',
    badge: 'Hilltop Escape',
    quote: 'Guests highlight its hilltop setting, lush greenery, and cool evening weather as a relaxing break from city rush.',
  },
  {
    id: 'food-hospitality',
    title: 'Food & Hospitality',
    badge: 'Guest Favorite',
    quote: 'Reviewers repeatedly praise the tasty food and helpful, polite staff across the resort and dining areas.',
  },
  {
    id: 'activities-space',
    title: 'Activities & Water Park',
    badge: 'Family & Groups',
    quote: 'Visitors enjoy the large swimming pool, water park zones, spacious rooms/halls, cricket, badminton & kid-friendly activities.',
  },
]);

export const DEFAULT_GOOGLE_REVIEWS_CONFIG = Object.freeze({
  enabled: true,
  businessName: 'Siddhi Farm Resort & Water Park',
  locationLine: 'Jejuri Road, Nira, Maharashtra',
  rating: 4.9,
  reviewCount: 103,
  headline: 'Rated 4.9 ★ on Google',
  subheading: 'Loved by 100+ families, day-tour groups, and celebration guests — read verified reviews or share yours in one tap.',
  writeReviewUrl: DEFAULT_GOOGLE_MAPS_LISTING_URL,
  readReviewsUrl: DEFAULT_GOOGLE_SEARCH_REVIEWS_URL,
  highlights: DEFAULT_GOOGLE_REVIEW_HIGHLIGHTS,
});

function clampBoundedString(value, maxLen, fallback = '') {
  const clean = String(value ?? '').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

/**
 * Accepts only genuine http(s) Google domains (`google.com`, `maps.app.goo.gl`, `g.page`, etc.)
 * to block XSS/open redirects while supporting direct Write-a-Review links.
 *
 * @param {string} rawUrl
 * @param {string} [fallbackUrl]
 * @returns {string}
 */
export function sanitizeGoogleReviewUrl(rawUrl, fallbackUrl = DEFAULT_GOOGLE_MAPS_LISTING_URL) {
  const raw = String(rawUrl ?? '').trim();
  if (!raw) return fallbackUrl;

  const candidate = /^(google\.|www\.google\.|maps\.|search\.google\.|g\.page)/i.test(raw)
    ? `https://${raw}`
    : raw;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallbackUrl;
    }
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_GOOGLE_HOSTS.has(host)) {
      return fallbackUrl;
    }
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return fallbackUrl;
  }
}

/**
 * Normalizes `google_reviews` settings persisted in `public.settings`.
 *
 * @param {Object|null|undefined} rawConfig
 * @returns {Object}
 */
export function normalizeGoogleReviewsConfig(rawConfig) {
  const src = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const parsedRating = Number(src.rating);
  const rating = Number.isFinite(parsedRating)
    ? Math.round(Math.min(5, Math.max(1, parsedRating)) * 10) / 10
    : DEFAULT_GOOGLE_REVIEWS_CONFIG.rating;

  const parsedCount = Number(src.reviewCount);
  const reviewCount = Number.isFinite(parsedCount) && parsedCount >= 0
    ? Math.round(parsedCount)
    : DEFAULT_GOOGLE_REVIEWS_CONFIG.reviewCount;

  const rawHighlights = Array.isArray(src.highlights) && src.highlights.length
    ? src.highlights.slice(0, 6)
    : DEFAULT_GOOGLE_REVIEW_HIGHLIGHTS;

  const highlights = rawHighlights.map((item, idx) => {
    const preset = DEFAULT_GOOGLE_REVIEW_HIGHLIGHTS[idx % DEFAULT_GOOGLE_REVIEW_HIGHLIGHTS.length];
    const obj = item && typeof item === 'object' ? item : {};
    return {
      id: clampBoundedString(obj.id, 40, preset.id).replace(/[^a-zA-Z0-9_-]/g, '') || `highlight-${idx + 1}`,
      title: clampBoundedString(obj.title, 60, preset.title),
      badge: clampBoundedString(obj.badge, 32, preset.badge),
      quote: clampBoundedString(obj.quote, 220, preset.quote),
    };
  });

  return {
    enabled: src.enabled !== false,
    businessName: clampBoundedString(src.businessName, 80, DEFAULT_GOOGLE_REVIEWS_CONFIG.businessName),
    locationLine: clampBoundedString(src.locationLine, 80, DEFAULT_GOOGLE_REVIEWS_CONFIG.locationLine),
    rating,
    reviewCount,
    headline: clampBoundedString(src.headline, 80, `Rated ${rating.toFixed(1)} ★ on Google`),
    subheading: clampBoundedString(src.subheading, 220, DEFAULT_GOOGLE_REVIEWS_CONFIG.subheading),
    writeReviewUrl: sanitizeGoogleReviewUrl(src.writeReviewUrl, DEFAULT_GOOGLE_MAPS_LISTING_URL),
    readReviewsUrl: sanitizeGoogleReviewUrl(src.readReviewsUrl, DEFAULT_GOOGLE_SEARCH_REVIEWS_URL),
    highlights,
  };
}
