import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GOOGLE_MAPS_LISTING_URL,
  DEFAULT_GOOGLE_SEARCH_REVIEWS_URL,
  sanitizeGoogleReviewUrl,
  normalizeGoogleReviewsConfig,
} from './google-reviews.model.js';

describe('Google Reviews Model Suite', () => {
  it('sanitizes official Google Maps, Google Search, and g.page URLs while rejecting unsafe URLs', () => {
    assert.equal(
      sanitizeGoogleReviewUrl('https://g.page/r/CdAbC12345/review'),
      'https://g.page/r/CdAbC12345/review'
    );
    assert.equal(
      sanitizeGoogleReviewUrl('http://search.google.com/local/writereview?placeid=ChIJ123'),
      'https://search.google.com/local/writereview?placeid=ChIJ123'
    );
    assert.equal(
      sanitizeGoogleReviewUrl('javascript:alert(1)', DEFAULT_GOOGLE_MAPS_LISTING_URL),
      DEFAULT_GOOGLE_MAPS_LISTING_URL
    );
    assert.equal(
      sanitizeGoogleReviewUrl('https://evil.example.com/fake-review', DEFAULT_GOOGLE_SEARCH_REVIEWS_URL),
      DEFAULT_GOOGLE_SEARCH_REVIEWS_URL
    );
  });

  it('normalizes defaults, ratings, review counts, and custom highlights safely', () => {
    const defaults = normalizeGoogleReviewsConfig(null);
    assert.equal(defaults.enabled, true);
    assert.equal(defaults.rating, 4.9);
    assert.equal(defaults.reviewCount, 103);
    assert.equal(defaults.writeReviewUrl, DEFAULT_GOOGLE_MAPS_LISTING_URL);
    assert.equal(defaults.readReviewsUrl, DEFAULT_GOOGLE_SEARCH_REVIEWS_URL);
    assert.equal(defaults.highlights.length, 3);

    const custom = normalizeGoogleReviewsConfig({
      enabled: true,
      rating: 7.5,
      reviewCount: 142,
      writeReviewUrl: 'https://g.page/r/siddhi/review',
    });
    assert.equal(custom.rating, 5);
    assert.equal(custom.reviewCount, 142);
    assert.equal(custom.writeReviewUrl, 'https://g.page/r/siddhi/review');
    assert.equal(custom.headline, 'Rated 5.0 ★ on Google');
  });
});
