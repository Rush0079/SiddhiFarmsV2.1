/**
 * @file booking-form.model.js
 * @description Model contracts, duration presets, and steps for BookingForm.
 */

export const BookingFormSteps = {
  DETAILS: 1,
  PRICING: 2,
  PAYMENT: 3,
  CONFIRMATION: 4,
}

export const SHORT_STAY_PRESETS = [
  { hours: 3, label: '3 Hours', desc: 'Quick Refresh' },
  { hours: 6, label: '6 Hours', desc: 'Half Day' },
  { hours: 9, label: '9 Hours', desc: 'Extended Day' },
  { hours: 12, label: '12 Hours', desc: 'Full Day Outing' },
]

export const BookingModalModes = {
  RESORT: 'resort',
  WATER_PARK: 'water_park',
}

export const WATER_PARK_SERVICE = 'Water Park'
export const LEGACY_WATER_PARK_SERVICES = ['Mini Water Park', 'One Day Tour + Mini Water Park']
export const DEFAULT_RESORT_SERVICE = 'Master Bedroom'

export const BookingFormDefaults = {
  TITLE: 'Resort & Event Bookings',
  SUBTITLE: 'Select dates, guests, and preferences to reserve your stay or event.',
  WATER_PARK_TITLE: 'Water Park Bookings',
  WATER_PARK_SUBTITLE: 'Book day passes for water slides, splash pools & family water park fun.',
}

/**
 * Returns the selectable services for a given booking modal mode.
 * Excludes Water Park from Resort & Event Bookings.
 *
 * @param {string[]} allServices
 * @param {'resort'|'water_park'} [mode='resort']
 * @returns {string[]}
 */
export function getServicesForMode(allServices = [], mode = BookingModalModes.RESORT) {
  if (mode === BookingModalModes.WATER_PARK) {
    return [WATER_PARK_SERVICE]
  }
  return allServices.filter(
    (service) => service !== WATER_PARK_SERVICE && !LEGACY_WATER_PARK_SERVICES.includes(service)
  )
}

/**
 * Returns modal header title and subtitle for the active booking mode.
 * @param {'resort'|'water_park'} [mode='resort']
 * @returns {{ title: string, subtitle: string }}
 */
export function getBookingModalCopy(mode = BookingModalModes.RESORT) {
  if (mode === BookingModalModes.WATER_PARK) {
    return {
      title: BookingFormDefaults.WATER_PARK_TITLE,
      subtitle: BookingFormDefaults.WATER_PARK_SUBTITLE,
    }
  }
  return {
    title: BookingFormDefaults.TITLE,
    subtitle: BookingFormDefaults.SUBTITLE,
  }
}
