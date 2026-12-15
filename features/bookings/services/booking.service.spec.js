/**
 * @file booking.service.spec.js
 * @description Unit test suite for Booking models, validation, and calculations.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  BookingStatus,
  StayType,
  BookingDefaults,
  validateBookingRequest,
  calculateStayNights,
  summarizeBookingEmailStatus,
  toIstExcelDate,
  formatIstIsoDate,
  getBookingCategory,
  getBookingPaymentTotals,
  computePartialPaymentSettlement,
} from '../models/booking.model.js'

describe('Booking Model & Validation Suite', () => {
  test('BookingStatus contains required states', () => {
    assert.strictEqual(BookingStatus.PENDING, 'pending')
    assert.strictEqual(BookingStatus.CONFIRMED, 'confirmed')
    assert.strictEqual(BookingStatus.CANCELLED, 'cancelled')
  })

  test('validateBookingRequest enforces required fields and valid phone', () => {
    const invalidPhone = validateBookingRequest({
      customerName: 'Aarav Shah',
      phone: '123',
      checkIn: '2026-10-01',
      checkOut: '2026-10-03',
      guests: 2,
    })
    assert.strictEqual(invalidPhone.valid, false)
    assert.ok(invalidPhone.error.includes('10-digit'))

    const valid = validateBookingRequest({
      customerName: 'Aarav Shah',
      phone: '9876543210',
      checkIn: '2026-10-01',
      checkOut: '2026-10-03',
      guests: 2,
    })
    assert.strictEqual(valid.valid, true)
  })

  test('calculateStayNights returns correct night counts', () => {
    assert.strictEqual(calculateStayNights('2026-10-01', '2026-10-04'), 3)
    assert.strictEqual(calculateStayNights('2026-10-01', '2026-10-01'), 1)
  })

  test('summarizeBookingEmailStatus accurately distinguishes owner delivery vs silent skip', () => {
    const ok = summarizeBookingEmailStatus({ sent: true, customer: true, owners: 2 }, 'Payment confirmed')
    assert.strictEqual(ok.deliveredToOwners, true)
    assert.strictEqual(ok.level, 'success')
    assert.ok(ok.message.includes('2 configured owner'))

    const missingOwners = summarizeBookingEmailStatus(
      { sent: true, customer: true, owners: 0, ownerWarning: 'OWNER_EMAILS is not configured' },
      'Payment confirmed'
    )
    assert.strictEqual(missingOwners.deliveredToOwners, false)
    assert.strictEqual(missingOwners.level, 'warning')
    assert.ok(missingOwners.message.includes('OWNER_EMAILS'))

    const alreadyPaid = summarizeBookingEmailStatus({ sent: false, reason: 'already-paid' }, 'Updated')
    assert.strictEqual(alreadyPaid.deliveredToOwners, false)
    assert.strictEqual(alreadyPaid.level, 'info')

    const noPayload = summarizeBookingEmailStatus(null, 'Updated')
    assert.strictEqual(noPayload.deliveredToOwners, false)
    assert.strictEqual(noPayload.level, 'warning')

    const smtpFail = summarizeBookingEmailStatus({ sent: false, reason: 'delivery-failed' }, 'Resend')
    assert.strictEqual(smtpFail.deliveredToOwners, false)
    assert.strictEqual(smtpFail.level, 'warning')
    assert.ok(smtpFail.message.includes('SMTP email delivery failed'))

    const withWhatsAppSent = summarizeBookingEmailStatus(
      {
        sent: true,
        customer: true,
        owners: 1,
        whatsapp: { sent: true, provider: 'meta-cloud-api', mode: 'template' },
      },
      'Payment confirmed'
    )
    assert.strictEqual(withWhatsAppSent.level, 'success')
    assert.ok(withWhatsAppSent.message.includes('Customer WhatsApp confirmation sent via meta-cloud-api (template)'))

    const withWhatsAppError = summarizeBookingEmailStatus(
      {
        sent: true,
        customer: true,
        owners: 1,
        whatsapp: { sent: false, reason: 'meta-api-error', errorMessage: 'Invalid OAuth access token' },
      },
      'Payment confirmed'
    )
    assert.strictEqual(withWhatsAppError.level, 'success')
    assert.ok(withWhatsAppError.message.includes('Invalid OAuth access token'))

    const withheldAllOwners = summarizeBookingEmailStatus(
      {
        sent: true,
        customer: true,
        owners: 0,
        skippedOwnerMatches: 1,
      },
      'Payment confirmed'
    )
    assert.strictEqual(withheldAllOwners.deliveredToOwners, false)
    assert.strictEqual(withheldAllOwners.level, 'info')
    assert.ok(withheldAllOwners.message.includes('without Excel'))
  })

  test('toIstExcelDate converts UTC timestamps into Asia/Kolkata wall-clock Excel dates', () => {
    // 09:48 UTC == 15:18 (03:18 PM) IST
    const afternoon = toIstExcelDate('2026-12-12T09:48:00.000Z')
    assert.strictEqual(afternoon.toISOString(), '2026-12-12T15:18:00.000Z')

    // 18:30 UTC == 00:00 midnight next day in IST (must be hour 0, not 24)
    const midnight = toIstExcelDate('2026-12-12T18:30:00.000Z')
    assert.strictEqual(midnight.toISOString(), '2026-12-13T00:00:00.000Z')

    // Year rollover from UTC Dec 31 evening into Jan 1 IST
    const newYear = toIstExcelDate('2026-12-31T19:15:30.000Z')
    assert.strictEqual(newYear.toISOString(), '2027-01-01T00:45:30.000Z')

    assert.strictEqual(toIstExcelDate(null), null)
    assert.strictEqual(toIstExcelDate(''), null)
    assert.strictEqual(toIstExcelDate('invalid-date'), null)
  })

  test('formatIstIsoDate formats calendar date in Asia/Kolkata', () => {
    assert.strictEqual(formatIstIsoDate('2026-12-12T20:00:00.000Z'), '2026-12-13')
    assert.strictEqual(formatIstIsoDate('2026-12-12T09:48:00.000Z'), '2026-12-12')
    assert.strictEqual(formatIstIsoDate('invalid'), '')
  })

  test('getBookingCategory classifies Water Park vs Resort bookings accurately', () => {
    assert.strictEqual(getBookingCategory({ service: 'Water Park' }), 'Water Park')
    assert.strictEqual(getBookingCategory({ service: 'Mini Water Park' }), 'Water Park')
    assert.strictEqual(getBookingCategory({ service: 'One Day Tour + Mini Water Park' }), 'Water Park')
    assert.strictEqual(getBookingCategory({ service: 'Custom', stay_type: 'water_park' }), 'Water Park')
    assert.strictEqual(getBookingCategory({ service: 'Master Bedroom' }), 'Resort')
    assert.strictEqual(getBookingCategory({ service: '2 BHK Villa' }), 'Resort')
    assert.strictEqual(getBookingCategory({ service: 'One Day Tour' }), 'Resort')
    assert.strictEqual(getBookingCategory({ service: 'Wedding Ceremony' }), 'Resort')
    assert.strictEqual(getBookingCategory(null), 'Resort')
  })

  test('computePartialPaymentSettlement records installment payments cleanly with boundary guards', () => {
    const unpaidBooking = {
      id: 'SFR-PART01',
      amount: 4500,
      total_amount: 4500,
      paid_amount: 0,
      pending_amount: 0,
      paid: false,
    }

    assert.deepStrictEqual(getBookingPaymentTotals(unpaidBooking), {
      totalAmount: 4500,
      paidSoFar: 0,
      remainingBalance: 4500,
    })

    // First cash partial payment at entrance
    const step1 = computePartialPaymentSettlement(unpaidBooking, 1500)
    assert.strictEqual(step1.ok, true)
    assert.strictEqual(step1.received, 1500)
    assert.strictEqual(step1.paidAmount, 1500)
    assert.strictEqual(step1.pendingAmount, 3000)
    assert.strictEqual(step1.paymentStatus, 'advance')
    assert.strictEqual(step1.isFullyPaid, false)

    // Second partial payment settling remaining balance in full
    const updatedBooking = {
      ...unpaidBooking,
      paid: true,
      paid_amount: step1.paidAmount,
      pending_amount: step1.pendingAmount,
      payment_status: step1.paymentStatus,
    }
    const step2 = computePartialPaymentSettlement(updatedBooking, 3000)
    assert.strictEqual(step2.ok, true)
    assert.strictEqual(step2.paidAmount, 4500)
    assert.strictEqual(step2.pendingAmount, 0)
    assert.strictEqual(step2.paymentStatus, 'full')
    assert.strictEqual(step2.isFullyPaid, true)

    // Boundary rejections: 0, negative, NaN, over-balance, and fully-paid bookings
    assert.strictEqual(computePartialPaymentSettlement(unpaidBooking, 0).ok, false)
    assert.strictEqual(computePartialPaymentSettlement(unpaidBooking, -500).ok, false)
    assert.strictEqual(computePartialPaymentSettlement(unpaidBooking, 'abc').ok, false)
    assert.strictEqual(computePartialPaymentSettlement(updatedBooking, 3500).ok, false)
    assert.strictEqual(
      computePartialPaymentSettlement({ ...updatedBooking, paid_amount: 4500, pending_amount: 0 }, 100).ok,
      false
    )
  })
})
