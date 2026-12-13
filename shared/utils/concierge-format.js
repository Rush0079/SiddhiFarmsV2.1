const CONCIERGE_HIDDEN_PREFIXES = ['/login', '/signup', '/jarvis', '/admin', '/pass', '/invoice']

/**
 * Determines whether the floating AI Concierge widget should stay hidden
 * on utility, auth, pass, invoice, and staff/admin routes.
 *
 * @param {string | null | undefined} pathname
 * @returns {boolean}
 */
export function shouldHideConcierge(pathname) {
  if (!pathname) return false
  return CONCIERGE_HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

/**
 * Escapes raw HTML entities before applying safe markdown emphasis and line-break formatting.
 *
 * @param {string | null | undefined} content
 * @returns {string}
 */
export function formatConciergeHtml(content) {
  const escaped = String(content ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')

  return escaped
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<strong>$1</strong>')
    .replace(/•\s/g, '• ')
    .replace(/\n/g, '<br />')
}
