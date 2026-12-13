'use client'

const RECAPTCHA_TIMEOUT_MS = 1500
let recaptchaLoadPromise = null

function ensureRecaptchaScript(siteKey) {
  if (typeof window === 'undefined' || !siteKey) return Promise.resolve(false)
  if (window.grecaptcha?.ready) return Promise.resolve(true)
  if (recaptchaLoadPromise) return recaptchaLoadPromise

  recaptchaLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src*="google.com/recaptcha/api.js"]')
    if (existing) {
      if (window.grecaptcha?.ready) return resolve(true)
      existing.addEventListener('load', () => resolve(Boolean(window.grecaptcha?.ready)), { once: true })
      existing.addEventListener('error', () => resolve(false), { once: true })
      setTimeout(() => resolve(Boolean(window.grecaptcha?.ready)), RECAPTCHA_TIMEOUT_MS)
      return
    }

    const script = document.createElement('script')
    script.src = `https://www.google.com/recaptcha/api.js?render=${siteKey}`
    script.async = true
    script.defer = true
    script.onload = () => resolve(Boolean(window.grecaptcha?.ready))
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })

  return recaptchaLoadPromise
}

/**
 * Warms Google reCAPTCHA script silently so form submissions never wait on CDN download.
 */
export function preloadRecaptcha() {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY
  if (!siteKey || typeof window === 'undefined') return
  ensureRecaptchaScript(siteKey).catch(() => {})
}

/**
 * Executes Google reCAPTCHA v3 and returns token (capped to 1.5s so network hiccups never hang forms).
 */
export async function executeRecaptcha(action = 'submit') {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY
  if (!siteKey || typeof window === 'undefined') return null

  return new Promise((resolve) => {
    let settled = false
    const done = (val) => {
      if (settled) return
      settled = true
      resolve(val)
    }

    const timer = setTimeout(() => done(null), RECAPTCHA_TIMEOUT_MS)

    ensureRecaptchaScript(siteKey)
      .then((loaded) => {
        if (!loaded || !window.grecaptcha?.ready) {
          clearTimeout(timer)
          return done(null)
        }
        window.grecaptcha.ready(() => {
          window.grecaptcha
            .execute(siteKey, { action })
            .then((token) => {
              clearTimeout(timer)
              done(token)
            })
            .catch(() => {
              clearTimeout(timer)
              done(null)
            })
        })
      })
      .catch(() => {
        clearTimeout(timer)
        done(null)
      })
  })
}
