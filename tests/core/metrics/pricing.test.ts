import { describe, it } from 'node:test'
import assert from 'node:assert'
import { isPriced, priceFor } from '@core/metrics/pricing.js'

describe('pricing', () => {
  it('returns priced=false for unknown models', () => {
    const cost = priceFor('unknown-model', {
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
    })
    assert.strictEqual(cost.priced, false)
    assert.strictEqual(cost.totalUsd, 0)
  })

  it('computes cost for a known model using per-million-token pricing', () => {
    const cost = priceFor('gpt-4o-mini', {
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
    })
    assert.strictEqual(cost.priced, true)
    assert.ok(Math.abs(cost.promptUsd - 0.15) < 1e-9)
    assert.ok(Math.abs(cost.completionUsd - 0.6) < 1e-9)
    assert.ok(Math.abs(cost.totalUsd - 0.75) < 1e-9)
  })

  it('scales linearly with token count', () => {
    const a = priceFor('gpt-4o-mini', {
      promptTokens: 100_000,
      completionTokens: 0,
      totalTokens: 100_000,
    })
    const b = priceFor('gpt-4o-mini', {
      promptTokens: 200_000,
      completionTokens: 0,
      totalTokens: 200_000,
    })
    assert.ok(Math.abs(b.totalUsd - 2 * a.totalUsd) < 1e-9)
  })

  it('isPriced reports true for known models and false otherwise', () => {
    assert.strictEqual(isPriced('gpt-4o-mini'), true)
    assert.strictEqual(isPriced('llama3.1:8b'), false)
  })
})
