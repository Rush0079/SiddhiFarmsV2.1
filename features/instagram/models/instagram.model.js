/**
 * @file features/instagram/models/instagram.model.js
 * @description Pure domain helpers for Instagram showcase configuration,
 * URL sanitization, guest tag prompts, and Bio/Story booking deep links.
 */

export const DEFAULT_INSTAGRAM_HANDLE = 'siddhi_farm_resort';
export const DEFAULT_INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/siddhi_farm_resort';
export const MAX_INSTAGRAM_HIGHLIGHTS = 8;

const ALLOWED_INSTAGRAM_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
  'instagr.am',
  'www.instagr.am',
]);

export const DEFAULT_INSTAGRAM_HIGHLIGHTS = Object.freeze([
  {
    id: 'highlight-waterpark',
    title: 'Splash & Slides Weekend',
    category: 'Water Park Reel',
    caption: 'Cool off at the Siddhi Farms Water Park with wave-style pools and family splash zones.',
    url: DEFAULT_INSTAGRAM_PROFILE_URL,
    imageUrl: '/siddhi/page-14.jpg',
  },
  {
    id: 'highlight-farmhouse',
    title: 'Morning Mist at the Lawn',
    category: 'Farm Stay',
    caption: 'Slow mornings surrounded by 10 acres of mango groves, breeze, and open skies near Pune.',
    url: DEFAULT_INSTAGRAM_PROFILE_URL,
    imageUrl: '/siddhi/page-06.jpg',
  },
  {
    id: 'highlight-villa',
    title: 'Private Villa Evenings',
    category: 'Luxury Villas',
    caption: 'Poolside family getaways with homestyle agro-tourism dining and sunset views.',
    url: DEFAULT_INSTAGRAM_PROFILE_URL,
    imageUrl: '/siddhi/page-08.jpg',
  },
  {
    id: 'highlight-events',
    title: 'Golden Hour Celebrations',
    category: 'Weddings & Events',
    caption: 'Open-air celebration lawns dressed in warm lights for birthdays, engagements, and reunions.',
    url: DEFAULT_INSTAGRAM_PROFILE_URL,
    imageUrl: '/siddhi/page-22.jpg',
  },
]);

export const DEFAULT_INSTAGRAM_SHOWCASE = Object.freeze({
  enabled: true,
  handle: DEFAULT_INSTAGRAM_HANDLE,
  profileUrl: DEFAULT_INSTAGRAM_PROFILE_URL,
  headline: 'Moments at @siddhi_farm_resort',
  subheading: 'Daily Reels, weekend water park splashes, and real guest celebrations — tag us to be featured.',
  tagPromptTitle: 'Share Your Visit & Tag Us',
  tagPromptText: 'Posted a Reel or Story from Siddhi Farms? Tag @siddhi_farm_resort for a Story shoutout on our page!',
  highlights: DEFAULT_INSTAGRAM_HIGHLIGHTS,
});

function trimBounded(value, maxLen, fallback = '') {
  const clean = String(value ?? '').trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

/**
 * Normalizes an Instagram username/handle or URL into a clean lowercase handle.
 *
 * @param {string} raw
 * @returns {string}
 */
export function normalizeInstagramHandle(raw) {
  let text = String(raw ?? '').trim();
  if (!text) return DEFAULT_INSTAGRAM_HANDLE;

  if (/^https?:\/\//i.test(text)) {
    try {
      const parsed = new URL(text);
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      text = seg;
    } catch {
      return DEFAULT_INSTAGRAM_HANDLE;
    }
  }

  text = text.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 30);
  if (!text || ['reel', 'reels', 'p', 'stories', 'explore'].includes(text)) {
    return DEFAULT_INSTAGRAM_HANDLE;
  }
  return text;
}

/**
 * Builds canonical Instagram profile URL from a handle.
 *
 * @param {string} handleOrRaw
 * @returns {string}
 */
export function buildInstagramProfileUrl(handleOrRaw) {
  return `https://www.instagram.com/${normalizeInstagramHandle(handleOrRaw)}`;
}

/**
 * Accepts only genuine http(s) Instagram domain URLs to prevent XSS/open redirects.
 *
 * @param {string} rawUrl
 * @param {string} [fallbackUrl]
 * @returns {string}
 */
export function sanitizeInstagramUrl(rawUrl, fallbackUrl = DEFAULT_INSTAGRAM_PROFILE_URL) {
  const raw = String(rawUrl ?? '').trim();
  if (!raw) return fallbackUrl;

  const candidate = raw.startsWith('instagram.com') || raw.startsWith('www.instagram.com')
    ? `https://${raw}`
    : raw;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallbackUrl;
    }
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_INSTAGRAM_HOSTS.has(host)) {
      return fallbackUrl;
    }
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return fallbackUrl;
  }
}

/**
 * Accepts safe relative asset paths (`/siddhi/...`) or `http(s):` media URLs.
 *
 * @param {string} rawUrl
 * @param {string} [fallback]
 * @returns {string}
 */
export function sanitizeMediaUrl(rawUrl, fallback = '/siddhi/page-14.jpg') {
  const raw = String(rawUrl ?? '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw.slice(0, 500);
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // reject malformed URLs
  }
  return fallback;
}

/**
 * Normalizes a single Instagram showcase highlight card.
 *
 * @param {Object} item
 * @param {number} [index]
 * @param {string} [fallbackProfileUrl]
 * @returns {{ id: string, title: string, category: string, caption: string, url: string, imageUrl: string }}
 */
export function normalizeInstagramHighlight(item, index = 0, fallbackProfileUrl = DEFAULT_INSTAGRAM_PROFILE_URL) {
  const preset = DEFAULT_INSTAGRAM_HIGHLIGHTS[index % DEFAULT_INSTAGRAM_HIGHLIGHTS.length];
  const src = item && typeof item === 'object' ? item : {};
  const id = trimBounded(src.id, 48, `highlight-${index + 1}`).replace(/[^a-zA-Z0-9_-]/g, '') || `highlight-${index + 1}`;
  return {
    id,
    title: trimBounded(src.title, 60, preset.title),
    category: trimBounded(src.category, 32, preset.category),
    caption: trimBounded(src.caption, 180, preset.caption),
    url: sanitizeInstagramUrl(src.url, fallbackProfileUrl),
    imageUrl: sanitizeMediaUrl(src.imageUrl, preset.imageUrl),
  };
}

/**
 * Normalizes complete `instagram_showcase` settings stored in `public.settings`.
 *
 * @param {Object|null|undefined} rawConfig
 * @returns {Object}
 */
export function normalizeInstagramShowcase(rawConfig) {
  const src = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const handle = normalizeInstagramHandle(src.handle || src.profileUrl);
  const derivedProfileUrl = buildInstagramProfileUrl(handle);
  const profileUrl = sanitizeInstagramUrl(src.profileUrl, derivedProfileUrl) || derivedProfileUrl;

  const hasExplicitHighlights = Array.isArray(src.highlights);
  const rawHighlights = hasExplicitHighlights ? src.highlights : DEFAULT_INSTAGRAM_HIGHLIGHTS;
  const highlights = rawHighlights
    .slice(0, MAX_INSTAGRAM_HIGHLIGHTS)
    .map((item, idx) => normalizeInstagramHighlight(item, idx, profileUrl));

  return {
    enabled: src.enabled !== false,
    handle,
    profileUrl,
    headline: trimBounded(src.headline, 80, `Moments at @${handle}`),
    subheading: trimBounded(src.subheading, 220, DEFAULT_INSTAGRAM_SHOWCASE.subheading),
    tagPromptTitle: trimBounded(src.tagPromptTitle, 64, DEFAULT_INSTAGRAM_SHOWCASE.tagPromptTitle),
    tagPromptText: trimBounded(
      src.tagPromptText,
      200,
      `Posted a Reel or Story from Siddhi Farms? Tag @${handle} for a Story shoutout on our page!`
    ),
    highlights,
  };
}

/**
 * Extracts Instagram Bio / Story booking deep link parameters from URL query string.
 * Supports `?book=water_park`, `?book=resort`, and `&promo=CODE` / `&coupon=CODE`.
 *
 * @param {string|URLSearchParams} searchInput
 * @returns {{ mode: 'water_park'|'resort'|null, promoCode: string }}
 */
export function parseBookingDeepLinkParams(searchInput) {
  if (!searchInput) return { mode: null, promoCode: '' };
  let params;
  try {
    params = typeof URLSearchParams !== 'undefined' && searchInput instanceof URLSearchParams
      ? searchInput
      : new URLSearchParams(String(searchInput).startsWith('?') ? String(searchInput) : `?${String(searchInput)}`);
  } catch {
    return { mode: null, promoCode: '' };
  }

  const rawMode = String(params.get('book') || params.get('booking') || params.get('mode') || '')
    .trim()
    .toLowerCase();

  let mode = null;
  if (['water_park', 'waterpark', 'water-park', 'wp', 'water'].includes(rawMode)) {
    mode = 'water_park';
  } else if (['resort', 'event', 'events', 'villa', 'stay', 'resort_event'].includes(rawMode)) {
    mode = 'resort';
  }

  const rawPromo = String(params.get('promo') || params.get('coupon') || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  return { mode, promoCode: rawPromo };
}

/**
 * Generates copy-ready Instagram Bio & Story sticker booking links.
 *
 * @param {string} [baseOrigin]
 * @param {string} [promoCode]
 * @returns {Array<{ key: string, label: string, url: string }>}
 */
export function buildInstagramBookingDeepLinks(baseOrigin = 'https://siddhi-farms-v2-1.vercel.app', promoCode = '') {
  let cleanOrigin = 'https://siddhi-farms-v2-1.vercel.app';
  const rawOrigin = String(baseOrigin || '').trim();
  if (rawOrigin) {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        cleanOrigin = parsed.origin;
      }
    } catch {
      // preserve default safe origin
    }
  }

  const cleanPromo = String(promoCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  const promoSuffix = cleanPromo ? `&promo=${encodeURIComponent(cleanPromo)}` : '';

  return [
    {
      key: 'water_park',
      label: 'Water Park Bio / Story Link',
      url: `${cleanOrigin}/?book=water_park${promoSuffix}`,
    },
    {
      key: 'resort',
      label: 'Resort & Event Bio / Story Link',
      url: `${cleanOrigin}/?book=resort${promoSuffix}`,
    },
  ];
}
