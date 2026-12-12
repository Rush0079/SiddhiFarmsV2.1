/**
 * @file payment.model.js
 * @description Data model and schemas for Razorpay and Direct UPI payments.
 */

export const PaymentMethod = {
  RAZORPAY: 'razorpay',
  UPI: 'upi',
}

export const PaymentClaimStatus = {
  IDLE: 'idle',
  SENDING: 'sending',
  DONE: 'done',
  ERROR: 'error',
}

/**
 * Checks whether direct UPI / QR code payment is configured.
 * @param {Object|null|undefined} config
 * @returns {boolean}
 */
export function hasUpiPaymentOption(config) {
  if (!config || typeof config !== 'object') return false
  return Boolean(String(config.qrUrl || '').trim() || String(config.upiId || '').trim())
}

/**
 * Builds UPI deep-link URI for mobile checkout
 * @param {Object} options
 * @param {string} options.upiId
 * @param {string} options.upiName
 * @param {number} options.amount
 * @param {string} options.bookingId
 * @returns {string|null}
 */
export function buildUpiDeepLink({ upiId, upiName, amount, bookingId }) {
  const cleanUpiId = String(upiId || '').trim()
  if (!cleanUpiId) return null
  const cleanName = String(upiName || '').trim() || 'Siddhi Farms Resort and Water Park'
  const safeAmount = Number(amount) || 0
  return `upi://pay?pa=${encodeURIComponent(cleanUpiId)}&pn=${encodeURIComponent(cleanName)}&am=${safeAmount}&cu=INR&tn=${encodeURIComponent(`Booking ${bookingId}`)}`
}
