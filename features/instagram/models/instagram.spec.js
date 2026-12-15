import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INSTAGRAM_HANDLE,
  DEFAULT_INSTAGRAM_PROFILE_URL,
  DEFAULT_INSTAGRAM_HIGHLIGHTS,
  normalizeInstagramHandle,
  buildInstagramProfileUrl,
  sanitizeInstagramUrl,
  sanitizeMediaUrl,
  normalizeInstagramShowcase,
  parseBookingDeepLinkParams,
  buildInstagramBookingDeepLinks,
} from './instagram.model.js';

describe('Instagram Domain Model Suite', () => {
  it('normalizes handles from raw handles, @mentions, and profile URLs', () => {
    assert.equal(normalizeInstagramHandle(''), DEFAULT_INSTAGRAM_HANDLE);
    assert.equal(normalizeInstagramHandle('@Siddhi_Farm_Resort '), 'siddhi_farm_resort');
    assert.equal(normalizeInstagramHandle('https://www.instagram.com/siddhi_farms_pune/?hl=en'), 'siddhi_farms_pune');
    assert.equal(normalizeInstagramHandle('https://www.instagram.com/reel/Cxyz123/'), DEFAULT_INSTAGRAM_HANDLE);
    assert.equal(buildInstagramProfileUrl('@my.resort'), 'https://www.instagram.com/my.resort');
  });

  it('sanitizes Instagram URLs and blocks off-domain or javascript payloads', () => {
    assert.equal(
      sanitizeInstagramUrl('https://www.instagram.com/reel/Cxyz123/'),
      'https://www.instagram.com/reel/Cxyz123/'
    );
    assert.equal(
      sanitizeInstagramUrl('http://instagr.am/p/AbC123'),
      'https://instagr.am/p/AbC123'
    );
    assert.equal(
      sanitizeInstagramUrl('javascript:alert(1)', DEFAULT_INSTAGRAM_PROFILE_URL),
      DEFAULT_INSTAGRAM_PROFILE_URL
    );
    assert.equal(
      sanitizeInstagramUrl('https://evil-phish.example.com/reel/1', ''),
      ''
    );
  });

  it('sanitizes highlight media URLs safely', () => {
    assert.equal(sanitizeMediaUrl('/siddhi/page-14.jpg'), '/siddhi/page-14.jpg');
    assert.equal(sanitizeMediaUrl('https://cdn.example.com/photo.jpg'), 'https://cdn.example.com/photo.jpg');
    assert.equal(sanitizeMediaUrl('//evil.com/x.jpg', '/siddhi/page-02.jpg'), '/siddhi/page-02.jpg');
    assert.equal(sanitizeMediaUrl('data:text/html,<script>', '/siddhi/page-02.jpg'), '/siddhi/page-02.jpg');
  });

  it('normalizes showcase settings including toggle, custom highlights, and explicit empty array', () => {
    const defaults = normalizeInstagramShowcase(null);
    assert.equal(defaults.enabled, true);
    assert.equal(defaults.handle, DEFAULT_INSTAGRAM_HANDLE);
    assert.equal(defaults.highlights.length, DEFAULT_INSTAGRAM_HIGHLIGHTS.length);

    const disabledEmpty = normalizeInstagramShowcase({
      enabled: false,
      handle: '@siddhi.villas',
      highlights: [],
    });
    assert.equal(disabledEmpty.enabled, false);
    assert.equal(disabledEmpty.handle, 'siddhi.villas');
    assert.equal(disabledEmpty.profileUrl, 'https://www.instagram.com/siddhi.villas');
    assert.deepEqual(disabledEmpty.highlights, []);
  });

  it('parses and builds Instagram Bio & Story booking deep links cleanly', () => {
    assert.deepEqual(parseBookingDeepLinkParams('?book=water_park&promo=insta10'), {
      mode: 'water_park',
      promoCode: 'INSTA10',
    });
    assert.deepEqual(parseBookingDeepLinkParams('book=waterpark'), {
      mode: 'water_park',
      promoCode: '',
    });
    assert.deepEqual(parseBookingDeepLinkParams('?book=resort&coupon=vip-20'), {
      mode: 'resort',
      promoCode: 'VIP-20',
    });
    assert.deepEqual(parseBookingDeepLinkParams('?book=unknown&promo=<script>'), {
      mode: null,
      promoCode: 'SCRIPT',
    });

    const links = buildInstagramBookingDeepLinks('https://siddhi-farms-v2-1.vercel.app/', 'insta15');
    assert.equal(links.length, 2);
    assert.equal(links[0].url, 'https://siddhi-farms-v2-1.vercel.app/?book=water_park&promo=INSTA15');
    assert.equal(links[1].url, 'https://siddhi-farms-v2-1.vercel.app/?book=resort&promo=INSTA15');
  });
});
