import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HeroSectionDefaults } from './hero-section.model.js';

describe('HeroSection Component Suite', () => {
  it('HeroSectionDefaults provides primary cta, water park cta, and tagline', () => {
    assert.equal(HeroSectionDefaults.PRIMARY_CTA, 'Resort Bookings & Function Booking');
    assert.equal(HeroSectionDefaults.WATER_PARK_CTA, 'Water Park Bookings');
    assert.equal(HeroSectionDefaults.TAGLINE, 'Farm stays · Agro tourism · Celebrations');
  });
});
