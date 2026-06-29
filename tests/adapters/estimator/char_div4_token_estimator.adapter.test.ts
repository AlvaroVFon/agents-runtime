import { describe, it } from 'node:test'
import assert from 'node:assert'

import { CharDiv4TokenEstimator } from '@/adapters/estimator/char_div4_token_estimator.adapter.js'

describe('CharDiv4TokenEstimator', () => {
  const estimator = new CharDiv4TokenEstimator()

  it('returns 0 for empty string', () => {
    assert.strictEqual(estimator.estimate(''), 0)
  })

  it('estimates 1 token for 4 characters', () => {
    assert.strictEqual(estimator.estimate('abcd'), 1)
  })

  it('rounds up for non-divisible lengths', () => {
    assert.strictEqual(estimator.estimate('abcde'), 2)
    assert.strictEqual(estimator.estimate('a'), 1)
  })

  it('handles long text', () => {
    const text = 'a'.repeat(1000)
    assert.strictEqual(estimator.estimate(text), 250)
  })

  it('handles unicode characters by character length, not bytes', () => {
    const text = 'ñáéíóú'
    assert.strictEqual(estimator.estimate(text), Math.ceil(text.length / 4))
  })
})
