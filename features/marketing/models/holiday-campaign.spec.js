import test from 'node:test'
import assert from 'node:assert/strict'
import {
  HOLIDAY_CAMPAIGNS,
  getHolidayDate,
  getStageDispatchDate,
  getActiveCampaignsForDate,
  getCampaignScheduleOverview,
  evaluateHolidayStayAvailability,
  getHolidayCampaignVariant
} from './holiday-campaigns.model.js'

test('Holiday Campaigns Model: Constant definitions integrity', () => {
  assert.equal(HOLIDAY_CAMPAIGNS.length, 4, 'Should define exactly 4 major holiday campaigns')
  
  const ids = HOLIDAY_CAMPAIGNS.map(c => c.id)
  assert.deepEqual(ids, ['republic_day', 'independence_day', 'christmas', 'new_year'])

  for (const c of HOLIDAY_CAMPAIGNS) {
    assert.equal(c.stage1OffsetDays, 20, `${c.name} Stage 1 must be 20 days early`)
    assert.equal(c.stage1Discount, 10, `${c.name} Stage 1 discount must be 10%`)
    assert.equal(c.stage2OffsetDays, 5, `${c.name} Stage 2 must be 5 days prior`)
    assert.equal(c.stage2Discount, 15, `${c.name} Stage 2 discount must be 15%`)
    assert.ok(c.stage1CouponPrefix, 'Must have stage 1 coupon prefix')
    assert.ok(c.stage2CouponPrefix, 'Must have stage 2 coupon prefix')
  }
})

test('Holiday Campaigns Model: Republic Day (26 Jan) offset math', () => {
  const rep = HOLIDAY_CAMPAIGNS.find(c => c.id === 'republic_day')
  const year = 2027

  const holidayDate = getHolidayDate(rep, year)
  assert.equal(holidayDate.toISOString().slice(0, 10), '2027-01-26')

  // Stage 1: 20 days before Jan 26 = Jan 6
  const stage1 = getStageDispatchDate(rep, 1, year)
  assert.equal(stage1.toISOString().slice(0, 10), '2027-01-06')

  // Stage 2: 5 days before Jan 26 = Jan 21
  const stage2 = getStageDispatchDate(rep, 2, year)
  assert.equal(stage2.toISOString().slice(0, 10), '2027-01-21')
})

test('Holiday Campaigns Model: Independence Day (15 Aug) offset math', () => {
  const ind = HOLIDAY_CAMPAIGNS.find(c => c.id === 'independence_day')
  const year = 2027

  const holidayDate = getHolidayDate(ind, year)
  assert.equal(holidayDate.toISOString().slice(0, 10), '2027-08-15')

  // Stage 1: 20 days before Aug 15 = Jul 26 (July has 31 days)
  const stage1 = getStageDispatchDate(ind, 1, year)
  assert.equal(stage1.toISOString().slice(0, 10), '2027-07-26')

  // Stage 2: 5 days before Aug 15 = Aug 10
  const stage2 = getStageDispatchDate(ind, 2, year)
  assert.equal(stage2.toISOString().slice(0, 10), '2027-08-10')
})

test('Holiday Campaigns Model: Christmas (25 Dec) offset math', () => {
  const xmas = HOLIDAY_CAMPAIGNS.find(c => c.id === 'christmas')
  const year = 2026

  const holidayDate = getHolidayDate(xmas, year)
  assert.equal(holidayDate.toISOString().slice(0, 10), '2026-12-25')

  // Stage 1: 20 days before Dec 25 = Dec 5
  const stage1 = getStageDispatchDate(xmas, 1, year)
  assert.equal(stage1.toISOString().slice(0, 10), '2026-12-05')

  // Stage 2: 5 days before Dec 25 = Dec 20
  const stage2 = getStageDispatchDate(xmas, 2, year)
  assert.equal(stage2.toISOString().slice(0, 10), '2026-12-20')
})

test('Holiday Campaigns Model: New Year (31 Dec) offset math', () => {
  const ny = HOLIDAY_CAMPAIGNS.find(c => c.id === 'new_year')
  const year = 2026

  const holidayDate = getHolidayDate(ny, year)
  assert.equal(holidayDate.toISOString().slice(0, 10), '2026-12-31')

  // Stage 1: 20 days before Dec 31 = Dec 11
  const stage1 = getStageDispatchDate(ny, 1, year)
  assert.equal(stage1.toISOString().slice(0, 10), '2026-12-11')

  // Stage 2: 5 days before Dec 31 = Dec 26
  const stage2 = getStageDispatchDate(ny, 2, year)
  assert.equal(stage2.toISOString().slice(0, 10), '2026-12-26')
})

test('Holiday Campaigns Model: getActiveCampaignsForDate returns correct stage on dispatch day', () => {
  // Test Jan 6 (Republic Day Stage 1 - 10%)
  const jan6 = getActiveCampaignsForDate('2027-01-06T10:00:00Z')
  assert.equal(jan6.length, 1)
  assert.equal(jan6[0].campaign.id, 'republic_day')
  assert.equal(jan6[0].stage, 1)
  assert.equal(jan6[0].discount, 10)
  assert.equal(jan6[0].couponCode, 'REPUBLIC10')

  // Test Dec 20 (Christmas Stage 2 - 15%)
  const dec20 = getActiveCampaignsForDate('2026-12-20T12:00:00Z')
  assert.equal(dec20.length, 1)
  assert.equal(dec20[0].campaign.id, 'christmas')
  assert.equal(dec20[0].stage, 2)
  assert.equal(dec20[0].discount, 15)
  assert.equal(dec20[0].couponCode, 'XMAS15')

  // Non-dispatch day returns empty array
  const idleDay = getActiveCampaignsForDate('2026-04-15T00:00:00Z')
  assert.equal(idleDay.length, 0)
})

test('Holiday Campaigns Model: getCampaignScheduleOverview provides comprehensive breakdown', () => {
  const overview = getCampaignScheduleOverview('2026-09-08T00:00:00Z')
  assert.equal(overview.length, 4)
  
  for (const item of overview) {
    assert.ok(item.id)
    assert.ok(item.name)
    assert.ok(item.stage1.date)
    assert.ok(item.stage2.date)
    assert.equal(item.stage1.discount, 10)
    assert.equal(item.stage2.discount, 15)
  }
})

test('Holiday Campaigns Model: evaluateHolidayStayAvailability with all units free', () => {
  const bookings = [
    { service: 'One Day Tour', check_in: '2027-01-26', check_out: '2027-01-26', status: 'confirmed' }
  ]
  const result = evaluateHolidayStayAvailability(bookings, '2027-01-26')
  
  assert.equal(result.totalStayUnits, 3)
  assert.equal(result.bookedCount, 0)
  assert.equal(result.availableCount, 3)
  assert.equal(result.hasStaySpace, true)
  assert.equal(result.stayStatus, 'available')
  assert.deepEqual(result.availableStayServices, ['4 BHK Villa', '2 BHK Villa', 'Master Bedroom'])
  assert.equal(result.dayTourAvailable, true)

  const rep = HOLIDAY_CAMPAIGNS[0]
  const variant = getHolidayCampaignVariant(result, rep, 1)
  assert.equal(variant.variant, 'full_stay_and_tour')
  assert.equal(variant.showStayOptions, true)
  assert.equal(variant.showDayTourOptions, true)
})

test('Holiday Campaigns Model: evaluateHolidayStayAvailability with partial bookings (limited urgency)', () => {
  const bookings = [
    { service: '4 BHK Villa', check_in: '2027-01-26', check_out: '2027-01-27', status: 'confirmed' },
    { service: '2 BHK Villa', check_in: '2027-01-25', check_out: '2027-01-28', status: 'pending' }
  ]
  const result = evaluateHolidayStayAvailability(bookings, '2027-01-26')
  
  assert.equal(result.bookedCount, 2)
  assert.equal(result.availableCount, 1)
  assert.equal(result.hasStaySpace, true)
  assert.equal(result.stayStatus, 'limited')
  assert.deepEqual(result.availableStayServices, ['Master Bedroom'])
  assert.deepEqual(result.soldOutStayServices, ['4 BHK Villa', '2 BHK Villa'])

  const rep = HOLIDAY_CAMPAIGNS[0]
  const variant = getHolidayCampaignVariant(result, rep, 2)
  assert.equal(variant.variant, 'limited_stay_urgency')
  assert.ok(variant.subjectLine.includes('Only 1 Stay Option Left'))
  assert.equal(variant.showStayOptions, true)
})

test('Holiday Campaigns Model: evaluateHolidayStayAvailability when all stay rooms are sold out', () => {
  const bookings = [
    { service: '4 BHK Villa', check_in: '2026-12-31', check_out: '2027-01-01', status: 'confirmed' },
    { service: '2 BHK Villa', check_in: '2026-12-30', check_out: '2027-01-02', status: 'confirmed' },
    { service: 'Master Bedroom', check_in: '2026-12-31', check_out: '2027-01-01', status: 'pending' }
  ]
  const result = evaluateHolidayStayAvailability(bookings, '2026-12-31')
  
  assert.equal(result.bookedCount, 3)
  assert.equal(result.availableCount, 0)
  assert.equal(result.hasStaySpace, false)
  assert.equal(result.stayStatus, 'sold_out')
  assert.equal(result.dayTourAvailable, true) // Still unlimited for day tour

  const ny = HOLIDAY_CAMPAIGNS[3]
  const variant = getHolidayCampaignVariant(result, ny, 2)
  assert.equal(variant.variant, 'day_tour_celebration_only')
  assert.equal(variant.showStayOptions, false)
  assert.equal(variant.showDayTourOptions, true)
  assert.ok(variant.subjectLine.includes('Day Tour & Water Park Celebration'))
  assert.ok(variant.subheadline.includes('Overnight villas are fully booked'))
})

