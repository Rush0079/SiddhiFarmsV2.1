/**
 * @file waterpark-pass.spec.js
 * @description Unit test suite for Water Park QR Pass signing, group-of-8 headcount tracking,
 *              dual-gate isolation (Water Park Entry vs Canteen Lunch), and manager RBAC.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import nextConfig from '../../../next.config.js'
import {
  PassLocation,
  StaffGateAccess,
  isWaterParkBooking,
  isWaterParkPassEligible,
  normalizeGateAccess,
  getPermittedLocations,
  canAccessGateLocation,
  computeGateCheckInPlan,
  applyGateAdmission,
  extractPassTokenFromScan,
  SCAN_HISTORY_WINDOW_DAYS,
  buildGateScanHistory,
} from '../models/waterpark-pass.model.js'
import {
  signWaterParkPassToken,
  verifyWaterParkPassToken,
  buildWaterParkPassUrl,
  generateWaterParkPassQrBuffer,
  generateWaterParkPassQrDataUrl,
} from '../../../lib/waterpark-pass-crypto.js'

describe('Water Park Digital QR Pass & Dual-Gate Check-In Suite', () => {
  const paidGroupOf8 = {
    id: 'SFR-WP8001',
    name: 'Siddharth Joshi',
    phone: '9876543210',
    service: 'Water Park',
    check_in: '2026-12-12',
    check_out: '2026-12-12',
    guests: 8,
    paid: true,
    status: 'confirmed',
  }

  test('isWaterParkBooking & isWaterParkPassEligible enforce paid, non-cancelled Water Park tickets', () => {
    assert.strictEqual(isWaterParkBooking(paidGroupOf8), true)
    assert.strictEqual(isWaterParkBooking({ service: 'Mini Water Park' }), true)
    assert.strictEqual(isWaterParkBooking({ service: '2 BHK Villa' }), false)

    assert.strictEqual(isWaterParkPassEligible(paidGroupOf8), true)
    assert.strictEqual(isWaterParkPassEligible({ ...paidGroupOf8, paid: false }), false)
    assert.strictEqual(isWaterParkPassEligible({ ...paidGroupOf8, status: 'cancelled' }), false)
    assert.strictEqual(
      isWaterParkPassEligible({ ...paidGroupOf8, service: 'Master Bedroom' }),
      false
    )
  })

  test('signWaterParkPassToken & verifyWaterParkPassToken verify signatures and reject tampering', async () => {
    const token = signWaterParkPassToken('SFR-WP8001')
    assert.ok(token.startsWith('SFR-WP8001.'))

    const ok = verifyWaterParkPassToken(token)
    assert.deepStrictEqual(ok, { valid: true, bookingId: 'SFR-WP8001' })

    // Flip last character of signature
    const tamperedSig = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`
    assert.deepStrictEqual(verifyWaterParkPassToken(tamperedSig), {
      valid: false,
      reason: 'signature-mismatch',
    })

    // Swap booking ID keeping original signature
    const [, sig] = token.split('.')
    assert.deepStrictEqual(verifyWaterParkPassToken(`SFR-FAKE99.${sig}`), {
      valid: false,
      reason: 'signature-mismatch',
    })

    assert.strictEqual(verifyWaterParkPassToken('invalid').valid, false)

    // Generates valid PNG & DataURL QR outputs
    const url = buildWaterParkPassUrl('SFR-WP8001', 'https://siddhifarms.com')
    assert.ok(url.startsWith('https://siddhifarms.com/pass?t=SFR-WP8001.'))

    const png = await generateWaterParkPassQrBuffer('SFR-WP8001', 'https://siddhifarms.com')
    assert.ok(Buffer.isBuffer(png))
    assert.strictEqual(png.subarray(0, 4).toString('hex'), '89504e47') // PNG magic header

    const dataUrl = await generateWaterParkPassQrDataUrl('SFR-WP8001', 'https://siddhifarms.com')
    assert.ok(dataUrl.startsWith('data:image/png;base64,'))
  })

  test('extractPassTokenFromScan parses QR pass URLs, JSON payloads, tokens, and manual booking IDs', () => {
    const token = 'SFR-WP8001.AbCdEf1234567890'
    assert.deepStrictEqual(
      extractPassTokenFromScan(`https://siddhifarms.com/pass?t=${token}`),
      { token, bookingId: 'SFR-WP8001' }
    )
    assert.deepStrictEqual(
      extractPassTokenFromScan(`/admin/scanner?pass=${token}`),
      { token, bookingId: 'SFR-WP8001' }
    )
    assert.deepStrictEqual(
      extractPassTokenFromScan(JSON.stringify({ t: token })),
      { token, bookingId: 'SFR-WP8001' }
    )
    assert.deepStrictEqual(extractPassTokenFromScan(token), {
      token,
      bookingId: 'SFR-WP8001',
    })
    assert.deepStrictEqual(extractPassTokenFromScan('sfr-wp8001'), {
      token: '',
      bookingId: 'SFR-WP8001',
    })
  })

  test('manager gate access locks Waterpark Manager to Water Park and Canteen Manager to Lunch Counter', () => {
    assert.strictEqual(normalizeGateAccess('WATER_PARK'), StaffGateAccess.WATER_PARK)
    assert.strictEqual(normalizeGateAccess('canteen'), StaffGateAccess.CANTEEN)
    assert.strictEqual(normalizeGateAccess('unknown'), StaffGateAccess.ALL)

    assert.deepStrictEqual(getPermittedLocations('water_park', 'staff'), [PassLocation.WATER_PARK])
    assert.strictEqual(canAccessGateLocation('water_park', PassLocation.WATER_PARK, 'staff'), true)
    assert.strictEqual(canAccessGateLocation('water_park', PassLocation.CANTEEN, 'staff'), false)

    assert.deepStrictEqual(getPermittedLocations('canteen', 'manager'), [PassLocation.CANTEEN])
    assert.strictEqual(canAccessGateLocation('canteen', PassLocation.CANTEEN, 'manager'), true)
    assert.strictEqual(canAccessGateLocation('canteen', PassLocation.WATER_PARK, 'manager'), false)

    // Super Admin always retains both gates
    assert.deepStrictEqual(getPermittedLocations('canteen', 'super_admin'), [
      PassLocation.WATER_PARK,
      PassLocation.CANTEEN,
    ])
  })

  test('group of 8 admission independently tracks Water Park Entry & Canteen Lunch with boundary guards', () => {
    const todayIst = '2026-12-12'

    // 1. Waterpark Manager counts all 8 guests and grants full group entry
    const entryStep = applyGateAdmission(null, paidGroupOf8, {
      location: PassLocation.WATER_PARK,
      admitCount: 8,
      managerEmail: 'wp.manager@siddhifarms.com',
      managerName: 'Waterpark Manager',
      managerRole: 'staff',
      nowIso: '2026-12-12T05:00:00.000Z',
      todayIst,
    })
    assert.strictEqual(entryStep.ok, true)
    assert.strictEqual(entryStep.admittedNow, 8)
    assert.strictEqual(entryStep.admittedTotal, 8)
    assert.strictEqual(entryStep.remainingAfter, 0)
    assert.strictEqual(entryStep.nextState.water_park.admittedCount, 8)
    // Lunch must remain 0 / 8 untouched!
    assert.strictEqual(entryStep.nextState.canteen.admittedCount, 0)

    // 2. Duplicate scan at Water Park Entry after 8/8 must be blocked
    const dupEntry = applyGateAdmission(entryStep.nextState, paidGroupOf8, {
      location: PassLocation.WATER_PARK,
      todayIst,
    })
    assert.strictEqual(dupEntry.ok, false)
    assert.strictEqual(dupEntry.code, 'already_redeemed')

    // 3. Canteen Manager admits split lunch group: 5 guests first, then 3 remaining guests
    const lunchPart1 = applyGateAdmission(entryStep.nextState, paidGroupOf8, {
      location: PassLocation.CANTEEN,
      admitCount: 5,
      managerEmail: 'canteen@siddhifarms.com',
      managerName: 'Canteen Manager',
      managerRole: 'staff',
      nowIso: '2026-12-12T08:00:00.000Z',
      todayIst,
    })
    assert.strictEqual(lunchPart1.ok, true)
    assert.strictEqual(lunchPart1.admittedTotal, 5)
    assert.strictEqual(lunchPart1.remainingAfter, 3)

    // Boundary check: trying to admit 4 when only 3 lunch slots left fails cleanly
    const tooMany = applyGateAdmission(lunchPart1.nextState, paidGroupOf8, {
      location: PassLocation.CANTEEN,
      admitCount: 4,
      todayIst,
    })
    assert.strictEqual(tooMany.ok, false)
    assert.strictEqual(tooMany.code, 'exceeds_remaining')

    // Boundary check: 0, negative, and fractional counts fail cleanly
    for (const badCount of [0, -2, 1.5, 'abc']) {
      const badRes = applyGateAdmission(lunchPart1.nextState, paidGroupOf8, {
        location: PassLocation.CANTEEN,
        admitCount: badCount,
        todayIst,
      })
      assert.strictEqual(badRes.ok, false)
      assert.strictEqual(badRes.code, 'invalid_count')
    }

    // Remaining 3 arrive for lunch
    const lunchPart2 = applyGateAdmission(lunchPart1.nextState, paidGroupOf8, {
      location: PassLocation.CANTEEN,
      admitCount: 3,
      managerEmail: 'canteen@siddhifarms.com',
      nowIso: '2026-12-12T08:15:00.000Z',
      todayIst,
    })
    assert.strictEqual(lunchPart2.ok, true)
    assert.strictEqual(lunchPart2.admittedTotal, 8)
    assert.strictEqual(lunchPart2.remainingAfter, 0)
    assert.strictEqual(lunchPart2.nextState.logs.length, 3)

    const wpPlan = computeGateCheckInPlan(lunchPart2.nextState, paidGroupOf8, PassLocation.WATER_PARK, todayIst)
    assert.strictEqual(wpPlan.status, 'completed')
    assert.strictEqual(wpPlan.remainingCount, 0)
  })

  test('rejects wrong visit date unless explicitly overridden, and denies unpaid or cancelled passes', () => {
    const wrongDateRes = applyGateAdmission(null, paidGroupOf8, {
      location: PassLocation.WATER_PARK,
      admitCount: 8,
      todayIst: '2026-12-13',
    })
    assert.strictEqual(wrongDateRes.ok, false)
    assert.strictEqual(wrongDateRes.code, 'visit_date_mismatch')

    const overrideRes = applyGateAdmission(null, paidGroupOf8, {
      location: PassLocation.WATER_PARK,
      admitCount: 8,
      allowWrongDate: true,
      todayIst: '2026-12-13',
    })
    assert.strictEqual(overrideRes.ok, true)

    const unpaidRes = applyGateAdmission(
      null,
      { ...paidGroupOf8, paid: false },
      { location: PassLocation.WATER_PARK, todayIst: '2026-12-12' }
    )
    assert.strictEqual(unpaidRes.ok, false)
    assert.strictEqual(unpaidRes.code, 'unpaid')

    const cancelledRes = applyGateAdmission(
      null,
      { ...paidGroupOf8, status: 'cancelled' },
      { location: PassLocation.CANTEEN, todayIst: '2026-12-12' }
    )
    assert.strictEqual(cancelledRes.ok, false)
    assert.strictEqual(cancelledRes.code, 'cancelled')
  })

  test('next.config.js Permissions-Policy permits same-origin camera scanning', async () => {
    const headerRules = await nextConfig.headers()
    const globalRule = headerRules.find((rule) => rule.source === '/(.*)')
    assert.ok(globalRule)
    const permHeader = globalRule.headers.find((h) => h.key === 'Permissions-Policy')
    assert.ok(permHeader)
    assert.ok(permHeader.value.includes('camera=(self)'))
    assert.strictEqual(permHeader.value.includes('camera=()'), false)
  })

  test('public pass SQL columns exclude non-existent stay_type and scanner keeps video mounted', () => {
    const rootDir = path.resolve(import.meta.dirname, '../../..')
    const handlerSrc = fs.readFileSync(
      path.join(rootDir, 'lib/api/handlers/waterpark-pass.js'),
      'utf8'
    )
    const colsMatch = handlerSrc.match(/PUBLIC_PASS_BOOKING_COLUMNS\s*=\s*\n?\s*['"]([^'"]+)['"]/)
    assert.ok(colsMatch, 'PUBLIC_PASS_BOOKING_COLUMNS constant must exist')
    const cols = colsMatch[1].split(',').map((c) => c.trim()).filter(Boolean)
    assert.strictEqual(cols.includes('stay_type'), false)
    assert.ok(cols.includes('id') && cols.includes('guests') && cols.includes('paid'))

    const scannerSrc = fs.readFileSync(
      path.join(rootDir, 'features/waterpark-pass/components/gate-scanner/gate-scanner.jsx'),
      'utf8'
    )
    assert.ok(!scannerSrc.includes('{cameraActive ? (\n              <div className={styles.videoStage}>'))
    assert.ok(scannerSrc.includes('className={cameraActive ? styles.videoStage : \'hidden\'}'))
  })

  test('buildGateScanHistory returns newest-first records within 15 days and isolates stations per manager gate', () => {
    assert.strictEqual(SCAN_HISTORY_WINDOW_DAYS, 15)
    const nowMs = Date.parse('2026-12-15T06:00:00.000Z')
    const passRows = [
      {
        key: 'wp_pass:SFR-WP101',
        value: {
          bookingId: 'SFR-WP101',
          guests: 6,
          logs: [
            {
              location: PassLocation.CANTEEN,
              locationLabel: 'Lunch Counter',
              count: 4,
              totalAfter: 4,
              bookedTotal: 6,
              managerEmail: 'canteen@siddhi.com',
              managerName: 'Canteen Lead',
              managerRole: 'staff',
              scannedAt: '2026-12-15T05:30:00.000Z', // today (newest)
            },
            {
              location: PassLocation.WATER_PARK,
              locationLabel: 'Water Park Entry',
              count: 6,
              totalAfter: 6,
              bookedTotal: 6,
              managerEmail: 'entry@siddhi.com',
              managerName: 'Entry Guard',
              managerRole: 'staff',
              scannedAt: '2026-12-03T05:00:00.000Z', // 12 days ago (within 15 days)
            },
            {
              location: PassLocation.WATER_PARK,
              locationLabel: 'Water Park Entry',
              count: 2,
              totalAfter: 2,
              bookedTotal: 6,
              managerEmail: 'entry@siddhi.com',
              scannedAt: '2026-11-28T05:00:00.000Z', // 17 days ago (must be excluded)
            },
          ],
        },
      },
    ]
    const bookingsById = {
      'SFR-WP101': { id: 'SFR-WP101', name: 'Neha Desai', phone: '9822001122', check_in: '2026-12-15', service: 'Water Park' },
    }

    const allStations = buildGateScanHistory(passRows, bookingsById, { nowMs })
    assert.strictEqual(allStations.length, 2)
    assert.strictEqual(allStations[0].location, PassLocation.CANTEEN)
    assert.strictEqual(allStations[0].guestName, 'Neha Desai')
    assert.strictEqual(allStations[1].location, PassLocation.WATER_PARK)

    // Waterpark Manager sees ONLY Water Park Entry scans
    const entryOnly = buildGateScanHistory(passRows, bookingsById, {
      nowMs,
      permittedLocations: [PassLocation.WATER_PARK],
    })
    assert.strictEqual(entryOnly.length, 1)
    assert.strictEqual(entryOnly[0].location, PassLocation.WATER_PARK)
  })
})
