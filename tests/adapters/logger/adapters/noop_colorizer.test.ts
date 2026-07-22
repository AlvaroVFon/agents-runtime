import { describe, it } from 'node:test'
import assert from 'node:assert'

import { NoopColorizer } from '@adapters/logger/adapters/noop_colorizer.js'

describe('NoopColorizer', () => {
  it('reports enabled as false', () => {
    const c = new NoopColorizer()
    assert.strictEqual(c.enabled, false)
  })

  it('passes level input through unchanged', () => {
    const c = new NoopColorizer()
    assert.strictEqual(c.level('[INFO]', 'info'), '[INFO]')
    assert.strictEqual(c.level('[ERROR]', 'error'), '[ERROR]')
  })

  it('passes module and dim inputs through unchanged', () => {
    const c = new NoopColorizer()
    assert.strictEqual(c.module('[agent:step]'), '[agent:step]')
    assert.strictEqual(c.dim('[2026-07-22T00:00:00.000Z]'), '[2026-07-22T00:00:00.000Z]')
  })

  it('passes eventFamily input through unchanged', () => {
    const c = new NoopColorizer()
    assert.strictEqual(c.eventFamily('[start]', 'tool'), '[start]')
    assert.strictEqual(c.eventFamily('[done]', 'model'), '[done]')
  })
})
