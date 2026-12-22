import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HeroSectionDefaults } from './hero-section.model.js';

describe('HeroSection Component Suite', () => {
  it('HeroSectionDefaults provides primary cta, water park cta, and tagline', () => {
    assert.equal(HeroSectionDefaults.PRIMARY_CTA, 'Resort & Event Bookings');
    assert.equal(HeroSectionDefaults.WATER_PARK_CTA, 'Water Park Bookings');
    assert.equal(HeroSectionDefaults.TAGLINE, 'Farm stays · Agro tourism · Celebrations');
  });

  it('HeroSectionDefaults provides the updated hero headline', () => {
    assert.equal(HeroSectionDefaults.HEADLINE_PART1, 'Come for the ');
    assert.equal(HeroSectionDefaults.HEADLINE_EM, 'green');
    assert.equal(HeroSectionDefaults.HEADLINE_PART2, 'And Stay for the feeling.');
  });
});
