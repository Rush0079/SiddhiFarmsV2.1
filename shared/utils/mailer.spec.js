import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { getGmailConfig, getPooledGmailTransporter } from '../../lib/mailer.js'

describe('lib/mailer', () => {
  it('returns null when Gmail credentials are missing', () => {
    assert.equal(getPooledGmailTransporter('', ''), null)
    assert.equal(getPooledGmailTransporter('user@example.com', ''), null)
  })

  it('reuses pooled transporter for identical credentials and isolates different ones', () => {
    const t1 = getPooledGmailTransporter('ops1@example.com', 'app-pass-1')
    const t2 = getPooledGmailTransporter('ops1@example.com', 'app-pass-1')
    const t3 = getPooledGmailTransporter('ops2@example.com', 'app-pass-2')

    assert.ok(t1)
    assert.equal(t1, t2)
    assert.notEqual(t1, t3)
    assert.equal(typeof getGmailConfig().fromEmail, 'string')

    t1.close?.()
    t3.close?.()
  })
})
