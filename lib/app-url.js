function withHttpsPrefix(hostOrUrl) {
  const value = String(hostOrUrl || '').trim().replace(/\/+$/, '')
  if (!value) return ''
  return /^https?:\/\//i.test(value) ? value : `https://${value}`
}

/**
 * Resolves the canonical public origin for customer-facing invoices, payment links, and QR passes.
 * Prefers explicit `appUrl`, then `NEXT_PUBLIC_APP_URL`, then browser origin, then Vercel production domain.
 */
export function getPublicAppUrl(appUrl = '') {
  const explicit = withHttpsPrefix(appUrl)
  if (explicit) return explicit

  const configured = withHttpsPrefix(process.env.NEXT_PUBLIC_APP_URL)
  if (configured) return configured

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '')
  }

  const productionHost = withHttpsPrefix(process.env.VERCEL_PROJECT_PRODUCTION_URL)
  if (productionHost) return productionHost

  const deploymentHost = withHttpsPrefix(process.env.VERCEL_URL)
  if (deploymentHost) return deploymentHost

  return 'http://localhost:3000'
}
