/**
 * @file booking.service.js
 * @description API service for managing bookings, date availability, and reservation lifecycles.
 */

export class BookingService {
  /**
   * Fetch all bookings for admin management
   * @returns {Promise<{ success: boolean, bookings?: Array, error?: string }>}
   */
  static async getBookings() {
    try {
      console.log('[BOOKING:SERVICE:GET_ALL] Fetching reservations')
      const res = await fetch('/api/bookings', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to fetch bookings' }
      }
      return { success: true, bookings: data.bookings || data || [] }
    } catch (err) {
      console.error('[BOOKING:SERVICE:ERROR]', err)
      return { success: false, error: err.message }
    }
  }

  /**
   * Update reservation status (confirm, cancel, etc.)
   * @param {string} bookingId
   * @param {string} status
   * @returns {Promise<{ success: boolean, error?: string }>}
   */
  static async updateStatus(bookingId, status) {
    try {
      console.log(`[BOOKING:SERVICE:UPDATE] Updating booking ${bookingId} to ${status}`)
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json()
      if (!res.ok) {
        return { success: false, error: data.error || 'Status update failed' }
      }
      return { success: true }
    } catch (err) {
      console.error('[BOOKING:SERVICE:UPDATE_FAIL]', err)
      return { success: false, error: err.message }
    }
  }

  /**
   * Re-dispatch the owner email with the 30-day Excel booking ledger for a paid booking
   * @param {string} bookingId
   * @param {Object} [options]
   * @param {boolean} [options.sendCustomer=false]
   * @returns {Promise<{ success: boolean, email?: Object, error?: string }>}
   */
  static async resendOwnerReport(bookingId, { sendCustomer = false } = {}) {
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/resend-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendCustomer }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        return { success: false, email: data.email, error: data.error || 'Failed to resend Excel report' }
      }
      return { success: true, email: data.email }
    } catch (err) {
      console.error('[BOOKING:SERVICE:RESEND_REPORT_FAIL]', err)
      return { success: false, error: err.message }
    }
  }

  /**
   * Dispatch confirmed WhatsApp Business API confirmation + invoice + location + terms to customer
   * @param {string} bookingId
   * @returns {Promise<{ success: boolean, whatsapp?: Object, error?: string }>}
   */
  static async sendWhatsAppConfirmation(bookingId) {
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/send-whatsapp`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        return { success: false, whatsapp: data.whatsapp, error: data.error || 'Failed to send WhatsApp message' }
      }
      return { success: true, whatsapp: data.whatsapp }
    } catch (err) {
      console.error('[BOOKING:SERVICE:WHATSAPP_FAIL]', err)
      return { success: false, error: err.message }
    }
  }

  /**
   * Check if requested dates are available
   * @param {string} checkIn
   * @param {string} checkOut
   * @returns {Promise<{ available: boolean, error?: string }>}
   */
  static async checkAvailability(checkIn, checkOut) {
    try {
      const params = new URLSearchParams({ checkIn, checkOut })
      const res = await fetch(`/api/availability?${params.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        return { available: false, error: data.error }
      }
      return { available: Boolean(data.available) }
    } catch (err) {
      return { available: false, error: 'Availability check failed' }
    }
  }
}
