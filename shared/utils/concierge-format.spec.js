import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { formatConciergeHtml, shouldHideConcierge } from './concierge-format.js'

describe('concierge-format', () => {
  it('escapes injected HTML tags while preserving bold markdown and newlines', () => {
    const html = formatConciergeHtml('**Welcome** <script>alert(1)</script>\nNext line')
    assert.equal(
      html,
      '<strong>Welcome</strong> &lt;script&gt;alert(1)&lt;/script&gt;<br />Next line'
    )
  })

  it('handles nullish or empty input safely', () => {
    assert.equal(formatConciergeHtml(null), '')
    assert.equal(formatConciergeHtml(undefined), '')
  })

  it('hides concierge on auth, admin, invoice, pass, and jarvis routes only', () => {
    assert.equal(shouldHideConcierge('/login'), true)
    assert.equal(shouldHideConcierge('/admin/scanner'), true)
    assert.equal(shouldHideConcierge('/pass/123'), true)
    assert.equal(shouldHideConcierge('/invoice/SFR-1001'), true)
    assert.equal(shouldHideConcierge('/'), false)
    assert.equal(shouldHideConcierge('/details/water-park'), false)
    assert.equal(shouldHideConcierge('/pay/SFR-1001'), false)
  })
})
