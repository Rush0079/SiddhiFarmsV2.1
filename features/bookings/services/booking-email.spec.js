/**
 * @file booking-email.spec.js
 * @description Unit tests guaranteeing customer invoice emails never carry owner Excel ledgers,
 *              even when booking.email matches or aliases an OWNER_EMAILS address.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  normalizeEmailAddress,
  isSameMailbox,
  partitionBookingEmailRecipients,
  buildPaidBookingMailPayloads,
} from '../../../lib/booking-email.js'

describe('Booking Email Isolation & Excel Attachment Security Suite', () => {
  const sampleBooking = {
    id: 'SFR-MAIL01',
    name: 'Aarav Kulkarni',
    email: 'customer@example.com',
    phone: '9876543210',
    service: 'Water Park',
    check_in: '2026-12-20',
    check_out: '2026-12-20',
    check_in_time: '09:30',
    check_out_time: '18:00',
    guests: 3,
    nights: 1,
    amount: 2850,
    total_amount: 2850,
    paid_amount: 2850,
    pending_amount: 0,
    paid: true,
    created_at: '2026-12-12T10:00:00.000Z',
  }

  test('normalizeEmailAddress & isSameMailbox canonicalize Gmail aliases and display-name formats', () => {
    assert.strictEqual(normalizeEmailAddress('Siddhi Owner <Owner@Siddhi.com>'), 'owner@siddhi.com')
    assert.strictEqual(normalizeEmailAddress('not-an-email'), '')
    assert.strictEqual(isSameMailbox('First.Last+booking@gmail.com', 'firstlast@googlemail.com'), true)
    assert.strictEqual(isSameMailbox('owner@siddhi.com', 'OWNER@siddhi.com'), true)
    assert.strictEqual(isSameMailbox('customer@yahoo.com', 'owner@yahoo.com'), false)
  })

  test('partitionBookingEmailRecipients excludes matching customer mailbox from owner Excel recipients', () => {
    const separated = partitionBookingEmailRecipients({
      bookingEmail: 'guest@example.com',
      owners: ['owner1@siddhi.com', 'owner2@siddhi.com'],
      sendCustomer: true,
      sendOwners: true,
    })
    assert.strictEqual(separated.customerRecipient, 'guest@example.com')
    assert.deepStrictEqual(separated.ownerRecipients, ['owner1@siddhi.com', 'owner2@siddhi.com'])
    assert.deepStrictEqual(separated.skippedOwnerMatches, [])

    const overlapped = partitionBookingEmailRecipients({
      bookingEmail: 'dev.owner+test@gmail.com',
      owners: ['resort.owner@siddhi.com', 'DevOwner@gmail.com', 'devowner@gmail.com'],
      sendCustomer: true,
      sendOwners: true,
    })
    assert.strictEqual(overlapped.customerRecipient, 'dev.owner+test@gmail.com')
    assert.deepStrictEqual(overlapped.ownerRecipients, ['resort.owner@siddhi.com'])
    assert.deepStrictEqual(overlapped.skippedOwnerMatches, ['devowner@gmail.com'])

    // Admin explicit resend (sendCustomer: false) still reaches all configured owners
    const adminResend = partitionBookingEmailRecipients({
      bookingEmail: 'dev.owner+test@gmail.com',
      owners: ['resort.owner@siddhi.com', 'devowner@gmail.com'],
      sendCustomer: false,
      sendOwners: true,
    })
    assert.strictEqual(adminResend.customerRecipient, '')
    assert.deepStrictEqual(adminResend.ownerRecipients, ['resort.owner@siddhi.com', 'devowner@gmail.com'])
    assert.deepStrictEqual(adminResend.skippedOwnerMatches, [])
  })

  test('buildPaidBookingMailPayloads never attaches xlsx to guestMail and never emails xlsx to booking.email', async () => {
    const result = await buildPaidBookingMailPayloads({
      booking: { ...sampleBooking, email: 'test.dev+guest@gmail.com' },
      last30DaysBookings: [sampleBooking],
      paymentSource: 'Razorpay',
      fromAddress: 'Siddhi Farms Resort and Water Park <noreply@siddhi.com>',
      owners: ['owner@siddhifarms.com', 'testdev@gmail.com'],
      sendCustomer: true,
      sendOwners: true,
    })

    // Guest mail must exist, contain invoice/terms/maps, and strictly NO attachments/cc/bcc
    assert.ok(result.guestMail)
    assert.strictEqual(result.guestMail.to, 'test.dev+guest@gmail.com')
    assert.strictEqual(result.guestMail.attachments, undefined)
    assert.strictEqual(result.guestMail.cc, undefined)
    assert.strictEqual(result.guestMail.bcc, undefined)
    assert.ok(result.guestMail.subject.startsWith('Payment received — booking SFR-MAIL01'))
    assert.ok(result.guestMail.html.includes('Booking Terms & House Rules'))
    assert.ok(result.guestMail.html.includes('Open Siddhi Farms Resort and Water Park in Google Maps'))

    // Owner Excel mail goes ONLY to non-customer owner email(s)
    assert.strictEqual(result.ownerMails.length, 1)
    assert.strictEqual(result.ownerMails[0].to, 'owner@siddhifarms.com')
    assert.strictEqual(result.ownerMails[0].attachments.length, 1)
    assert.ok(result.ownerMails[0].attachments[0].filename.endsWith('.xlsx'))
    assert.ok(Buffer.isBuffer(result.ownerMails[0].attachments[0].content))
    assert.deepStrictEqual(result.skippedOwnerMatches, ['testdev@gmail.com'])
  })
})
