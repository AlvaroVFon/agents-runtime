import { describe, it } from 'node:test'
import assert from 'node:assert'

import { AnsiColorizer } from '@adapters/logger/adapters/ansi_colorizer.js'

const ESC = '\x1b'
const RESET = `${ESC}[0m`

describe('AnsiColorizer', () => {
  describe('enabled', () => {
    it('reflects the constructor argument', () => {
      assert.strictEqual(new AnsiColorizer(true).enabled, true)
      assert.strictEqual(new AnsiColorizer(false).enabled, false)
    })
  })

  describe('enabled=true', () => {
    it('wraps info level in cyan', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[INFO]', 'info')
      assert.strictEqual(out, `${ESC}[36m[INFO]${RESET}`)
    })

    it('wraps warn level in yellow', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[WARN]', 'warn')
      assert.strictEqual(out, `${ESC}[33m[WARN]${RESET}`)
    })

    it('wraps error level in red', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[ERROR]', 'error')
      assert.strictEqual(out, `${ESC}[31m[ERROR]${RESET}`)
    })

    it('wraps debug level in bright black (gray)', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[DEBUG]', 'debug')
      assert.strictEqual(out, `${ESC}[90m[DEBUG]${RESET}`)
    })

    it('wraps module in dim + magenta', () => {
      const c = new AnsiColorizer(true)
      const out = c.module('[agent:step]')
      assert.strictEqual(out, `${ESC}[2m${ESC}[35m[agent:step]${RESET}`)
    })

    it('wraps dim (timestamp) in dim only', () => {
      const c = new AnsiColorizer(true)
      const out = c.dim('[2026-07-22T00:00:00.000Z]')
      assert.strictEqual(out, `${ESC}[2m[2026-07-22T00:00:00.000Z]${RESET}`)
    })

    it('wraps eventFamily in neutral gray (reserved)', () => {
      const c = new AnsiColorizer(true)
      const out = c.eventFamily('[start]', 'tool')
      assert.strictEqual(out, `${ESC}[90m[start]${RESET}`)
    })
  })

  describe('enabled=false (no-op passthrough)', () => {
    it('returns level input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.level('[INFO]', 'info'), '[INFO]')
      assert.strictEqual(c.level('[ERROR]', 'error'), '[ERROR]')
    })

    it('returns module input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.module('[agent:step]'), '[agent:step]')
    })

    it('returns dim input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.dim('[2026-07-22T00:00:00.000Z]'), '[2026-07-22T00:00:00.000Z]')
    })

    it('returns eventFamily input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.eventFamily('[start]', 'tool'), '[start]')
    })
  })
})
