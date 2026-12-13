import nodemailer from 'nodemailer'

const transporterPool = new Map()

/**
 * Resolves configured Gmail SMTP credentials and sender header.
 *
 * @returns {{ user: string, appPassword: string, fromEmail: string }}
 */
export function getGmailConfig() {
  const user = process.env.GMAIL_USER?.trim() || ''
  const appPassword = (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASSWORD)?.trim() || ''
  const fromEmail = process.env.GMAIL_FROM?.trim() || user
  return { user, appPassword, fromEmail }
}

/**
 * Returns a pooled Gmail Nodemailer transporter keyed by credential pair so
 * concurrent OTP, booking confirmation, and campaign sends reuse persistent TLS sockets.
 *
 * @param {string} [userOverride]
 * @param {string} [passOverride]
 * @returns {import('nodemailer').Transporter|null}
 */
export function getPooledGmailTransporter(userOverride, passOverride) {
  const config = getGmailConfig()
  const user = (userOverride ?? config.user).trim()
  const appPassword = (passOverride ?? config.appPassword).trim()
  if (!user || !appPassword) return null

  const cacheKey = `${user}\0${appPassword}`
  const existing = transporterPool.get(cacheKey)
  if (existing) return existing

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    connectionTimeout: 10000,
    auth: { user, pass: appPassword },
  })

  // Bound the pool in case credentials rotate at runtime.
  if (transporterPool.size >= 4) transporterPool.clear()
  transporterPool.set(cacheKey, transporter)
  return transporter
}
