/**
 * @file booking-form.spec.js
 * @description Unit test suite for BookingForm presets and step models.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  BookingFormSteps,
  SHORT_STAY_PRESETS,
  BookingFormDefaults,
  BookingModalModes,
  WATER_PARK_SERVICE,
  getServicesForMode,
  getBookingModalCopy,
  formatPendingBookingSummary,
} from './booking-form.model.js'

describe('BookingForm Component Suite', () => {
  test('SHORT_STAY_PRESETS has valid hours and labels', () => {
    assert.ok(Array.isArray(SHORT_STAY_PRESETS))
    assert.ok(SHORT_STAY_PRESETS.length >= 3)
    SHORT_STAY_PRESETS.forEach(preset => {
      assert.strictEqual(typeof preset.hours, 'number')
      assert.strictEqual(typeof preset.label, 'string')
    })
  })

  test('BookingFormSteps contains complete sequence', () => {
    assert.strictEqual(BookingFormSteps.DETAILS, 1)
    assert.strictEqual(BookingFormSteps.PAYMENT, 3)
  })

  test('BookingFormDefaults contains title & subtitle', () => {
    assert.ok(BookingFormDefaults.TITLE.length > 0)
    assert.ok(BookingFormDefaults.SUBTITLE.length > 0)
  })

  test('getServicesForMode excludes Water Park from resort mode and isolates it in water_park mode', () => {
    const all = [
      'Master Bedroom',
      '2 BHK Villa',
      '4 BHK Villa',
      'One Day Tour',
      'Water Park',
      'Wedding Ceremony',
    ]
    const resortServices = getServicesForMode(all, BookingModalModes.RESORT)
    assert.strictEqual(resortServices.includes(WATER_PARK_SERVICE), false)
    assert.strictEqual(resortServices.includes('Mini Water Park'), false)
    assert.ok(resortServices.includes('Master Bedroom'))
    assert.ok(resortServices.includes('Wedding Ceremony'))

    const waterParkServices = getServicesForMode(all, BookingModalModes.WATER_PARK)
    assert.deepStrictEqual(waterParkServices, [WATER_PARK_SERVICE])

    assert.strictEqual(getBookingModalCopy(BookingModalModes.RESORT).title, 'Resort & Event Bookings')
    assert.strictEqual(getBookingModalCopy(BookingModalModes.WATER_PARK).title, 'Water Park Bookings')
  })

  test('formatPendingBookingSummary formats Water Park, Event, Short Stay, and Overnight labels accurately', () => {
    assert.strictEqual(
      formatPendingBookingSummary({ service: 'Water Park', guests: 8, nights: 1 }),
      '8 guests · Day Pass (09:30 AM – 06:00 PM)'
    )
    assert.strictEqual(
      formatPendingBookingSummary({ service: 'Wedding Ceremony', guests: 120, nights: 1 }),
      '1 day event · 120 guests'
    )
    assert.strictEqual(
      formatPendingBookingSummary({ service: 'Master Bedroom', stay_type: 'short_stay', guests: 2, nights: 1 }),
      'Day Use / Short Stay · 2 guests'
    )
    assert.strictEqual(
      formatPendingBookingSummary({ service: '2 BHK Villa', guests: 6, nights: 2 }),
      '2 nights · 6 guests'
    )
  })
})
