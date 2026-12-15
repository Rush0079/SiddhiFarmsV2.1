/**
 * @file whatsapp.service.spec.js
 * @description Unit tests for Meta WhatsApp Business Cloud API payload formatting and dispatch.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  getPublicAppUrl,
  getWhatsAppContactPhone,
  getResortMapUrl,
  normalizeWhatsAppPhone,
  sanitizeMetaTemplateParam,
  buildWhatsAppMessage,
  getWhatsAppShareUrl,
  buildMetaTemplatePayload,
  sendAutomatedWhatsAppMessage,
} from '../../../lib/whatsapp.js'

const ENV_KEYS = [
  'NEXT_PUBLIC_APP_URL',
  'VERCEL_PROJECT_PRODUCTION_URL',
  'VERCEL_URL',
  'WHATSAPP_BUSINESS_PHONE',
  'OWNER_CONTACT_PHONE',
  'RESORT_MAP_URL',
  'WHATSAPP_API_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_TEMPLATE_NAME',
  'WHATSAPP_TEMPLATE_LANGUAGE',
  'WHATSAPP_TEMPLATE_INCLUDE_BUTTON_PARAM',
  'WHATSAPP_API_VERSION',
]

async function withEnv(overrides, fn) {
  const prev = {}
  for (const key of ENV_KEYS) {
    prev[key] = process.env[key]
    if (key in overrides) {
      if (overrides[key] === undefined) delete process.env[key]
      else process.env[key] = overrides[key]
    }
  }
  try {
    return await fn()
  } finally {
    for (const key of ENV_KEYS) {
      if (prev[key] === undefined) delete process.env[key]
      else process.env[key] = prev[key]
    }
  }
}

describe('WhatsApp Cloud API & Invoice Notification Suite', () => {
  test('normalizeWhatsAppPhone handles Indian, 0-prefixed, formatted, and invalid phones', () => {
    assert.strictEqual(normalizeWhatsAppPhone('9876543210'), '919876543210')
    assert.strictEqual(normalizeWhatsAppPhone('09876543210'), '919876543210')
    assert.strictEqual(normalizeWhatsAppPhone('+91 98765-43210'), '919876543210')
    assert.strictEqual(normalizeWhatsAppPhone('+44 7911 123456'), '447911123456')
    assert.strictEqual(normalizeWhatsAppPhone('12345'), null)
    assert.strictEqual(normalizeWhatsAppPhone(''), null)
    assert.strictEqual(normalizeWhatsAppPhone('1234567890123456'), null)
  })

  test('sanitizeMetaTemplateParam eliminates newlines, tabs, and 4+ spaces required by Meta Graph API', () => {
    const dirty = 'Line 1\nLine 2\r\n\tTabbed     text with extra spacing'
    const clean = sanitizeMetaTemplateParam(dirty, 100)
    assert.strictEqual(/[\r\n\t]/.test(clean), false)
    assert.strictEqual(/ {4,}/.test(clean), false)
    assert.ok(clean.includes('Line 1 · Line 2 · Tabbed text'))
    assert.strictEqual(sanitizeMetaTemplateParam('', 20), '-')
    const truncated = sanitizeMetaTemplateParam('abcdefghij', 6)
    assert.strictEqual(truncated.length, 6)
    assert.ok(truncated.endsWith('…'))
  })

  test('getPublicAppUrl resolves explicit URL, then NEXT_PUBLIC_APP_URL, then VERCEL_PROJECT_PRODUCTION_URL', async () => {
    await withEnv(
      {
        NEXT_PUBLIC_APP_URL: undefined,
        VERCEL_PROJECT_PRODUCTION_URL: 'siddhi-farms-v2-1.vercel.app',
        VERCEL_URL: 'siddhi-farms-deploy-123.vercel.app',
      },
      () => {
        assert.strictEqual(getPublicAppUrl(), 'https://siddhi-farms-v2-1.vercel.app')
        assert.strictEqual(getPublicAppUrl('https://siddhifarms.com/'), 'https://siddhifarms.com')
      }
    )

    await withEnv(
      {
        NEXT_PUBLIC_APP_URL: 'https://siddhifarms.com/',
        VERCEL_PROJECT_PRODUCTION_URL: 'siddhi-farms-v2-1.vercel.app',
      },
      () => {
        assert.strictEqual(getPublicAppUrl(), 'https://siddhifarms.com')
      }
    )
  })

  test('contact phone and map URL honor env overrides safely', async () => {
    await withEnv(
      {
        WHATSAPP_BUSINESS_PHONE: '7083682768',
        RESORT_MAP_URL: 'https://maps.app.goo.gl/custom123',
      },
      () => {
        assert.strictEqual(getWhatsAppContactPhone(), '7083682768')
        assert.strictEqual(getResortMapUrl(), 'https://maps.app.goo.gl/custom123')
      }
    )

    await withEnv(
      {
        WHATSAPP_BUSINESS_PHONE: undefined,
        OWNER_CONTACT_PHONE: undefined,
        RESORT_MAP_URL: 'javascript:alert(1)',
      },
      () => {
        assert.strictEqual(getResortMapUrl(), 'https://maps.app.goo.gl/iBiKXi45sJ99vrV69')
      }
    )
  })

  test('buildMetaTemplatePayload produces 7 compliant body parameters covering invoice, location, and terms', async () => {
    await withEnv(
      {
        NEXT_PUBLIC_APP_URL: 'https://siddhifarms.com',
        WHATSAPP_BUSINESS_PHONE: '7083682768',
        WHATSAPP_TEMPLATE_NAME: 'booking_confirmation_invoice',
        WHATSAPP_TEMPLATE_LANGUAGE: 'en',
        WHATSAPP_TEMPLATE_INCLUDE_BUTTON_PARAM: 'false',
      },
      () => {
        const booking = {
          id: 'SFR-1001ABCD',
          name: 'Priya\nDeshmukh',
          phone: '9876543210',
          service: 'Water Park',
          check_in: '2026-12-20',
          check_out: '2026-12-20',
          check_in_time: '09:30',
          check_out_time: '18:00',
          guests: 4,
          nights: 1,
          amount: 2000,
          total_amount: 3800,
          paid_amount: 2000,
          pending_amount: 1800,
          paid: true,
          terms_version: '2026-10-01',
          terms_content: ['Carry valid govt ID card.', 'Swimwear is mandatory for Water Park slides.'],
        }

        const payload = buildMetaTemplatePayload(booking)
        assert.strictEqual(payload.messaging_product, 'whatsapp')
        assert.strictEqual(payload.to, '919876543210')
        assert.strictEqual(payload.type, 'template')
        assert.strictEqual(payload.template.name, 'booking_confirmation_invoice')
        assert.strictEqual(payload.template.language.code, 'en')
        assert.strictEqual(payload.template.components.length, 1)

        const params = payload.template.components[0].parameters.map((p) => p.text)
        assert.strictEqual(params.length, 7)
        for (const p of params) {
          assert.strictEqual(/[\r\n\t]/.test(p), false)
          assert.strictEqual(/ {4,}/.test(p), false)
        }
        assert.ok(params[0].includes('Priya'))
        assert.ok(params[1].includes('SFR-1001ABCD'))
        assert.ok(params[1].includes('Water Park'))
        assert.ok(params[2].includes('2026-12-20'))
        assert.ok(params[3].includes('Balance Due at Check-in'))
        assert.ok(params[4].includes('https://siddhifarms.com/invoice/SFR-1001ABCD'))
        assert.ok(params[4].includes('https://siddhifarms.com/pay/SFR-1001ABCD'))
        assert.ok(params[5].includes('https://maps.app.goo.gl/iBiKXi45sJ99vrV69'))
        assert.ok(params[5].includes('+91 7083682768'))
        assert.ok(params[6].includes('Carry valid govt ID card'))
        assert.ok(params[6].includes('https://siddhifarms.com/invoice/SFR-1001ABCD'))
      }
    )
  })

  test('buildMetaTemplatePayload attaches dynamic URL button parameter when explicitly enabled', () => {
    const payload = buildMetaTemplatePayload(
      {
        id: 'SFR-BTN01',
        name: 'Aarav',
        phone: '9876543210',
        service: '2 BHK Villa',
        check_in: '2026-12-25',
        check_out: '2026-12-26',
        guests: 4,
        nights: 1,
        amount: 9000,
        paid: true,
      },
      {
        appUrl: 'https://siddhifarms.com',
        templateName: 'booking_confirmation_v1',
        includeInvoiceButton: true,
      }
    )
    assert.strictEqual(payload.template.components.length, 2)
    assert.strictEqual(payload.template.components[1].type, 'button')
    assert.strictEqual(payload.template.components[1].sub_type, 'url')
    assert.strictEqual(payload.template.components[1].parameters[0].text, 'SFR-BTN01')
  })

  test('buildWhatsAppMessage and getWhatsAppShareUrl include full invoice, location, and terms', () => {
    const msg = buildWhatsAppMessage(
      {
        id: 'SFR-9988',
        name: 'Neha',
        phone: '9123456789',
        service: 'Water Park',
        check_in: '2026-12-22',
        check_out: '2026-12-22',
        guests: 2,
        nights: 1,
        amount: 1900,
        paid: true,
      },
      'https://siddhifarms.com'
    )
    assert.ok(msg.includes('https://siddhifarms.com/invoice/SFR-9988'))
    assert.ok(msg.includes('https://maps.app.goo.gl/iBiKXi45sJ99vrV69'))
    assert.ok(msg.includes('FOLLOW & TAG US ON INSTAGRAM'))
    assert.ok(msg.includes('instagram.com/siddhi_farm_resort'))
    assert.ok(msg.includes('TERMS & CONDITIONS'))
    assert.ok(msg.includes('WATER PARK'))

    const shareUrl = getWhatsAppShareUrl(
      { id: 'SFR-9988', name: 'Neha', phone: '9123456789', service: 'Water Park', check_in: '2026-12-22', check_out: '2026-12-22', amount: 1900, paid: true },
      'https://siddhifarms.com'
    )
    assert.ok(shareUrl.startsWith('https://api.whatsapp.com/send?phone=919123456789&text='))
  })

  test('sendAutomatedWhatsAppMessage dispatches Meta Cloud API template and surfaces real errors cleanly', async () => {
    const sampleBooking = {
      id: 'SFR-META1',
      name: 'Rohan',
      phone: '9876543210',
      service: 'Master Bedroom',
      check_in: '2026-12-28',
      check_out: '2026-12-29',
      guests: 2,
      nights: 1,
      amount: 4500,
      paid: true,
    }

    const invalidRes = await sendAutomatedWhatsAppMessage({ ...sampleBooking, phone: '123' })
    assert.deepStrictEqual(invalidRes, { sent: false, reason: 'invalid-phone' })

    await withEnv(
      {
        WHATSAPP_API_TOKEN: undefined,
        WHATSAPP_PHONE_NUMBER_ID: undefined,
      },
      async () => {
        const unconf = await sendAutomatedWhatsAppMessage(sampleBooking)
        assert.strictEqual(unconf.sent, false)
        assert.strictEqual(unconf.reason, 'unconfigured-cloud-gateway')
      }
    )

    const originalFetch = globalThis.fetch
    let capturedCall = null
    try {
      globalThis.fetch = async (url, init) => {
        capturedCall = { url, body: JSON.parse(init.body), headers: init.headers }
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ id: 'wamid.HBgMOTE5ODc2NTQzMjEw' }] }),
        }
      }

      await withEnv(
        {
          NEXT_PUBLIC_APP_URL: 'https://siddhifarms.com',
          WHATSAPP_API_TOKEN: 'test-token',
          WHATSAPP_PHONE_NUMBER_ID: '1029384756',
          WHATSAPP_TEMPLATE_NAME: 'siddhi_booking_invoice',
          WHATSAPP_TEMPLATE_LANGUAGE: 'en',
          WHATSAPP_API_VERSION: 'v21.0',
        },
        async () => {
          const sentRes = await sendAutomatedWhatsAppMessage(sampleBooking)
          assert.strictEqual(sentRes.sent, true)
          assert.strictEqual(sentRes.provider, 'meta-cloud-api')
          assert.strictEqual(sentRes.mode, 'template')
          assert.strictEqual(sentRes.template, 'siddhi_booking_invoice')
          assert.strictEqual(sentRes.messageId, 'wamid.HBgMOTE5ODc2NTQzMjEw')
          assert.strictEqual(
            capturedCall.url,
            'https://graph.facebook.com/v21.0/1029384756/messages'
          )
          assert.strictEqual(capturedCall.body.type, 'template')
          assert.strictEqual(capturedCall.body.to, '919876543210')
          assert.strictEqual(capturedCall.body.template.name, 'siddhi_booking_invoice')
        }
      )

      // When Meta API rejects (e.g., #131047 outside 24h window when template unset), report the real error
      globalThis.fetch = async () => ({
        ok: false,
        status: 400,
        json: async () => ({
          error: { code: 131047, message: 'Re-engagement message required' },
        }),
      })

      await withEnv(
        {
          WHATSAPP_API_TOKEN: 'test-token',
          WHATSAPP_PHONE_NUMBER_ID: '1029384756',
          WHATSAPP_TEMPLATE_NAME: undefined,
        },
        async () => {
          const failedRes = await sendAutomatedWhatsAppMessage(sampleBooking)
          assert.strictEqual(failedRes.sent, false)
          assert.strictEqual(failedRes.provider, 'meta-cloud-api')
          assert.strictEqual(failedRes.mode, 'text')
          assert.strictEqual(failedRes.reason, 'meta-api-error')
          assert.strictEqual(failedRes.errorCode, 131047)
          assert.strictEqual(failedRes.errorMessage, 'Re-engagement message required')
        }
      )
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
