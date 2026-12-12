/**
 * @file waterpark-pass-crypto.js
 * @description Server-side HMAC-SHA256 signing, constant-time verification,
 *              and PNG/DataURL QR generation for Water Park Entry & Lunch passes.
 */

import crypto from 'crypto'
import QRCode from 'qrcode'
import { getPublicAppUrl } from './app-url.js'

const TOKEN_VERSION = 'v1'

function getSigningSecret() {
  return (
    process.env.WATERPARK_PASS_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    'siddhi-farms-waterpark-pass-fallback-secret-2026'
  )
}

function computeSignature(bookingId) {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${TOKEN_VERSION}:${bookingId}`)
    .digest('base64url')
    .slice(0, 22)
}

/**
 * Generates an unforgeable HMAC-signed QR token for a Water Park booking ID.
 */
export function signWaterParkPassToken(bookingId) {
  const cleanId = String(bookingId || '').trim()
  if (!cleanId) return ''
  return `${cleanId}.${computeSignature(cleanId)}`
}

/**
 * Verifies a signed Water Park QR token using `crypto.timingSafeEqual`.
 * @returns {{ valid: boolean, bookingId?: string, reason?: string }}
 */
export function verifyWaterParkPassToken(token) {
  const raw = String(token || '').trim()
  const dotIdx = raw.lastIndexOf('.')
  if (!raw || dotIdx <= 0 || dotIdx === raw.length - 1) {
    return { valid: false, reason: 'malformed-token' }
  }

  const bookingId = raw.slice(0, dotIdx)
  const actualSig = raw.slice(dotIdx + 1)
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(bookingId)) {
    return { valid: false, reason: 'invalid-booking-id' }
  }

  const expectedSig = computeSignature(bookingId)
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  const actualBuf = Buffer.from(actualSig, 'utf8')

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: 'signature-mismatch' }
  }

  return { valid: true, bookingId }
}

/**
 * Builds the scannable verification pass URL encoded inside the QR matrix.
 */
export function buildWaterParkPassUrl(bookingId, appUrl = '') {
  const token = signWaterParkPassToken(bookingId)
  if (!token) return ''
  return `${getPublicAppUrl(appUrl)}/pass?t=${encodeURIComponent(token)}`
}

/**
 * Renders a crisp PNG buffer of the signed Water Park Entry & Lunch QR pass (for confirmation emails).
 */
export async function generateWaterParkPassQrBuffer(bookingId, appUrl = '') {
  const url = buildWaterParkPassUrl(bookingId, appUrl)
  return QRCode.toBuffer(url, {
    type: 'png',
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#173d35',
      light: '#ffffff',
    },
  })
}

/**
 * Renders a Data URL (`data:image/png;base64,...`) of the QR pass.
 */
export async function generateWaterParkPassQrDataUrl(bookingId, appUrl = '') {
  const url = buildWaterParkPassUrl(bookingId, appUrl)
  return QRCode.toDataURL(url, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#173d35',
      light: '#ffffff',
    },
  })
}
