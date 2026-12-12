/**
 * Holiday Campaigns Pure Domain Model
 * 
 * Defines the 4 major holiday celebration sales for Siddhi Farm Resort:
 * 1. Republic Day Sale (26th January)
 * 2. Independence Day Sale (15th August)
 * 3. Christmas Celebration Sale (25th December)
 * 4. New Year Celebration Sale (31st December)
 * 
 * Each sale triggers a two-stage customer re-engagement campaign:
 * - Stage 1 (Early Bird): Sent 20 days prior with a 10% discount.
 * - Stage 2 (Urgency / Final Call): Sent 5 days prior with a 15% discount.
 * 
 * Pure functions: zero dependencies, zero mocks needed for unit testing.
 */

export const HOLIDAY_CAMPAIGNS = Object.freeze([
  {
    id: 'republic_day',
    name: 'Republic Day Grand Celebration Sale',
    month: 1, // January (1-indexed)
    day: 26,
    stage1OffsetDays: 20, // 6th January
    stage1Discount: 10,
    stage1CouponPrefix: 'REPUBLIC10',
    stage2OffsetDays: 5,  // 21st January
    stage2Discount: 15,
    stage2CouponPrefix: 'REPUBLIC15',
    themeColor: '#173d35',
    accentColor: '#d5b36a',
    tagline: 'Honor Heritage in Nature’s Lap',
    description: 'Celebrate the Republic Day long weekend with serene poolside villas, organic dining, and scenic views.'
  },
  {
    id: 'independence_day',
    name: 'Independence Day Freedom Monsoon Getaway',
    month: 8, // August
    day: 15,
    stage1OffsetDays: 20, // 26th July
    stage1Discount: 10,
    stage1CouponPrefix: 'AZADI10',
    stage2OffsetDays: 5,  // 10th August
    stage2Discount: 15,
    stage2CouponPrefix: 'AZADI15',
    themeColor: '#1a4336',
    accentColor: '#d97706',
    tagline: 'Experience Monsoon Freedom & Lush Greens',
    description: 'Breathe in misty farm breezes, cascading waterfalls, and luxury farmstay comfort this Independence Day.'
  },
  {
    id: 'christmas',
    name: 'Christmas Winter Wonderland Celebration',
    month: 12, // December
    day: 25,
    stage1OffsetDays: 20, // 5th December
    stage1Discount: 10,
    stage1CouponPrefix: 'XMAS10',
    stage2OffsetDays: 5,  // 20th December
    stage2Discount: 15,
    stage2CouponPrefix: 'XMAS15',
    themeColor: '#1e3f20',
    accentColor: '#c59b27',
    tagline: 'Warm Fires, Festive Lights & Starry Nights',
    description: 'Celebrate Christmas with bonfire evenings, festive feast menus, and private heated pool villas.'
  },
  {
    id: 'new_year',
    name: 'New Year Eve Grand Bash & Sunrise Retreat',
    month: 12, // December
    day: 31,
    stage1OffsetDays: 20, // 11th December
    stage1Discount: 10,
    stage1CouponPrefix: 'NEWYEAR10',
    stage2OffsetDays: 5,  // 26th December
    stage2Discount: 15,
    stage2CouponPrefix: 'NEWYEAR15',
    themeColor: '#13352c',
    accentColor: '#d5b36a',
    tagline: 'Welcome 2027 with Joy, Serenity & Luxury',
    description: 'Ring in the New Year with private villa stays, live acoustic nights, and organic breakfast by the orchard.'
  }
]);

/**
 * Calculates the exact target date for a holiday in a given year.
 * @param {object} campaign - Campaign definition
 * @param {number} year - Target calendar year
 * @returns {Date} Date object set to UTC midnight
 */
export function getHolidayDate(campaign, year) {
  return new Date(Date.UTC(year, campaign.month - 1, campaign.day, 0, 0, 0, 0));
}

/**
 * Calculates the dispatch date for a given campaign stage.
 * @param {object} campaign - Campaign definition
 * @param {1|2} stage - Stage 1 (20 days early) or Stage 2 (5 days prior)
 * @param {number} year - Target calendar year
 * @returns {Date}
 */
export function getStageDispatchDate(campaign, stage, year) {
  const holidayDate = getHolidayDate(campaign, year);
  const offsetDays = stage === 1 ? campaign.stage1OffsetDays : campaign.stage2OffsetDays;
  const dispatchDate = new Date(holidayDate.getTime());
  dispatchDate.setUTCDate(dispatchDate.getUTCDate() - offsetDays);
  return dispatchDate;
}

/**
 * Evaluates whether a given reference date matches any campaign stage dispatch window.
 * Matches if reference date falls on the exact dispatch day (UTC comparison).
 * 
 * @param {Date|string} [referenceDate] - Date to evaluate (defaults to today)
 * @returns {Array<{ campaign: object, stage: 1|2, discount: number, couponCode: string, holidayDate: Date, year: number }>}
 */
export function getActiveCampaignsForDate(referenceDate = new Date()) {
  const ref = new Date(referenceDate);
  const refYear = ref.getUTCFullYear();
  const refMonth = ref.getUTCMonth();
  const refDay = ref.getUTCDate();

  const active = [];

  // Check both current year and next year (for campaigns bridging December -> January)
  const yearsToCheck = [refYear, refYear + 1];

  for (const year of yearsToCheck) {
    for (const campaign of HOLIDAY_CAMPAIGNS) {
      for (const stage of [1, 2]) {
        const dispatchDate = getStageDispatchDate(campaign, stage, year);
        if (
          dispatchDate.getUTCFullYear() === refYear &&
          dispatchDate.getUTCMonth() === refMonth &&
          dispatchDate.getUTCDate() === refDay
        ) {
          const discount = stage === 1 ? campaign.stage1Discount : campaign.stage2Discount;
          const couponPrefix = stage === 1 ? campaign.stage1CouponPrefix : campaign.stage2CouponPrefix;
          active.push({
            campaign,
            stage,
            discount,
            couponCode: `${couponPrefix}`,
            holidayDate: getHolidayDate(campaign, year),
            year,
            key: `${campaign.id}_${year}_stage${stage}`
          });
        }
      }
    }
  }

  return active;
}

/**
 * Formats a campaign summary with upcoming dispatch schedules relative to a given date.
 * @param {Date} [referenceDate]
 * @returns {Array<object>}
 */
export function getCampaignScheduleOverview(referenceDate = new Date()) {
  const ref = new Date(referenceDate);
  const currentYear = ref.getUTCFullYear();

  return HOLIDAY_CAMPAIGNS.map(campaign => {
    // Determine the relevant holiday occurrence (this year or next year if holiday has passed)
    let targetYear = currentYear;
    let holidayDate = getHolidayDate(campaign, targetYear);
    if (ref.getTime() > holidayDate.getTime()) {
      targetYear += 1;
      holidayDate = getHolidayDate(campaign, targetYear);
    }

    const stage1Date = getStageDispatchDate(campaign, 1, targetYear);
    const stage2Date = getStageDispatchDate(campaign, 2, targetYear);

    const msPerDay = 1000 * 60 * 60 * 24;
    const daysUntilHoliday = Math.ceil((holidayDate.getTime() - ref.getTime()) / msPerDay);
    const daysUntilStage1 = Math.ceil((stage1Date.getTime() - ref.getTime()) / msPerDay);
    const daysUntilStage2 = Math.ceil((stage2Date.getTime() - ref.getTime()) / msPerDay);

    return {
      id: campaign.id,
      name: campaign.name,
      holidayDate: holidayDate.toISOString().split('T')[0],
      daysUntilHoliday,
      stage1: {
        stage: 1,
        date: stage1Date.toISOString().split('T')[0],
        discount: campaign.stage1Discount,
        couponCode: campaign.stage1CouponPrefix,
        daysUntil: daysUntilStage1,
        isPast: daysUntilStage1 < 0,
        isToday: daysUntilStage1 === 0,
      },
      stage2: {
        stage: 2,
        date: stage2Date.toISOString().split('T')[0],
        discount: campaign.stage2Discount,
        couponCode: campaign.stage2CouponPrefix,
        daysUntil: daysUntilStage2,
        isPast: daysUntilStage2 < 0,
        isToday: daysUntilStage2 === 0,
      },
      themeColor: campaign.themeColor,
      accentColor: campaign.accentColor,
      tagline: campaign.tagline,
      description: campaign.description
    };
  });
}

/**
 * Overnight stay accommodations at Siddhi Farm Resort.
 * These have physical capacity limits (villas and rooms).
 */
export const STAY_SERVICES = Object.freeze([
  '4 BHK Villa',
  '2 BHK Villa',
  'Master Bedroom'
]);

/**
 * Day-use and excursion services that do NOT have room constraints.
 * As established: ample capacity for large groups and celebrations.
 */
export const DAY_TOUR_SERVICES = Object.freeze([
  'One Day Tour',
  'Water Park',
  'One Day Tour + Water Park',
  'Mini Water Park',
  'One Day Tour + Mini Water Park',
  'One Day Tour + Mini Adventure Park'
]);

/**
 * Evaluates room stay availability for a holiday celebration date.
 * Determines whether overnight rooms have space or if overnight stays are sold out.
 * 
 * @param {Array<object>} bookings - List of existing bookings with check_in, check_out, service, and status
 * @param {string|Date} holidayDate - The celebration date (YYYY-MM-DD or Date)
 * @param {number} [stayNights=1] - Number of nights for the holiday stay window
 * @returns {object} Stay availability metrics & status
 */
export function evaluateHolidayStayAvailability(bookings = [], holidayDate, stayNights = 1) {
  const targetCheckIn = new Date(holidayDate);
  targetCheckIn.setUTCHours(0, 0, 0, 0);

  const targetCheckOut = new Date(targetCheckIn.getTime() + stayNights * 86400000);

  const bookedStayServices = new Set();

  for (const b of (bookings || [])) {
    if (!['confirmed', 'pending'].includes(b.status)) continue;
    if (!STAY_SERVICES.includes(b.service)) continue;

    const bCheckIn = new Date(b.check_in || b.checkIn);
    const bCheckOut = new Date(b.check_out || b.checkOut);

    // Overlap: bCheckIn < targetCheckOut && bCheckOut > targetCheckIn
    if (bCheckIn < targetCheckOut && bCheckOut > targetCheckIn) {
      bookedStayServices.add(b.service);
    }
  }

  const bookedList = Array.from(bookedStayServices);
  const availableList = STAY_SERVICES.filter(s => !bookedStayServices.has(s));

  const totalStayUnits = STAY_SERVICES.length;
  const availableCount = availableList.length;
  const bookedCount = bookedList.length;

  let stayStatus = 'available';
  if (availableCount === 0) {
    stayStatus = 'sold_out';
  } else if (availableCount === 1) {
    stayStatus = 'limited';
  }

  return {
    holidayDate: targetCheckIn.toISOString().split('T')[0],
    totalStayUnits,
    bookedCount,
    availableCount,
    hasStaySpace: availableCount > 0,
    stayStatus, // 'available' | 'limited' | 'sold_out'
    availableStayServices: availableList,
    soldOutStayServices: bookedList,
    dayTourAvailable: true, // Always unlimited capacity
  };
}

/**
 * Generates tailored copy, badges, and primary action based on stay availability.
 * 
 * @param {object} availability - Result of evaluateHolidayStayAvailability
 * @param {object} campaign - Campaign definition
 * @param {1|2} stage - Campaign stage (1 = 10% off, 2 = 15% off)
 * @returns {object} Variant presentation details
 */
export function getHolidayCampaignVariant(availability, campaign, stage) {
  const discount = stage === 1 ? campaign.stage1Discount : campaign.stage2Discount;
  const holidayShort = (campaign?.name || 'Holiday').split(' ')[0];

  if (!availability.hasStaySpace || availability.stayStatus === 'sold_out') {
    return {
      variant: 'day_tour_celebration_only',
      subjectLine: `🎉 Grand ${holidayShort} Day Tour & Water Park Celebration (${discount}% OFF Exclusive Offer)`,
      headline: `Celebrate ${holidayShort} with Our Grand Day Tour & Water Park Festival!`,
      subheadline: `Overnight villas are fully booked for this holiday, but our lush lawns, swimming pool, and thrilling water park are ready with unlimited capacity for you and your family!`,
      badge: '🌊 DAY TOUR & WATER PARK SPECIAL',
      urgencyText: 'Overnight villas are fully booked. Day picnic and tour passes are open with ample space for large groups.',
      stayNotice: 'Overnight Villa Stays: Sold Out',
      primaryCtaText: `Claim ${discount}% Off Day Tour Pass`,
      primaryCtaLink: '/#booking?service=one-day-tour',
      showStayOptions: false,
      showDayTourOptions: true
    };
  }

  if (availability.stayStatus === 'limited') {
    return {
      variant: 'limited_stay_urgency',
      subjectLine: `⚡ Only 1 Stay Option Left for ${holidayShort} + ${discount}% OFF Celebration Passes`,
      headline: `Urgent: Final Luxury Villa/Room Available for ${holidayShort}!`,
      subheadline: `Only ${availability.availableStayServices.join(', ')} is currently free for overnight stay! Reserve before it's taken, or join our Grand Day Tour & Water Park celebration.`,
      badge: '🔥 FINAL STAY OPTION REMAINING',
      urgencyText: `Only 1 room/villa left for stay. Unlimited passes for Day Tour & Water Park.`,
      stayNotice: `Only 1 Unit Left (${availability.availableStayServices[0]})`,
      primaryCtaText: `Reserve Final Villa (${discount}% OFF)`,
      primaryCtaLink: '/#booking',
      secondaryCtaText: 'Book Day Tour Pass',
      secondaryCtaLink: '/#booking?service=one-day-tour',
      showStayOptions: true,
      showDayTourOptions: true
    };
  }

  // Full availability
  return {
    variant: 'full_stay_and_tour',
    subjectLine: `🌿 Exclusive ${holidayShort} Getaway: ${discount}% OFF Villas & Day Celebrations`,
    headline: `Experience the Ultimate ${holidayShort} Escape at Siddhi Farms Resort and Water Park`,
    subheadline: `Private pool villas, peaceful master bedrooms, and thrilling water park excursions await you and your family. Enjoy an exclusive ${discount}% discount as our valued guest.`,
    badge: '🏡 VILLAS & TOURS OPEN',
    urgencyText: `Available: ${availability.availableStayServices.join(' · ')}`,
    stayNotice: `${availability.availableCount} of ${availability.totalStayUnits} Stay Categories Available`,
    primaryCtaText: `Book Luxury Farm Stay (${discount}% OFF)`,
    primaryCtaLink: '/#booking',
    secondaryCtaText: 'Explore Day Tour Pass',
    secondaryCtaLink: '/#booking?service=one-day-tour',
    showStayOptions: true,
    showDayTourOptions: true
  };
}

