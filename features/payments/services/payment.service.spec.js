/**
 * @file payment.service.spec.js
 * @description Unit test suite for Payment models and UPI deep-link generation.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert'
import {
  PaymentMethod,
  PaymentClaimStatus,
  hasUpiPaymentOption,
  buildUpiDeepLink,
} from '../models/payment.model.js'

describe('Payment Feature Model Suite', () => {
  test('PaymentMethod contains razorpay and upi', () => {
    assert.strictEqual(PaymentMethod.RAZORPAY, 'razorpay')
    assert.strictEqual(PaymentMethod.UPI, 'upi')
  })

  test('PaymentClaimStatus defines progress states', () => {
    assert.strictEqual(PaymentClaimStatus.IDLE, 'idle')
    assert.strictEqual(PaymentClaimStatus.DONE, 'done')
  })

  test('hasUpiPaymentOption returns true when qrUrl or upiId is configured', () => {
    assert.strictEqual(hasUpiPaymentOption(null), false)
    assert.strictEqual(hasUpiPaymentOption({ upiId: '', qrUrl: '' }), false)
    assert.strictEqual(hasUpiPaymentOption({ upiId: '', qrUrl: 'https://cdn.example.com/qr.png' }), true)
    assert.strictEqual(hasUpiPaymentOption({ upiId: 'siddhi@ybl', qrUrl: '' }), true)
  })

  test('buildUpiDeepLink generates correct upi:// scheme and falls back for empty payee name', () => {
    const link = buildUpiDeepLink({
      upiId: 'siddhi@icici',
      upiName: '',
      amount: 1900,
      bookingId: 'SF-999',
    })
    assert.ok(link.startsWith('upi://pay?'))
    assert.ok(link.includes('pa=siddhi%40icici'))
    assert.ok(link.includes('pn=Siddhi%20Farms%20Resort%20and%20Water%20Park'))
    assert.ok(link.includes('am=1900'))
    assert.ok(link.includes('cu=INR'))
  })

  test('buildUpiDeepLink returns null when upiId is missing', () => {
    assert.strictEqual(buildUpiDeepLink({ upiId: '' }), null)
  })
})
