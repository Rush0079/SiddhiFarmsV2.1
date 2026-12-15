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
  mergeAuthorizedReportRecipients,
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
    const resortResult = await buildPaidBookingMailPayloads({
      booking: { ...sampleBooking, service: '2 BHK Villa', email: 'test.dev+guest@gmail.com' },
      last30DaysBookings: [sampleBooking],
      paymentSource: 'Razorpay',
      fromAddress: 'Siddhi Farms Resort and Water Park <noreply@siddhi.com>',
      owners: ['owner@siddhifarms.com', 'testdev@gmail.com'],
      sendCustomer: true,
      sendOwners: true,
    })

    // Non-waterpark guest mail has strictly ZERO attachments, cc, or bcc
    assert.ok(resortResult.guestMail)
    assert.strictEqual(resortResult.guestMail.to, 'test.dev+guest@gmail.com')
    assert.strictEqual(resortResult.guestMail.attachments, undefined)
    assert.strictEqual(resortResult.guestMail.cc, undefined)
    assert.strictEqual(resortResult.guestMail.bcc, undefined)
    assert.ok(resortResult.guestMail.subject.startsWith('Payment received — booking SFR-MAIL01'))
    assert.ok(resortResult.guestMail.html.includes('Booking Terms & House Rules'))
    assert.ok(resortResult.guestMail.html.includes('Open Siddhi Farms Resort and Water Park in Google Maps'))

    // Owner Excel mail goes ONLY to non-customer owner email(s)
    assert.strictEqual(resortResult.ownerMails.length, 1)
    assert.strictEqual(resortResult.ownerMails[0].to, 'owner@siddhifarms.com')
    assert.strictEqual(resortResult.ownerMails[0].attachments.length, 1)
    assert.ok(resortResult.ownerMails[0].attachments[0].filename.endsWith('.xlsx'))
    assert.ok(Buffer.isBuffer(resortResult.ownerMails[0].attachments[0].content))
    assert.deepStrictEqual(resortResult.skippedOwnerMatches, ['testdev@gmail.com'])

    // Water Park paid guest mail embeds ONLY inline QR pass PNG (never .xlsx!)
    const wpResult = await buildPaidBookingMailPayloads({
      booking: { ...sampleBooking, service: 'Water Park', guests: 8, email: 'guest8@example.com' },
      last30DaysBookings: [sampleBooking],
      paymentSource: 'Razorpay',
      fromAddress: 'Siddhi Farms Resort and Water Park <noreply@siddhi.com>',
      owners: ['owner@siddhifarms.com'],
      sendCustomer: true,
      sendOwners: true,
    })
    assert.strictEqual(wpResult.guestMail.attachments.length, 1)
    assert.strictEqual(wpResult.guestMail.attachments[0].contentType, 'image/png')
    assert.strictEqual(wpResult.guestMail.attachments[0].cid, 'waterpark-pass-qr')
    assert.strictEqual(wpResult.guestMail.attachments.some((a) => String(a.filename).endsWith('.xlsx')), false)
    assert.ok(wpResult.guestMail.html.includes('Admits 8 Guest(s)'))
    assert.ok(wpResult.guestMail.html.includes('cid:waterpark-pass-qr'))
  })

  test('mergeAuthorizedReportRecipients includes primary/secondary super_admin & manager only (excludes staff/customer)', () => {
    const merged = mergeAuthorizedReportRecipients({
      profileRows: [
        { email: 'primary.owner@siddhi.com', role: 'super_admin' },
        { email: 'secondary.admin@siddhi.com', role: 'super_admin' },
        { email: 'resort.manager@siddhi.com', role: 'manager' },
        { email: 'gate.staff@siddhi.com', role: 'staff' },
        { email: 'guest@example.com', role: 'customer' },
      ],
      envOwners: ['primary.owner@siddhi.com', 'gate.staff@siddhi.com', 'guest@example.com'],
    })

    assert.deepStrictEqual(merged, [
      'primary.owner@siddhi.com',
      'secondary.admin@siddhi.com',
      'resort.manager@siddhi.com',
    ])
  })

  test('partial payment emails include partial installment details for guest without Excel and full XLSX for secondary admin & manager', async () => {
    const partialBooking = {
      ...sampleBooking,
      id: 'SFR-PART99',
      service: '2 BHK Villa',
      amount: 9500,
      total_amount: 9500,
      paid_amount: 3500,
      pending_amount: 6000,
      paid: true,
      payment_status: 'advance',
    }
    const payload = await buildPaidBookingMailPayloads({
      booking: partialBooking,
      last30DaysBookings: [partialBooking],
      paymentSource: 'Partial payment (Cash at Entrance)',
      fromAddress: 'Siddhi Farms Resort and Water Park <noreply@siddhi.com>',
      owners: ['primary@siddhi.com', 'secondary.admin@siddhi.com', 'manager@siddhi.com'],
      partialPaidNow: 3500,
      sendCustomer: true,
      sendOwners: true,
    })

    assert.ok(payload.guestMail.subject.includes('Partial payment'))
    assert.strictEqual(payload.guestMail.attachments, undefined)
    assert.ok(payload.guestMail.html.includes('Payment received now'))
    assert.ok(payload.guestMail.html.includes('Pending balance'))
    assert.ok(payload.guestMail.html.includes('instagram.com/siddhi_farm_resort'))
    assert.strictEqual(payload.ownerMails[0].html.includes('Follow &amp; Tag @'), false)
    assert.strictEqual(payload.ownerMails.length, 3)
    assert.ok(payload.ownerMails.every((m) => m.attachments[0]?.filename.endsWith('.xlsx')))
  })
})
