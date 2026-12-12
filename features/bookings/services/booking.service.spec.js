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
  })
})
