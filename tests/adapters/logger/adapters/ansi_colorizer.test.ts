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
    it('wraps info level in soft cyan', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[INFO]', 'info')
      assert.strictEqual(out, `${ESC}[38;5;80m[INFO]${RESET}`)
    })

    it('wraps warn level in soft gold', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[WARN]', 'warn')
      assert.strictEqual(out, `${ESC}[38;5;221m[WARN]${RESET}`)
    })

    it('wraps error level in soft coral', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[ERROR]', 'error')
      assert.strictEqual(out, `${ESC}[38;5;203m[ERROR]${RESET}`)
    })

    it('wraps debug level in muted gray', () => {
      const c = new AnsiColorizer(true)
      const out = c.level('[DEBUG]', 'debug')
      assert.strictEqual(out, `${ESC}[38;5;244m[DEBUG]${RESET}`)
    })

    it('wraps module in dim + soft lavender', () => {
      const c = new AnsiColorizer(true)
      const out = c.module('[agent:step]')
      assert.strictEqual(out, `${ESC}[2m${ESC}[38;5;147m[agent:step]${RESET}`)
    })

    it('wraps dim (timestamp) in dim only', () => {
      const c = new AnsiColorizer(true)
      const out = c.dim('[2026-07-22T00:00:00.000Z]')
      assert.strictEqual(out, `${ESC}[2m[2026-07-22T00:00:00.000Z]${RESET}`)
    })

    it('wraps callType with specific colors per family', () => {
      const c = new AnsiColorizer(true)
      assert.strictEqual(c.callType('runtime', 'runtime'), `${ESC}[38;5;252mruntime${RESET}`)
      assert.strictEqual(c.callType('agent', 'agent'), `${ESC}[38;5;114magent${RESET}`)
      assert.strictEqual(c.callType('workflow', 'workflow'), `${ESC}[38;5;110mworkflow${RESET}`)
      assert.strictEqual(c.callType('model', 'model'), `${ESC}[38;5;183mmodel${RESET}`)
      assert.strictEqual(c.callType('tool', 'tool'), `${ESC}[38;5;117mtool${RESET}`)
      assert.strictEqual(c.callType('state', 'state'), `${ESC}[38;5;222mstate${RESET}`)
      assert.strictEqual(c.callType('context', 'context'), `${ESC}[38;5;248mcontext${RESET}`)
      assert.strictEqual(c.callType('unknown', 'unknown'), `${ESC}[37munknown${RESET}`)
    })

    it('wraps eventAction with color based on terminal action', () => {
      const c = new AnsiColorizer(true)
      assert.strictEqual(c.eventAction(':start', 'start'), `${ESC}[38;5;114m:start${RESET}`)
      assert.strictEqual(c.eventAction(':error', 'error'), `${ESC}[38;5;203m:error${RESET}`)
      assert.strictEqual(c.eventAction(':step', 'step'), `${ESC}[38;5;110m:step${RESET}`)
      assert.strictEqual(
        c.eventAction('step:start', 'step:start'),
        `${ESC}[38;5;114mstep:start${RESET}`,
      )
      assert.strictEqual(c.eventAction(':request', 'request'), `${ESC}[38;5;110m:request${RESET}`)
      assert.strictEqual(
        c.eventAction(':response', 'response'),
        `${ESC}[38;5;117m:response${RESET}`,
      )
      assert.strictEqual(c.eventAction(':switch', 'switch'), `${ESC}[38;5;222m:switch${RESET}`)
      assert.strictEqual(c.eventAction(':change', 'change'), `${ESC}[38;5;222m:change${RESET}`)
      assert.strictEqual(
        c.eventAction(':snapshot', 'snapshot'),
        `${ESC}[38;5;248m:snapshot${RESET}`,
      )
      assert.strictEqual(c.eventAction(':trim', 'trim'), `${ESC}[38;5;248m:trim${RESET}`)
      assert.strictEqual(c.eventAction(':status', 'status'), `${ESC}[38;5;248m:status${RESET}`)
      assert.strictEqual(
        c.eventAction(':complete', 'complete'),
        `${ESC}[38;5;114m:complete${RESET}`,
      )
      assert.strictEqual(c.eventAction(':done', 'done'), `${ESC}[38;5;114m:done${RESET}`)
      assert.strictEqual(c.eventAction(':stop', 'stop'), `${ESC}[38;5;114m:stop${RESET}`)
      assert.strictEqual(c.eventAction(':unknown', 'unknown'), `${RESET}:unknown${RESET}`)
    })

    it('wraps eventPayload in dim', () => {
      const c = new AnsiColorizer(true)
      assert.strictEqual(c.eventPayload('[agentName]'), `${ESC}[2m[agentName]${RESET}`)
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

    it('returns callType input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.callType('runtime', 'runtime'), 'runtime')
    })

    it('returns eventAction input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.eventAction(':start', 'start'), ':start')
    })

    it('returns eventPayload input unchanged', () => {
      const c = new AnsiColorizer(false)
      assert.strictEqual(c.eventPayload('[agentName]'), '[agentName]')
    })
  })
})
